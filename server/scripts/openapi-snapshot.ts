import { app } from "../src/app";

const response = await app.handle(new Request("http://localhost/openapi/json"));
await Bun.write(
  new URL("../openapi.json", import.meta.url),
  `${JSON.stringify(await response.json(), null, 2)}\n`,
);
