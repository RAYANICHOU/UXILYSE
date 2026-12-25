import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getContactFormEnabled } from "@/lib/admin-workspace-settings";
import { getSql } from "@/lib/db";

const ContactRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(320),
  message: z.string().trim().min(10).max(3000),
});

export const getContactFormStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { assertSameSiteRequest } = await import("./auth/isolation.server");
  assertSameSiteRequest();
  const { setResponseHeader } = await import("@tanstack/react-start/server");
  setResponseHeader("Cache-Control", "private, no-store");
  const sql = await getSql();
  return { enabled: await getContactFormEnabled(sql.query) };
});

export const createContactRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => ContactRequestSchema.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("./auth/isolation.server");
    assertSameSiteRequest();

    const sql = await getSql();
    if (!(await getContactFormEnabled(sql.query))) {
      throw new Error("Le formulaire de contact est temporairement en maintenance.");
    }

    const { isRateLimited, CONTACT_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, CONTACT_RULES)) {
      throw new Error("Trop de messages envoyés. Réessayez dans une heure.");
    }

    const id = crypto.randomUUID();
    await sql`
      insert into contact_requests (id, name, email, message)
      values (${id}, ${data.name}, ${data.email}, ${data.message})
    `;

    const { notifyNewMessage } = await import("./mailer.server");
    await notifyNewMessage({
      name: data.name,
      email: data.email,
      body: data.message,
      context: "formulaire de contact",
    });
    return { id };
  });
