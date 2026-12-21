import { expect, it, spyOn } from "bun:test"

process.env.BREVO_API_KEY = "test"
process.env.BREVO_EMAIL_SENDER = "sender@example.com"
const { auth } = await import("@server/src/auth")

const readMessage = (body: unknown) => {
  if (typeof body !== "string") throw new Error("Expected a JSON email body")
  const message = JSON.parse(body) as unknown
  if (
    !message ||
    typeof message !== "object" ||
    !("textContent" in message) ||
    typeof message.textContent !== "string"
  ) {
    throw new Error("Expected email text")
  }
  return { ...message, textContent: message.textContent }
}

it("emails a single-use code and signs in after confirmation", async () => {
  using log = spyOn(console, "log")
  using send = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(
      Response.json({ messageId: "test" }, { status: 201 })
    )
    .mockResolvedValueOnce(
      Response.json({ messageId: "test" }, { status: 201 })
    )
  const body = {
    name: "Test",
    email: "new@example.com",
    password: "test-password"
  }
  await auth.api.signUpEmail({ body })
  expect(send).toHaveBeenCalledTimes(1)
  const [url, options] = send.mock.calls[0]
  expect(url).toBe("https://api.brevo.com/v3/smtp/email")
  expect(options?.headers).toEqual({
    "api-key": "test",
    "content-type": "application/json"
  })
  const message = readMessage(options?.body)
  expect(message).toMatchObject({
    sender: { name: "AREA", email: "sender@example.com" },
    to: [{ email: body.email }]
  })
  expect(message.textContent).not.toContain("http")
  const { email } = body
  await auth.api.sendVerificationEmail({ body: { email } })
  expect(send).toHaveBeenCalledTimes(2)
  const otp = readMessage(send.mock.calls[1][1]?.body).textContent.split(
    "\n"
  )[0]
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
