import type { EmailSender, SendEmailInput } from "./types";

export function createConsoleEmailSender(): EmailSender {
  return {
    provider: "console",
    async send(input: SendEmailInput) {
      const line = {
        provider: "console",
        to: input.to,
        subject: input.subject,
        text: input.text,
        htmlLength: input.html.length,
        time: new Date().toISOString(),
      };
      console.info(`[gitzmo:email] ${JSON.stringify(line)}`);
      if (input.text) {
        console.info(`[gitzmo:email:body]\n${input.text}`);
      }
    },
  };
}
