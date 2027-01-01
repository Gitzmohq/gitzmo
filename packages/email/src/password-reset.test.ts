import { describe, expect, it } from "vitest";
import { renderPasswordResetEmail } from "./password-reset";

describe("password reset email", () => {
  it("renders a safe reset link and subject", () => {
    const rendered = renderPasswordResetEmail({
      email: "ada@example.com",
      name: "Ada <script>",
      resetLink: "http://localhost:3000/reset-password?token=abc",
    });
    expect(rendered.subject).toBe("Reset your Gitzmo password");
    expect(rendered.text).toContain("http://localhost:3000/reset-password?token=abc");
    expect(rendered.html).toContain("http://localhost:3000/reset-password?token=abc");
    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("Ada &lt;script&gt;");
    expect(rendered.text.includes("—")).toBe(false);
  });
});
