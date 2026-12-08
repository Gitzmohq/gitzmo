import { describe, expect, it } from "vitest";
import { createConsoleEmailSender } from "./console";
import { renderInvitationEmail } from "./invitation";

describe("console mailer", () => {
  it("sends without requiring network credentials", async () => {
    const sender = createConsoleEmailSender();
    const rendered = renderInvitationEmail({
      email: "a@example.com",
      invitedByUsername: "Ada",
      invitedByEmail: "ada@example.com",
      organizationName: "Gitzmo",
      inviteLink: "http://localhost:3000/invite/1",
    });
    await expect(
      sender.send({
        to: "a@example.com",
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      }),
    ).resolves.toBeUndefined();
  });
});
