/**
 * Single place transactional email leaves the app.
 *
 * Every caller runs on a path where a failed send must not fail the request
 * (a captured lead, a recorded error), so this reports success as a boolean
 * instead of throwing.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export interface SendEmailInput {
  to:      string | string[];
  subject: string;
  html:    string;
}

export async function sendEmail({ to, subject, html }: SendEmailInput): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from   = process.env.RESEND_FROM_EMAIL ?? "InAi <hello@inai.am>";
  if (!apiKey) return false;

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ from, to: Array.isArray(to) ? to : [to], subject, html }),
    });
    if (!res.ok) {
      console.error("[email] Resend rejected the send:", res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error("[email] send failed:", err);
    return false;
  }
}
