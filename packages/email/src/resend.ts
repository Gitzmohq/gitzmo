import { Resend } from "resend";
import type { EmailSender, SendEmailInput } from "./types";

export function createResendEmailSender(options: { apiKey: string; from: string }): EmailSender {
  const client = new Resend(options.apiKey);

  return {
    provider: "resend",
    async send(input: SendEmailInput) {
      const result = await client.emails.send({
        from: options.from,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
      });
      if (result.error) {
        throw new Error(`Resend failed: ${result.error.message}`);
      }
    },
  };
}
