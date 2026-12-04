import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb, databaseUrl } from "./client.js";

const folder = fileURLToPath(new URL("../../drizzle", import.meta.url));
const { db, queryClient } = createDb(databaseUrl(), 1);

await migrate(db, { migrationsFolder: folder });
await queryClient.end();
