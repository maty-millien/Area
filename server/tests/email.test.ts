import { expect, it, mock, spyOn } from "bun:test"

import type { EmailMessage } from "@azure/communication-email"

const send = mock(async (message: EmailMessage) => message)
await mock.module("@azure/communication-email", () => ({
  EmailClient: class {
    beginSend = send
  }
}))

process.env.AZURE_EMAIL_CONNECTION_STRING = "test"
process.env.AZURE_EMAIL_SENDER = "sender@example.com"
const { auth } = await import("@/src/auth")

it("emails a single-use code and signs in after confirmation", async () => {
  using log = spyOn(console, "log")
  const body = {
    name: "Test",
    email: "new@example.com",
    password: "test-password"
  }
  await auth.api.signUpEmail({ body })
  expect(send).toHaveBeenCalledTimes(1)
  const [message] = send.mock.calls[0]
  expect(message.senderAddress).toBe("sender@example.com")
  expect(message.recipients.to).toEqual([{ address: body.email }])
  expect(message.content.plainText).not.toContain("http")
  const { email } = body
  await auth.api.sendVerificationEmail({ body: { email } })
  expect(send).toHaveBeenCalledTimes(2)
  const otp = send.mock.calls[1][0].content.plainText?.split("\n")[0] ?? ""
  expect(otp).toMatch(/^\d{6}$/)
  expect(log).not.toHaveBeenCalledWith(expect.stringContaining(otp))
  const verify = (code: string) =>
    auth.api.verifyEmailOTP({ body: { email, otp: code }, asResponse: true })
  expect((await verify(otp === "000000" ? "111111" : "000000")).ok).toBe(false)
  const response = await verify(otp)
  expect(response.status).toBe(200)
  expect(response.headers.get("set-cookie")).toBeTruthy()
  expect((await verify(otp)).ok).toBe(false)
  expect((await auth.api.signInEmail({ body })).user.emailVerified).toBe(true)
})
