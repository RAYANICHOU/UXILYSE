import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";
import { DESIGNERS } from "@/lib/designers";

const ContactRequestSchema = z.object({
  designerId: z.string().min(1).max(80),
  email: z.email(),
  message: z.string().trim().min(3).max(2000),
});

export const createDesignerContactRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => ContactRequestSchema.parse(input))
  .handler(async ({ data }) => {
    const { assertSameSiteRequest } = await import("./auth/isolation.server");
    assertSameSiteRequest();

    if (!DESIGNERS.some((designer) => designer.id === data.designerId)) {
      throw new Error("Ce designer n'existe plus.");
    }

    const id = crypto.randomUUID();
    const sql = await getSql();

    const { isRateLimited, CONTACT_RULES } = await import("./rate-limit.server");
    if (await isRateLimited(sql.query, CONTACT_RULES)) {
      throw new Error("Trop de messages envoyés. Réessayez dans une heure.");
    }

    await sql`
      insert into designer_contact_requests (id, user_id, session_id, designer_id, email, message)
      values (${id}, null, null, ${data.designerId}, ${data.email}, ${data.message})
    `;

    const { notifyNewMessage } = await import("./mailer.server");
    await notifyNewMessage({
      email: data.email,
      body: data.message,
      context: "demande d'accompagnement",
    });
    return { id };
  });
