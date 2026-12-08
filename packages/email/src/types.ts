export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export type EmailSender = {
  readonly provider: "console" | "resend";
  send: (input: SendEmailInput) => Promise<void>;
};

export type InvitationEmailPayload = {
  email: string;
  invitedByUsername: string;
  invitedByEmail: string;
  organizationName: string;
  inviteLink: string;
};
