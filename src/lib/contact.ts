import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";

const ContactRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(320),
  message: z.string().trim().min(10).max(3000),
});

export const CONTACT_FORM_UNDER_MAINTENANCE = false;

export const createContactRequest = createServerFn({ method: "POST" })
  .validator((input: unknown) => ContactRequestSchema.parse(input))
  .handler(async ({ data }) => {
    if (CONTACT_FORM_UNDER_MAINTENANCE) {
      throw new Error("Le formulaire de contact est temporairement en maintenance.");
    }

    const { assertSameSiteRequest } = await import("./auth/isolation.server");
    assertSameSiteRequest();

    const id = crypto.randomUUID();
    const sql = await getSql();
    await sql`
      insert into contact_requests (id, name, email, message)
      values (${id}, ${data.name}, ${data.email}, ${data.message})
    `;

    // Aucun e-mail n'est envoyé : les demandes sont consultables uniquement dans l'espace admin.
    return { id };
  });
