import { app } from "./app";
import { env } from "./config/env";

app.listen({ port: env.API_PORT, hostname: "0.0.0.0" }, ({ port }) => {
  console.info(`API listening on port ${port}`);
});
