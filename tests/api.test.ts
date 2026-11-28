import { afterAll, beforeAll, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../backend/app";
import { embedded, migrate, type Store } from "../backend/store";
import type { Book, Proposal, Match } from "../shared/ledger";
let db: Store, server: Server, url: string, cookie: string, foreign: string;
async function call(
  path: string,
  body?: unknown,
  auth = cookie,
  method = body === undefined ? "GET" : "POST",
) {
  return fetch(url + "/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      "X-Rupiya-Request": "1",
      Cookie: auth ?? "",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
beforeAll(async () => {
  db = await embedded();
  await migrate(db);
  await migrate(db);
  server = createApp(db).listen(0, "127.0.0.1");
  await new Promise<void>((r) => server.once("listening", r));
  url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  cookie = (await call("session", {}, "")).headers
    .get("set-cookie")!
    .split(";")[0];
  foreign = (await call("session", {}, "")).headers
    .get("set-cookie")!
    .split(";")[0];
}, 45000);
afterAll(async () => {
  if (server) await new Promise<void>((r) => server.close(() => r()));
  await db?.close();
});
const transcript = (n: number) =>
  "Ayush ka 500 rupaye baaki tha, aaj " +
  n +
  " UPI se diya aur 100 ka samaan udhaar le gaya.";
it("persists the ₹400 demo balance after explicit confirmation", async () => {
  const auth = (await call("session", {}, "")).headers
    .get("set-cookie")!
    .split(";")[0];
  const { proposal } = await (
    await call("proposals", { transcript: transcript(200) }, auth)
  ).json();
  expect(
    (
      await call(
        "proposals/" + proposal.id + "/confirm",
        { confirm: "save" },
        auth,
      )
    ).ok,
  ).toBe(true);
  const { customer, activity } = await (
    await call("customers/" + proposal.customer, undefined, auth)
  ).json();
  expect(customer.balance).toBe(40000);
  expect(activity).toHaveLength(3);
});
it("previews, corrects, confirms once, isolates merchants and reverses entries", async () => {
  const first: Book = await (await call("book")).json(),
    ayush = first.customers.find((c) => c.name === "Ayush")!;
  const propose = async (n: number): Promise<Proposal> =>
    (await (await call("proposals", { transcript: transcript(n) })).json())
      .proposal;
  const discarded = await propose(200);
  expect(discarded.after).toBe(40000);
  const p = await propose(300);
  expect(p.after).toBe(30000);
  expect((await (await call("transactions")).json()).length).toBe(
    first.activity.length,
  );
  expect((await call("customers/" + ayush.id, undefined, foreign)).status).toBe(
    404,
  );
  expect(
    (await call("proposals/" + p.id + "/confirm", { confirm: "save" }, foreign))
      .status,
  ).toBe(404);
  expect(
    (await call("proposals/" + p.id + "/confirm", { confirm: "yes" })).status,
  ).toBe(400);
  const confirm = () =>
    call("proposals/" + p.id + "/confirm", { confirm: "save" });
  const [a, b] = await Promise.all([confirm(), confirm()]);
  const result = await a.json();
  expect(result.records).toHaveLength(2);
  expect(
    (await call("proposals/" + discarded.id + "/confirm", { confirm: "save" }))
      .status,
  ).toBe(409);
  expect(
    (
      await call(
        "transactions/" + result.records[0].id + "/reverse",
        { confirm: "reverse", reason: "Wrong shop" },
        foreign,
      )
    ).status,
  ).toBe(404);
  expect((await b.json()).records).toEqual(result.records);
  expect(result.book.activity).toHaveLength(first.activity.length + 2);
  expect(
    result.book.customers.find((c: { id: string }) => c.id === ayush.id)
      .balance,
  ).toBe(30000);
  const reverse = await call(
    "transactions/" + result.records[0].id + "/reverse",
    { confirm: "reverse", reason: "Entered in error" },
  );
  expect(reverse.status).toBe(200);
  expect(
    (await reverse.json()).customers.find(
      (c: { id: string }) => c.id === ayush.id,
    ).balance,
  ).toBe(60000);
  expect((await call("book", undefined, "")).status).toBe(401);
  expect((await fetch(url + "/api/session", { method: "POST" })).status).toBe(
    403,
  );
});
it("imports and resolves privately, exports decisions and deletes the demo", async () => {
  const { activity }: Book = await (await call("book")).json(),
    sample = activity.find((r) => r.reference === "DEMO-UPI-450")!;
  const { day } = await import("../shared/ledger");
  const csv =
    "date,amount,reference,customer\n" +
    day(sample.occurred) +
    ",450,DEMO-UPI-450,Meena";
  expect(
    (await call("reconciliation/import", { filename: "photo.png", csv }))
      .status,
  ).toBe(400);
  const rows: Match[] = await (
    await call("reconciliation/import", { filename: "sample.csv", csv })
  ).json();
  expect(rows[0].status).toBe("Suggested match");
  expect(
    (
      await call(
        "reconciliation/" + rows[0].id,
        { action: "link", payment: sample.id },
        foreign,
      )
    ).status,
  ).toBe(404);
  const linked: Match[] = await (
    await call("reconciliation/" + rows[0].id, {
      action: "link",
      payment: sample.id,
    })
  ).json();
  expect(linked[0].status).toBe("Matched");
  expect((await (await call("export")).json()).decisions).toHaveLength(1);
  expect(
    (await call("data", { confirm: "delete my demo" }, cookie, "DELETE"))
      .status,
  ).toBe(200);
  expect((await call("book")).status).toBe(401);
  expect((await call("book", undefined, foreign)).status).toBe(200);
});
