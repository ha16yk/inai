"""Centralised HTML email templates.

All templates return a (subject, html) tuple. Inline styles only — email
clients strip <style> blocks, so everything must be inline.
"""

from __future__ import annotations

import html as _html


def esc(s: str) -> str:
    """HTML-escape a string to prevent XSS in email templates."""
    return _html.escape(str(s), quote=True)


_BASE = """<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#0a0a12;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr><td align="center" style="padding:40px 16px">
      <table width="560" cellpadding="0" cellspacing="0" border="0"
             style="background:#10101e;border:1px solid #1f2937;border-radius:4px;overflow:hidden">

        <!-- Logo bar -->
        <tr>
          <td style="padding:24px 32px;border-bottom:1px solid #1f2937">
            <span style="font-family:monospace;font-size:18px;font-weight:900;
                         letter-spacing:0.2em;color:#00d4d0;text-transform:uppercase">
              INAI
            </span>
          </td>
        </tr>

        <!-- Content -->
        <tr><td style="padding:32px">{content}</td></tr>

        <!-- Footer -->
        <tr>
          <td style="padding:20px 32px;border-top:1px solid #1f2937">
            <p style="margin:0;font-size:11px;color:#4b5563;font-family:monospace;
                      letter-spacing:0.05em">
              © InAi · <a href="https://inai.am" style="color:#00d4d0;text-decoration:none">inai.am</a>
              &nbsp;·&nbsp; You received this because you have an account on InAi.
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>"""

_H1 = '<h1 style="margin:0 0 8px;font-size:22px;font-weight:900;color:#e2e8f0;letter-spacing:-0.02em">{text}</h1>'
_P = '<p style="margin:16px 0;font-size:14px;line-height:1.6;color:#9ca3af">{text}</p>'
_BTN = (
    '<a href="{href}" style="display:inline-block;margin-top:8px;padding:12px 24px;'
    "background:#00d4d0;color:#050508;font-weight:700;font-size:13px;font-family:monospace;"
    'letter-spacing:0.1em;text-decoration:none;text-transform:uppercase">{label}</a>'
)
_HL = '<span style="color:#00d4d0;font-weight:600">{text}</span>'
_STRONG = '<strong style="color:#e2e8f0">{text}</strong>'


def _wrap(content: str) -> str:
    return _BASE.format(content=content)


# ── Individual templates ─────────────────────────────────────────────────────


def welcome(full_name: str) -> tuple[str, str]:
    """Sent after a new user signs up."""
    first = esc(full_name.split(maxsplit=1)[0] if full_name else "there")
    content = (
        _H1.format(text="Welcome to InAi")
        + _P.format(text=f"Hi {_HL.format(text=first)},")
        + _P.format(
            text=(
                "Your account is ready. Log in to your dashboard to explore AI solutions "
                "tailored to your industry, track your projects, and manage invoices."
            )
        )
        + _BTN.format(href="https://inai.am/dashboard", label="Open Dashboard →")
        + _P.format(
            text=(
                "If you have any questions, just reply to this email — "
                "our team responds within one business day."
            )
        )
    )
    return "Welcome to InAi", _wrap(content)


def invoice_ready(client_name: str, total: int, _invoice_id: str) -> tuple[str, str]:
    """Sent when an admin approves a draft invoice."""
    first = esc(client_name.split(maxsplit=1)[0] if client_name else "there")
    content = (
        _H1.format(text="Your invoice is ready")
        + _P.format(text=f"Hi {_HL.format(text=first)},")
        + _P.format(
            text=(
                f"A new invoice of {_STRONG.format(text=f'{total:,} AMD')} has been issued "
                "and is now ready for payment."
            )
        )
        + _P.format(
            text=(
                "You can view the invoice details and pay directly from your dashboard. "
                "We accept bank transfer."
            )
        )
        + _BTN.format(
            href="https://inai.am/dashboard/billing", label="View &amp; Pay Invoice →"
        )
        + _P.format(
            text="If you have any questions about this invoice, reply to this email."
        )
    )
    return "Your InAi invoice is ready", _wrap(content)


def hot_lead_alert(
    lead_name: str, lead_email: str, score: int, problem: str
) -> tuple[str, str]:
    """Internal alert sent to hello@inai.am when a hot lead comes in."""
    safe_name = esc(lead_name)
    safe_email = esc(lead_email)
    safe_problem = esc(problem) if problem else "—"
    bar_pct = score * 10
    bar_color = "#34d399" if score >= 8 else "#f59e0b"
    score_bar = (
        f'<div style="background:#1f2937;height:6px;border-radius:3px;margin:8px 0 16px">'
        f'<div style="background:{bar_color};height:6px;border-radius:3px;width:{bar_pct}%"></div>'
        f"</div>"
    )
    content = (
        _H1.format(text=f"Hot lead: {safe_name}")
        + _P.format(text=f"Score: {_HL.format(text=f'{score}/10')}")
        + score_bar
        + f'<table style="width:100%;border-collapse:collapse;margin:16px 0">'
        f'<tr><td style="padding:10px 0;border-bottom:1px solid #1f2937;font-size:13px;color:#6b7280;font-family:monospace;width:120px">Name</td>'
        f'<td style="padding:10px 0;border-bottom:1px solid #1f2937;font-size:13px;color:#e2e8f0">{safe_name}</td></tr>'
        f'<tr><td style="padding:10px 0;border-bottom:1px solid #1f2937;font-size:13px;color:#6b7280;font-family:monospace">Email</td>'
        f'<td style="padding:10px 0;border-bottom:1px solid #1f2937;font-size:13px;color:#00d4d0">'
        f'<a href="mailto:{safe_email}" style="color:#00d4d0">{safe_email}</a></td></tr>'
        f'<tr><td style="padding:10px 0;font-size:13px;color:#6b7280;font-family:monospace;vertical-align:top">Problem</td>'
        f'<td style="padding:10px 0;font-size:13px;color:#e2e8f0">{safe_problem}</td></tr>'
        f"</table>"
        + _BTN.format(
            href="https://inai.am/admin/clients", label="Open Lead in Admin →"
        )
    )
    return f"[InAi] Hot lead: {lead_name} (score {score}/10)", _wrap(content)


def referral_reward(referrer_name: str) -> tuple[str, str]:
    """Sent to a referrer when their reward is approved."""
    first = esc(referrer_name.split(maxsplit=1)[0] if referrer_name else "there")
    content = (
        _H1.format(text="Your reward has been approved!")
        + _P.format(text=f"Hi {_HL.format(text=first)},")
        + _P.format(
            text=(
                "Your referral has successfully converted to a paying client — "
                "congratulations! Your reward has been approved."
            )
        )
        + _P.format(
            text=(
                "Our team will reach out within "
                f"{_STRONG.format(text='2 business days')} to arrange the reward."
            )
        )
        + _P.format(text="Thank you for spreading the word about InAi!")
    )
    return "Your InAi referral reward is on its way!", _wrap(content)


def project_stage_update(
    client_name: str, project_name: str, new_stage: str
) -> tuple[str, str]:
    """Sent when a project moves to a new stage."""
    first = esc(client_name.split(maxsplit=1)[0] if client_name else "there")
    safe_project_name = esc(project_name)
    stage_label = esc(new_stage.replace("_", " ").title())
    stage_colors = {
        "development": "#3b82f6",
        "testing": "#f59e0b",
        "client_review": "#f97316",
        "live": "#00d4d0",
        "maintenance": "#6b7280",
    }
    color = stage_colors.get(new_stage, "#00d4d0")
    badge = (
        f'<span style="display:inline-block;padding:4px 12px;background:{color}20;'
        f"border:1px solid {color}40;color:{color};font-family:monospace;font-size:11px;"
        f'letter-spacing:0.1em;text-transform:uppercase">{stage_label}</span>'
    )
    content = (
        _H1.format(text="Project update")
        + _P.format(text=f"Hi {_HL.format(text=first)},")
        + _P.format(
            text=(
                f"Your project {_STRONG.format(text=safe_project_name)} has moved to a new stage:"
            )
        )
        + f'<div style="margin:16px 0">{badge}</div>'
        + _P.format(
            text=(
                "Log in to your dashboard to see the latest progress and leave feedback."
            )
        )
        + _BTN.format(href="https://inai.am/dashboard", label="View Project →")
    )
    return (
        f"[InAi] {project_name} — now in {new_stage.replace('_', ' ').title()}",
        _wrap(content),
    )
