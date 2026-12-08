import type { InvitationEmailPayload } from "./types";

export function renderInvitationEmail(payload: InvitationEmailPayload) {
  const subject = `Join ${payload.organizationName} on Gitzmo`;
  const text = [
    `${payload.invitedByUsername} (${payload.invitedByEmail}) invited you to join ${payload.organizationName} on Gitzmo.`,
    "",
    `Accept the invite: ${payload.inviteLink}`,
    "",
    "This invitation expires in 48 hours.",
  ].join("\n");

  const html = `
    <div style="font-family:'IBM Plex Sans',Segoe UI,sans-serif;line-height:1.5;color:#111">
      <p><strong>${escapeHtml(payload.invitedByUsername)}</strong>
      (${escapeHtml(payload.invitedByEmail)}) invited you to join
      <strong>${escapeHtml(payload.organizationName)}</strong> on Gitzmo.</p>
      <p><a href="${escapeAttr(payload.inviteLink)}" style="color:#007A68">Accept invitation</a></p>
      <p style="color:#666;font-size:13px">This invitation expires in 48 hours.</p>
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
