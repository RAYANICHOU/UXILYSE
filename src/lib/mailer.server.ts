/**
 * Envoi d'e-mails transactionnels via l'API Resend (serveur uniquement).
 * Sans RESEND_API_KEY et MAIL_FROM, rien n'est envoyé : la réponse est seulement enregistrée.
 * MAIL_FROM doit appartenir à un domaine vérifié dans Resend, par exemple « Uxilyse <contact@uxilyse.com> ».
 */

export type MailResult = { status: "sent" | "saved" | "failed"; error?: string };

export function isMailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.MAIL_FROM?.trim());
}

export async function sendMail(mail: {
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
}): Promise<MailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MAIL_FROM?.trim();
  if (!apiKey || !from) return { status: "saved" };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [mail.to],
        subject: mail.subject,
        text: mail.text,
        ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      console.error("[mail] Resend refused the message", response.status, detail);
      return {
        status: "failed",
        error: `Le service d'e-mail a refusé l'envoi (${response.status}).`,
      };
    }
    return { status: "sent" };
  } catch (error) {
    console.error("[mail] send failed", error);
    return { status: "failed", error: "Le service d'e-mail est injoignable." };
  }
}
