import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? "postgres://fena:fena@localhost:5433/fena";
}

export function createDb(url = databaseUrl(), max = 10) {
  const queryClient = postgres(url, { max });
  const db = drizzle(queryClient, { schema });
  return { db, queryClient };
}

export type AppDb = ReturnType<typeof createDb>["db"];
