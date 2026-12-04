import { buildApp } from "./app.js";
import { createDb, databaseUrl } from "./db/client.js";

const { db, queryClient } = createDb(databaseUrl());
const app = buildApp({ db, logger: true });
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";

await app.listen({ port, host });

async function shutdown() {
  await app.close();
  await queryClient.end();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
