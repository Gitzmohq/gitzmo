import { createConsoleEmailSender } from "./console";
import { renderInvitationEmail } from "./invitation";
import { type PasswordResetEmailPayload, renderPasswordResetEmail } from "./password-reset";
import { createResendEmailSender } from "./resend";
import type { EmailSender, InvitationEmailPayload, SendEmailInput } from "./types";

export type { EmailSender, InvitationEmailPayload, PasswordResetEmailPayload, SendEmailInput };
export {
  createConsoleEmailSender,
  createResendEmailSender,
  renderInvitationEmail,
  renderPasswordResetEmail,
};

export function createEmailSender(options: {
  provider: "console" | "resend";
  from: string;
  resendApiKey?: string;
}): EmailSender {
  if (options.provider === "resend") {
    if (!options.resendApiKey) {
      throw new Error("RESEND_API_KEY is required when EMAIL_PROVIDER=resend");
    }
    return createResendEmailSender({
      apiKey: options.resendApiKey,
      from: options.from,
    });
  }
  return createConsoleEmailSender();
}

export async function sendInvitationEmail(sender: EmailSender, payload: InvitationEmailPayload) {
  const rendered = renderInvitationEmail(payload);
  await sender.send({
    to: payload.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}

export async function sendPasswordResetEmail(
  sender: EmailSender,
  payload: PasswordResetEmailPayload,
) {
  const rendered = renderPasswordResetEmail(payload);
  await sender.send({
    to: payload.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  });
}
