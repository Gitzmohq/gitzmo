import { renderInvitationEmail } from "@gitzmo/email";
import { describe, expect, it } from "vitest";
import { canInvite } from "./permissions";

describe("invite flow helpers", () => {
  it("only privileged roles may invite", () => {
    expect(canInvite("viewer")).toBe(false);
    expect(canInvite("member")).toBe(false);
    expect(canInvite("reviewer")).toBe(true);
    expect(canInvite("admin")).toBe(true);
    expect(canInvite("owner")).toBe(true);
  });

  it("renders invite email with link and no raw HTML injection", () => {
    const rendered = renderInvitationEmail({
      email: "teammate@example.com",
      invitedByUsername: "Ada <script>alert(1)</script>",
      invitedByEmail: "ada@example.com",
      organizationName: "Acme & Co",
      inviteLink: "http://localhost:3000/invite/inv_123",
    });

    expect(rendered.subject).toContain("Acme & Co");
    expect(rendered.text).toContain("http://localhost:3000/invite/inv_123");
    expect(rendered.html).toContain("http://localhost:3000/invite/inv_123");
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("&lt;script&gt;");
    expect(rendered.html).toContain("Acme &amp; Co");
  });
});
