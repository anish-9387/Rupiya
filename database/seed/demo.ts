import { randomUUID } from "node:crypto";
import type { Sql } from "../../backend/db/store";
export async function seed(sql: Sql, merchant: string) {
  const names = [
    ["Ayush", "Market Road"],
    ["Ramesh", "Station Road"],
    ["Ramesh", "Temple Lane"],
    ["Meena", "Dairy Lane"],
  ];
  for (const [index, [name, detail]] of names.entries()) {
    const customer = randomUUID();
    await sql("INSERT INTO customers VALUES ($1,$2,$3,$4)", [
      merchant,
      customer,
      name,
      detail,
    ]);
    const add = async (
      kind: string,
      paise: number,
      method: string | null,
      offset: string,
      reference: string | null = null,
    ) =>
      sql(
        "INSERT INTO transactions(merchant,id,customer,kind,paise,method,occurred,reference,actor) VALUES($1,$2,$3,$4,$5,$6,((now() AT TIME ZONE 'Asia/Kolkata')::date + $7::interval) AT TIME ZONE 'Asia/Kolkata',$8,'demo seed')",
        [
          merchant,
          randomUUID(),
          customer,
          kind,
          paise,
          method,
          offset,
          reference,
        ],
      );
    if (index === 0) await add("credit", 50000, null, "-1 day");
    if (index === 1) await add("credit", 85000, null, "-2 days");
    if (index === 2) await add("sale", 25000, "cash", "0 seconds");
    if (index === 3) {
      await add("credit", 100000, null, "-1 day");
      await add("payment", 45000, "upi", "0 seconds", "DEMO-UPI-450");
    }
  }
}
