import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getSql } from "@/lib/db";

const ContactRequestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(320),
  message: z.string().trim().min(10).max(3000),
});

const CONTACT_EMAIL = "alexkouassi0@gmail.com";
export const CONTACT_FORM_UNDER_MAINTENANCE = true;

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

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

    const apiKey = process.env.RESEND_API_KEY?.trim();
    const from = process.env.CONTACT_FROM_EMAIL?.trim();
    if (!apiKey || !from) {
      console.error("[contact] Email notification is not configured");
      return { id, notificationSent: false };
    }

    let response: Response;
    try {
      response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          from,
          to: [CONTACT_EMAIL],
          reply_to: data.email,
          subject: `Nouveau message de contact — ${data.name}`,
          text: `Nom : ${data.name}\nE-mail : ${data.email}\n\nMessage :\n${data.message}`,
          html: `<p><strong>Nom :</strong> ${escapeHtml(data.name)}</p><p><strong>E-mail :</strong> ${escapeHtml(data.email)}</p><p><strong>Message :</strong></p><p style="white-space:pre-wrap">${escapeHtml(data.message)}</p>`,
        }),
      });
    } catch (error) {
      console.error("[contact] Email delivery failed", error);
      return { id, notificationSent: false };
    }

    if (!response.ok) {
      console.error("[contact] Resend API rejected email", { status: response.status });
      try {
        await response.body?.cancel();
      } catch (error) {
        console.warn("[contact] Failed to close rejected email response", error);
      }
      return { id, notificationSent: false };
    }

    return { id, notificationSent: true };
  });
