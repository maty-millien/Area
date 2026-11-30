import { Elysia, t } from "elysia";

const User = t.Object({
  id: t.String(),
  email: t.String({ format: "email" }),
  name: t.String(),
  emailVerified: t.Boolean(),
});

export const me = new Elysia().get(
  "/me",
  () => ({
    id: "user_1",
    email: "demo@area.dev",
    name: "Demo User",
    emailVerified: true,
  }),
  { response: User, detail: { tags: ["Account"], summary: "Current user" } },
);
