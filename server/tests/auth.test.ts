import { describe, expect, it, spyOn } from "bun:test"

import { db } from "@server/src/db/client"
import { user } from "@server/src/db/schema"
import { api, ok, request, signIn, workflowInput } from "@server/tests/request"
import { eq } from "drizzle-orm"

const json = (method: string, path: string, body: unknown) =>
  request(method, path, body, null)

describe("accounts", () => {
  it.each([
    ["GET", "/api/services", undefined],
    ["GET", "/api/workflows", undefined],
    ["POST", "/api/workflows", workflowInput()],
    ["GET", "/api/runs/unknown", undefined]
  ])("%s %s needs a session", async (method, path, body) => {
    const response = await request(method, path, body, null)
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ message: "Sign in to continue" })
  })

  it("refuses to sign in before the email is confirmed", async () => {
    using log = spyOn(console, "log")
    const email = "unconfirmed@example.com"
    await db.delete(user).where(eq(user.email, email))
    const body = { name: "Test", email, password: "test-password" }
    expect((await json("POST", "/api/auth/sign-up/email", body)).status).toBe(
      200
    )
    expect(log).toHaveBeenCalledWith(
      expect.stringMatching(/^Confirm unconfirmed@example\.com: \d{6}$/)
    )
    const response = await json("POST", "/api/auth/sign-in/email", body)
    expect(response.status).toBe(403)
    expect(response.headers.get("set-cookie")).toBeNull()
  })

  it("hides a workflow from other users", async () => {
    const { id } = ok(await api.workflows.post(workflowInput()))
    const other = await signIn("other@example.com")
    expect(
      (await request("GET", `/api/workflows/${id}`, undefined, other)).status
    ).toBe(404)
    expect(
      await (await request("GET", "/api/workflows", undefined, other)).json()
    ).toEqual([])
    await request("DELETE", `/api/workflows/${id}`)
  })
})
