import pg from "pg";
import { mkdir, readFile } from "node:fs/promises";
import type { Activity, Customer } from "../shared/ledger";
import { summarize } from "./ledger";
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
export async function migrate(store: Store) {
  const migrations=["001-ledger.sql","002-statement-source.sql"];
  await store.transaction(async (sql) => {
    await sql(
      "CREATE TABLE IF NOT EXISTS schema_versions(version integer PRIMARY KEY)",
    );
    await sql("LOCK TABLE schema_versions IN EXCLUSIVE MODE");
    const applied=new Set((await sql<{version:number}>("SELECT version FROM schema_versions")).map(v=>v.version));
    for(const [index,filename] of migrations.entries()){
      const version=index+1;
      if(applied.has(version))continue;
      const schema=await readFile(new URL("../database/migrations/"+filename,import.meta.url),"utf8");
      await sql(schema);
      await sql("INSERT INTO schema_versions VALUES($1)",[version]);
    }
  });
}
export async function book(sql: Sql, merchant: string) {
  const people = await sql<Omit<Customer, "balance">>(
    "SELECT id,name,detail FROM customers WHERE merchant=$1 ORDER BY name,detail",
    [merchant],
  );
  const activity = await sql<Omit<Activity, "paise"> & { paise: string }>(
    "SELECT t.id,t.customer,c.name,t.kind,t.paise::text AS paise,t.method,t.occurred,t.reference,t.reverses,t.reason FROM transactions t LEFT JOIN customers c ON c.merchant=t.merchant AND c.id=t.customer WHERE t.merchant=$1 ORDER BY t.occurred DESC,t.position DESC,t.id",
    [merchant],
  );
  return summarize(
    people,
    activity.map((t) => ({ ...t, paise: Number(t.paise) })),
  );
}
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function lockMerchant(sql: Sql, m: string) {
  if (
    !(await sql("SELECT id FROM merchants WHERE id=$1 FOR UPDATE", [m])).length
  )
    throw new Problem(401, "Demo session expired.");
}
export async function audit(sql: Sql, m: string, event: string, id: string) {
  await sql(
    "INSERT INTO audit_events(merchant,event,subject) VALUES($1,$2,$3)",
    [m, event, id],
  );
}
