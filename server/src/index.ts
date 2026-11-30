import { app } from "./app";

const port = Number(process.env.PORT ?? 8080);

app.listen(port);
console.log(`Server on http://localhost:${port}, API reference on /openapi`);
