import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createDb } from "./src/db/client.js";

const adminUrl = "postgres://fena:fena@localhost:5433/fena";
const testUrl = "postgres://fena:fena@localhost:5433/fena_test";

export default async function setup(): Promise<void> {
  const admin = postgres(adminUrl, { max: 1 });
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await admin`select 1`;
      break;
    } catch (error) {
      if (attempt === 29) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }

  const existing = await admin`select 1 from pg_database where datname = 'fena_test'`;
  if (existing.length === 0) await admin.unsafe("create database fena_test");
  await admin.end();

  const { db, queryClient } = createDb(testUrl, 1);
  const folder = fileURLToPath(new URL("./drizzle", import.meta.url));
  await migrate(db, { migrationsFolder: folder });
  await queryClient.end();
}
