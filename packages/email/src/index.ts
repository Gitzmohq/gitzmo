import { createConsoleEmailSender } from "./console";
import { renderInvitationEmail } from "./invitation";
import { createResendEmailSender } from "./resend";
import type { EmailSender, InvitationEmailPayload, SendEmailInput } from "./types";

export type { EmailSender, InvitationEmailPayload, SendEmailInput };
export { createConsoleEmailSender, createResendEmailSender, renderInvitationEmail };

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
