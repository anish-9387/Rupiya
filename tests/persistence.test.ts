import { expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { migrate } from "../backend/db/migrate";
import { embedded, type Store } from "../backend/db/store";
import { readBook } from "../backend/services/ledger";
import { seed } from "../database/seed/demo";

it("reopens a disk-backed PostgreSQL ledger without reseeding or losing a payment", async () => {
  const parent = resolve(tmpdir());
  const directory = await mkdtemp(join(parent, "rupiya-db-test-"));
  const merchant = randomUUID(),
    payment = randomUUID();
  let store: Store | undefined;
  try {
    store = await embedded(directory);
    await migrate(store);
    const ayush = await store.transaction(async (sql) => {
      await sql("INSERT INTO merchants(id,token_hash) VALUES ($1,$2)", [
        merchant,
        randomUUID(),
      ]);
      await seed(sql, merchant);
      const customer = (await readBook(sql, merchant)).customers.find(
        (c) => c.name === "Ayush",
      )!;
      await sql(
        "INSERT INTO transactions(merchant,id,customer,kind,paise,method,actor) VALUES ($1,$2,$3,'payment',20000,'upi',$4)",
        [merchant, payment, customer.id, merchant],
      );
      return customer.id;
    });
    await store.close();
    store = undefined;
    store = await embedded(directory);
    await migrate(store);
    const persisted = await store.transaction((sql) => readBook(sql, merchant));
    expect(persisted.customers).toHaveLength(4);
    expect(persisted.activity.filter((t) => t.id === payment)).toHaveLength(1);
    expect(persisted.customers.find((c) => c.id === ayush)?.balance).toBe(
      30000,
    );
  } finally {
    await store?.close();
    if (dirname(resolve(directory)) === parent)
      await rm(directory, { recursive: true, force: true });
  }
}, 180000);
