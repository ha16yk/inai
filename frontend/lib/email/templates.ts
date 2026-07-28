/**
 * InAI Email Templates
 *
 * SUPABASE AUTH TEMPLATES — copy the HTML exports below into:
 *   Supabase Dashboard → Authentication → Email Templates
 *   Set the Subject line as noted above each export.
 *
 * PROGRAMMATIC TEMPLATES — call buildEmailHtml(), welcomeEmail(), or invoiceEmail()
 *   from server-side code (API routes, cron jobs, etc.) to send branded emails.
 */

/* ── Base builder ────────────────────────────────────────────────────────── */

export interface EmailOptions {
  headline: string;
  body: string;
  ctaText: string;
  ctaUrl: string;
  footerNote?: string;
}

export function buildEmailHtml(opts: EmailOptions): string {
  const { headline, body, ctaText, ctaUrl, footerNote } = opts;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${headline}</title>
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f0f2f5;padding:40px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" border="0"
        style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">

        <!-- Logo -->
        <tr>
          <td style="padding:32px 40px 24px;border-bottom:3px solid #00D4D0;">
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="background:#00D4D0;width:38px;height:38px;border-radius:7px;text-align:center;vertical-align:middle;line-height:38px;">
                <span style="color:#050508;font-family:monospace;font-weight:900;font-size:13px;letter-spacing:-0.5px;">AI</span>
              </td>
              <td style="padding-left:12px;vertical-align:middle;">
                <span style="color:#111111;font-size:22px;font-weight:900;letter-spacing:0.2em;font-family:Arial,sans-serif;text-transform:uppercase;">InAI</span>
              </td>
            </tr></table>
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:40px 40px 32px;">
            <h1 style="margin:0 0 16px;color:#111111;font-size:26px;font-weight:700;line-height:1.3;font-family:Arial,sans-serif;">${headline}</h1>
            <p style="margin:0 0 28px;color:#444444;font-size:15px;line-height:1.65;font-family:Arial,sans-serif;">${body}</p>
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="background:#00D4D0;border-radius:6px;">
                <a href="${ctaUrl}"
                   style="display:inline-block;padding:14px 32px;color:#050508;font-family:Arial,sans-serif;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.02em;"
                   target="_blank">${ctaText}</a>
              </td>
            </tr></table>
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;padding:24px 40px;border-top:1px solid #e5e7eb;">
            ${footerNote
              ? `<p style="margin:0 0 12px;color:#6b7280;font-size:12px;line-height:1.5;font-family:Arial,sans-serif;">${footerNote}</p>`
              : ""}
            <p style="margin:0;color:#9ca3af;font-size:11px;line-height:1.5;font-family:Arial,sans-serif;">
              © 2025 InAI · All rights reserved ·
              <a href="https://inai.am" style="color:#9ca3af;text-decoration:underline;">inai.am</a>
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/* ── Programmatic templates ───────────────────────────────────────────────── */

export function welcomeEmail(name: string, dashboardUrl: string): string {
  return buildEmailHtml({
    headline: "You're in. Let's get started.",
    body: `Hi ${name},<br><br>Your InAI account is ready. Log in to explore your dashboard, track your solutions, and manage your projects.`,
    ctaText: "Go to my dashboard",
    ctaUrl: dashboardUrl,
  });
}

/**
 * Escape user-supplied text before it goes into email HTML. Lead names and
 * problem descriptions come straight from a public form; the retired Python
 * version interpolated them unescaped.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Internal alert when a lead scores at or above the hot threshold. */
export function hotLeadEmail(opts: {
  name:    string;
  email:   string;
  score:   number;
  problem: string;
  summary: string;
  leadsUrl: string;
}): string {
  return buildEmailHtml({
    headline: `Hot lead: ${escapeHtml(opts.name)} (${opts.score}/10)`,
    body:
      `<strong>${escapeHtml(opts.name)}</strong> &lt;${escapeHtml(opts.email)}&gt; ` +
      `scored <strong>${opts.score}/10</strong>.<br><br>` +
      `<em>${escapeHtml(opts.summary)}</em><br><br>` +
      `Stated problem: ${escapeHtml(opts.problem) || "not provided"}`,
    ctaText: "Open in admin",
    ctaUrl:  opts.leadsUrl,
    footerNote: "Sent automatically when a lead scores 7 or above.",
  });
}

export function invoiceEmail(amount: string, dueDate: string, invoiceUrl: string): string {
  return buildEmailHtml({
    headline: "You have a new invoice",
    body: `A new invoice of <strong>${amount}</strong> has been created for your account.<br><br>Please review and complete payment by <strong>${dueDate}</strong>.`,
    ctaText: "View invoice",
    ctaUrl: invoiceUrl,
  });
}

/* ── Supabase Auth Templates ─────────────────────────────────────────────────
 * Paste each HTML string below into Supabase Dashboard:
 *   Authentication → Email Templates → [template name]
 *
 * Supabase replaces {{ .ConfirmationURL }} and {{ .SiteURL }} at send time.
 * ─────────────────────────────────────────────────────────────────────────── */

const LOGO_BLOCK = `
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="background:#00D4D0;width:38px;height:38px;border-radius:7px;text-align:center;vertical-align:middle;line-height:38px;">
                <span style="color:#050508;font-family:monospace;font-weight:900;font-size:13px;">AI</span>
              </td>
              <td style="padding-left:12px;vertical-align:middle;">
                <span style="color:#111111;font-size:22px;font-weight:900;letter-spacing:0.2em;text-transform:uppercase;">InAI</span>
              </td>
            </tr></table>`;

function supabaseTemplate(
  headline: string,
  body: string,
  ctaText: string,
  footerNote: string,
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${headline}</title>
</head>
<body style="margin:0;padding:0;background:#f0f2f5;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f0f2f5;padding:40px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" border="0"
        style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.06);">
        <tr>
          <td style="padding:32px 40px 24px;border-bottom:3px solid #00D4D0;">${LOGO_BLOCK}
          </td>
        </tr>
        <tr>
          <td style="padding:40px 40px 32px;">
            <h1 style="margin:0 0 16px;color:#111111;font-size:26px;font-weight:700;line-height:1.3;font-family:Arial,sans-serif;">${headline}</h1>
            <p style="margin:0 0 28px;color:#444444;font-size:15px;line-height:1.65;font-family:Arial,sans-serif;">${body}</p>
            <table cellpadding="0" cellspacing="0" border="0"><tr>
              <td style="background:#00D4D0;border-radius:6px;">
                <a href="{{ .ConfirmationURL }}"
                   style="display:inline-block;padding:14px 32px;color:#050508;font-family:Arial,sans-serif;font-size:15px;font-weight:700;text-decoration:none;letter-spacing:0.02em;"
                   target="_blank">${ctaText}</a>
              </td>
            </tr></table>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;padding:24px 40px;border-top:1px solid #e5e7eb;">
            <p style="margin:0 0 12px;color:#6b7280;font-size:12px;line-height:1.5;font-family:Arial,sans-serif;">${footerNote}</p>
            <p style="margin:0;color:#9ca3af;font-size:11px;line-height:1.5;font-family:Arial,sans-serif;">
              © 2025 InAI · All rights reserved ·
              <a href="{{ .SiteURL }}" style="color:#9ca3af;text-decoration:underline;">inai.am</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/**
 * Password Reset
 * Supabase: Authentication → Email Templates → Reset Password
 * Subject: Reset your InAI password
 */
export const SUPABASE_RESET_PASSWORD_HTML = supabaseTemplate(
  "Forgot your password?",
  "We received a request to reset the password for your InAI account.<br><br>Click the button below to choose a new one. This link expires in <strong>1 hour</strong>.",
  "Reset my password",
  "If you didn't request this, you can safely ignore this email. Your password will not change.",
);

/**
 * Magic Link (passwordless login)
 * Supabase: Authentication → Email Templates → Magic Link
 * Subject: Your InAI login link
 */
export const SUPABASE_MAGIC_LINK_HTML = supabaseTemplate(
  "Here's your sign-in link",
  "Click the button below to securely log in to your InAI account.<br><br>This link is valid for <strong>10 minutes</strong> and can only be used once.",
  "Log in to InAI",
  "If you didn't request this, please ignore this email. Your account is safe.",
);

/**
 * Confirm Signup
 * Supabase: Authentication → Email Templates → Confirm signup
 * Subject: Confirm your InAI account
 */
export const SUPABASE_CONFIRM_SIGNUP_HTML = supabaseTemplate(
  "Confirm your email address",
  "Thanks for signing up for InAI. Click the button below to verify your email and activate your account.",
  "Confirm my account",
  "If you didn't create an InAI account, you can safely ignore this email.",
);

/**
 * Change Email Address
 * Supabase: Authentication → Email Templates → Change Email Address
 * Subject: Confirm your new InAI email address
 */
export const SUPABASE_CHANGE_EMAIL_HTML = supabaseTemplate(
  "Confirm your new email",
  "We received a request to update the email address on your InAI account.<br><br>Click the button below to confirm this change.",
  "Confirm new email",
  "If you didn't request this change, please contact us immediately at hello@inai.am.",
);
