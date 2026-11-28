/**
 * The transaction boundary. Every read and write goes through
 * `store.transaction`, so a multi-step write either lands completely or not
 * at all. Two adapters share the interface: PostgreSQL for Docker and
 * in-process PGlite for local development and tests.
 */
import pg from "pg";
import { mkdir } from "node:fs/promises";

export type Sql = <T = Record<string, unknown>>(
  query: string,
  params?: unknown[],
) => Promise<T[]>;

export interface Store {
  transaction<T>(work: (sql: Sql) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export function postgres(): Store {
  const pool = new pg.Pool({ connectionTimeoutMillis: 5000 });
  return {
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(
          async (q, p) => (await client.query(q, p)).rows,
        );
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

export async function embedded(directory?: string): Promise<Store> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (directory) await mkdir(directory, { recursive: true });
  const db = new PGlite(directory);
  return {
    transaction: (work) =>
      db.transaction((tx) =>
        work(async <T>(q: string, p?: unknown[]) => {
          // Migration files hold several statements, which need exec().
          if (!p && q.trim().includes(";")) {
            await tx.exec(q);
            return [];
          }
          return (await tx.query<T>(q, p)).rows;
        }),
      ),
    close: () => db.close(),
  };
}
