/**
 * Versioned schema migrations. Files in database/migrations are named
 * NNN-description.sql and applied once each, in order, under a table lock so
 * two app instances starting together cannot both apply the same file.
 */
import { readdir, readFile } from "node:fs/promises";
import type { Sql, Store } from "./store";

const directory = new URL("../../database/migrations/", import.meta.url);

type Migration = { version: number; file: string };

async function migrations(): Promise<Migration[]> {
  return (await readdir(directory))
    .filter((file) => /^\d{3}-.+\.sql$/.test(file))
    .sort()
    .map((file) => ({ version: Number(file.slice(0, 3)), file }));
}

async function applied(sql: Sql) {
  const rows = await sql<{ version: number }>(
    "SELECT version FROM schema_versions",
  );
  return new Set(rows.map((r) => r.version));
}

export async function migrate(store: Store) {
  const all = await migrations();
  await store.transaction(async (sql) => {
    await sql(
      "CREATE TABLE IF NOT EXISTS schema_versions(version integer PRIMARY KEY)",
    );
    await sql("LOCK TABLE schema_versions IN EXCLUSIVE MODE");
    const done = await applied(sql);
    for (const { version, file } of all) {
      if (done.has(version)) continue;
      await sql(await readFile(new URL(file, directory), "utf8"));
      await sql("INSERT INTO schema_versions VALUES($1)", [version]);
    }
  });
}

/** True once every migration shipped with this build has been applied. */
export async function schemaReady(store: Store) {
  const all = await migrations();
  const done = await store.transaction(applied);
  return all.every((m) => done.has(m.version));
}
