/** React Email / Resend stubs for invites and digests. */
export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
};

export type EmailSender = {
  send: (input: SendEmailInput) => Promise<void>;
};

export function createNoopEmailSender(): EmailSender {
  return {
    async send() {
      // no-op in scaffold
    },
  };
}
