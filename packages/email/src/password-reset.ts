export type PasswordResetEmailPayload = {
  email: string;
  name?: string | null;
  resetLink: string;
};

export function renderPasswordResetEmail(payload: PasswordResetEmailPayload) {
  const subject = "Reset your Gitzmo password";
  const greeting = payload.name?.trim() ? `Hi ${payload.name.trim()},` : "Hi,";
  const text = [
    greeting,
    "",
    "We received a request to reset your Gitzmo password.",
    "",
    `Reset your password: ${payload.resetLink}`,
    "",
    "If you did not request this, you can ignore this email.",
    "This link expires in one hour.",
  ].join("\n");

  const html = `
    <div style="font-family:'IBM Plex Sans',Segoe UI,sans-serif;line-height:1.5;color:#111">
      <p>${escapeHtml(greeting)}</p>
      <p>We received a request to reset your Gitzmo password.</p>
      <p><a href="${escapeAttr(payload.resetLink)}" style="color:#18181b">Reset your password</a></p>
      <p style="color:#666;font-size:13px">If you did not request this, you can ignore this email. This link expires in one hour.</p>
    </div>
  `.trim();

  return { subject, text, html };
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value: string) {
  return escapeHtml(value).replaceAll("'", "&#39;");
}
