/**
 * HTTP integration tests. Each runs the real Express app, migrations and
 * seed against an in-process PostgreSQL (PGlite); nothing is mocked.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../backend/app";
import { loadConfig } from "../backend/config";
import { migrate } from "../backend/db/migrate";
import { embedded, type Store } from "../backend/db/store";
import type { Interpreter } from "../backend/parsing/interpreter";
import type {
  Book,
  Confirmation,
  Khata,
  Match,
  Proposal,
  Question,
} from "../shared/contracts";
import { day, daysAgo } from "../shared/time";

let db: Store, server: Server, url: string;

beforeAll(async () => {
  db = await embedded();
  await migrate(db);
  await migrate(db); // applying twice must be harmless
  server = createApp(db).listen(0, "127.0.0.1");
  await new Promise<void>((ready) => server.once("listening", ready));
  url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
}, 45000);

afterAll(async () => {
  if (server) await new Promise<void>((done) => server.close(() => done()));
  await db?.close();
});

function request(cookie: string) {
  return (path: string, body?: unknown, method = body ? "POST" : "GET") =>
    fetch(url + "/api/" + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Rupiya-Request": "1",
        Cookie: cookie,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
}
const anonymous = request("");

/** Opens a fresh, separately seeded demo shop and returns helpers for it. */
async function openShop() {
  const started = await anonymous("session", {});
  const call = request(started.headers.get("set-cookie")!.split(";")[0]);
  const json = async <T>(...args: Parameters<typeof call>) =>
    (await call(...args)).json() as Promise<T>;
  const book = () => json<Book>("book");
  const customer = async (name: string, detail?: string) =>
    (await book()).customers.find(
      (c) => c.name === name && (!detail || c.detail === detail),
    )!;
  const propose = (transcript: string, extra: object = {}) =>
    json<{ proposal: Proposal } & Question>("proposals", {
      transcript,
      ...extra,
    });
  const confirm = (id: string, word = "save") =>
    call(`proposals/${id}/confirm`, { confirm: word });
  return { call, json, book, customer, propose, confirm };
}

const khataSentence = (paid: number) =>
  `Ayush ka 500 rupaye baaki tha, aaj ${paid} UPI se diya aur 100 ka samaan udhaar le gaya.`;

describe("service", () => {
  it("accepts the configured frontend through the proxy and rejects foreign origins", async () => {
    const appOrigin = "https://shop.example";
    const http = { ...loadConfig(false).http, appOrigin, secureCookies: true };
    const hosted = createApp(db, undefined, http, false).listen(0, "127.0.0.1");
    try {
      await new Promise<void>(resolve => hosted.once("listening", resolve));
      const base = "http://127.0.0.1:" + (hosted.address() as AddressInfo).port;
      const session = (origin: string) => fetch(base + "/api/session", {
        method: "POST",
        headers: { Origin: origin, "X-Rupiya-Request": "1" },
      });

      expect((await fetch(base + "/")).status).toBe(404);
      expect((await session("https://other.example")).status).toBe(403);
      const response = await session(appOrigin);
      expect(response.status).toBe(200);
      const cookie = response.headers.get("set-cookie")!;
      expect(cookie).toContain("Secure");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Strict");
      const book = await fetch(base + "/api/book", { headers: { Cookie: cookie.split(";")[0] } });
      expect(book.status).toBe(200);
    } finally {
      await new Promise<void>(resolve => hosted.close(() => resolve()));
    }
  });

  it("reports liveness and readiness without a session", async () => {
    expect(await (await anonymous("health")).json()).toEqual({ ok: true });
    expect(await (await anonymous("ready")).json()).toEqual({ ready: true });
  });

  it("answers unknown API paths with JSON, not the interface", async () => {
    const missing = await anonymous("nothing-here");
    expect(missing.status).toBe(404);
    expect(await missing.json()).toHaveProperty("error");
  });
});

describe("recording by voice", () => {
  it("saves the ₹500 → ₹400 example only after explicit confirmation", async () => {
    const shop = await openShop();
    const before = await shop.book();

    const { proposal } = await shop.propose(khataSentence(200));
    expect(proposal).toMatchObject({
      before: 50000,
      after: 40000,
      source: "parser",
      transcript: khataSentence(200),
    });
    expect((await shop.book()).activity).toHaveLength(before.activity.length);

    expect((await shop.confirm(proposal.id)).ok).toBe(true);
    const khata = await shop.json<Khata>("customers/" + proposal.customer);
    expect(khata.customer.balance).toBe(40000);
    expect(khata.activity.map((line) => line.balance)).toEqual([
      50000, 30000, 40000,
    ]);
  });

  it("uses the corrected amount and saves nothing from the discarded draft", async () => {
    const shop = await openShop();
    const before = await shop.book();
    const discarded = (await shop.propose(khataSentence(200))).proposal;
    const corrected = (await shop.propose(khataSentence(300))).proposal;
    expect(corrected.after).toBe(30000);

    const saved: Confirmation = await (await shop.confirm(corrected.id)).json();
    expect(saved.book.activity).toHaveLength(before.activity.length + 2);
    expect((await shop.customer("Ayush")).balance).toBe(30000);
    // The first draft was approved against a balance that no longer holds.
    expect((await shop.confirm(discarded.id)).status).toBe(409);
    expect((await shop.customer("Ayush")).balance).toBe(30000);
  });

  it("treats anything but the word save as no approval", async () => {
    const shop = await openShop();
    const { proposal } = await shop.propose(khataSentence(200));
    for (const word of ["yes", "ok", "", "SAVE"])
      expect((await shop.confirm(proposal.id, word)).status).toBe(400);
    expect((await shop.call(`proposals/${proposal.id}/confirm`, {})).status).toBe(
      400,
    );
    expect((await shop.customer("Ayush")).balance).toBe(50000);
  });

  it("writes one set of entries when a confirmation is retried or raced", async () => {
    const shop = await openShop();
    const before = await shop.book();
    const { proposal } = await shop.propose(khataSentence(200));

    const [first, second] = await Promise.all([
      shop.confirm(proposal.id),
      shop.confirm(proposal.id),
    ]);
    const records = ((await first.json()) as Confirmation).records;
    expect(records).toHaveLength(2);
    expect(((await second.json()) as Confirmation).records).toEqual(records);
    const retry: Confirmation = await (await shop.confirm(proposal.id)).json();
    expect(retry.records).toEqual(records);
    expect(retry.book.activity).toHaveLength(before.activity.length + 2);
  });

  it("asks which Ramesh, then for each missing detail, before proposing", async () => {
    const shop = await openShop();
    const stationRoad = await shop.customer("Ramesh", "Station Road");
    const transcript = "Ramesh ne diye";

    const which = await shop.propose(transcript);
    expect(which.question).toBe("Which Ramesh?");
    expect(which.choices).toHaveLength(2);

    const selected = { selected: stationRoad.id };
    const howMuch = await shop.propose(transcript, selected);
    expect(howMuch.ask).toEqual({ entry: 0, field: "amount" });

    const answers = [{ entry: 0, field: "amount", value: "300" }];
    const how = await shop.propose(transcript, { ...selected, answers });
    expect(how.ask).toEqual({ entry: 0, field: "method" });

    answers.push({ entry: 0, field: "method", value: "cash" });
    const { proposal } = await shop.propose(transcript, { ...selected, answers });
    expect(proposal).toMatchObject({
      customer: stationRoad.id,
      entries: [{ kind: "payment", paise: 30000, method: "cash" }],
      before: 85000,
      after: 55000,
      transcript,
    });
  });

  it("stores no proposal and no entry for unclear or rejected speech", async () => {
    const shop = await openShop();
    const before = await shop.book();
    for (const transcript of [
      "yes",
      "Ayush ne around 300 cash diye",
      "Ramesh ne 300 cash nahi diye",
    ])
      expect(await shop.propose(transcript)).toHaveProperty("question");
    expect((await shop.book()).activity).toHaveLength(before.activity.length);
    expect(
      (await shop.propose("Ramesh ne 300 cash nahi diye")).question,
    ).toContain("“nahi”");
    const exported = await shop.json<{ proposals: unknown[] }>("export");
    expect(exported.proposals).toHaveLength(0);
  });

  it("dates an entry yesterday when the merchant says kal", async () => {
    const shop = await openShop();
    const collectedToday = (await shop.book()).totals.collections;
    const { proposal } = await shop.propose("Ayush ne kal 100 cash diye");
    expect(proposal.date).toBe(daysAgo(1));

    const { records, book }: Confirmation = await (
      await shop.confirm(proposal.id)
    ).json();
    const saved = book.activity.find((t) => t.id === records[0].id)!;
    expect(day(saved.occurred)).toBe(daysAgo(1));
    expect(book.totals.collections).toBe(collectedToday);
    expect((await shop.customer("Ayush")).balance).toBe(40000);
  });

  it("answers questions from the ledger without proposing anything", async () => {
    const shop = await openShop();
    expect(await shop.propose("Aaj kitna paisa aaya?")).toEqual({
      view: "home",
      answer: "Collected today: ₹700.",
    });
    expect(await shop.propose("Ayush ka poora hisaab batao")).toMatchObject({
      view: "khata",
      answer: "Ayush owes ₹500.",
    });
  });
});

describe("optional AI interpreter", () => {
  it("reports whether one is configured", async () => {
    expect(await (await anonymous("capabilities")).json()).toEqual({ ai: null });
  });

  it("labels proposals it read and validates them like any other", async () => {
    const ai: Interpreter = {
      name: "test AI",
      usesAi: true,
      interpret: () => ({
        intent: "record",
        by: "ai",
        customerName: "aayush",
        entries: [{ kind: "payment", paise: 20000, method: "upi" }],
        statedBalance: null,
        date: null,
      }),
    };
    const aiServer = createApp(db, ai).listen(0, "127.0.0.1");
    await new Promise<void>((ready) => aiServer.once("listening", ready));
    try {
      const base = "http://127.0.0.1:" + (aiServer.address() as AddressInfo).port;
      const post = (path: string, body: object, cookie = "") =>
        fetch(base + "/api/" + path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Rupiya-Request": "1",
            Cookie: cookie,
          },
          body: JSON.stringify(body),
        });
      expect(await (await fetch(base + "/api/capabilities")).json()).toEqual({
        ai: "test AI",
      });
      const cookie = (await post("session", {})).headers
        .get("set-cookie")!
        .split(";")[0];
      const reply = await (
        await post("proposals", { transcript: "ஆயுஷ் 200 UPI" }, cookie)
      ).json();
      expect(reply.proposal).toMatchObject({
        source: "ai",
        transcript: "ஆயுஷ் 200 UPI",
        before: 50000,
        after: 30000,
      });
    } finally {
      await new Promise<void>((done) => aiServer.close(() => done()));
    }
  });
});

describe("manual entry", () => {
  it("validates the same way and labels its source", async () => {
    const shop = await openShop();
    const ayush = await shop.customer("Ayush");
    const manual = (entries: object[], customer: string | null = ayush.id) =>
      shop.call("proposals", {
        transcript: "Manual entry",
        manual: { entries, customer, currency: "INR" },
      });

    const advance = await manual([
      { kind: "payment", paise: 80000, method: "cash" },
    ]);
    expect((await advance.json()).proposal).toMatchObject({
      source: "manual",
      after: -30000,
    });
    const expense = await manual(
      [{ kind: "expense", paise: 9000, method: "upi" }],
      null,
    );
    expect((await expense.json()).proposal).toMatchObject({
      customer: null,
      before: null,
      after: null,
    });

    const rejected = [
      manual([{ kind: "credit", paise: 100, method: null }], null),
      manual([{ kind: "payment", paise: 10.5, method: "cash" }]),
      manual([{ kind: "payment", paise: -100, method: "cash" }]),
      manual([{ kind: "payment", paise: 100, method: "cheque" }]),
      manual([{ kind: "credit", paise: 100, method: "cash" }]),
      manual([{ kind: "payment", paise: 100, method: "cash", balance: 0 }]),
      manual([]),
    ];
    for (const response of await Promise.all(rejected))
      expect(response.status).toBe(400);
    const usd = await shop.call("proposals", {
      transcript: "Manual entry",
      manual: { entries: [], customer: null, currency: "USD" },
    });
    expect(usd.status).toBe(400);
  });
});

describe("corrections", () => {
  it("reverses a saved entry once, with a reason, keeping history", async () => {
    const shop = await openShop();
    const { proposal } = await shop.propose(khataSentence(300));
    const { records, book }: Confirmation = await (
      await shop.confirm(proposal.id)
    ).json();
    const reverse = (body: object) =>
      shop.call(`transactions/${records[0].id}/reverse`, body);

    expect((await reverse({ confirm: "reverse", reason: " " })).status).toBe(400);
    expect((await reverse({ reason: "Entered in error" })).status).toBe(400);

    const ok = { confirm: "reverse", reason: "Entered in error" };
    const corrected: Book = await (await reverse(ok)).json();
    expect(corrected.activity).toHaveLength(book.activity.length + 1);
    expect(corrected.activity.find((t) => t.reverses)).toMatchObject({
      reverses: records[0].id,
      reason: "Entered in error",
    });
    expect((await shop.customer("Ayush")).balance).toBe(60000);

    const again: Book = await (await reverse(ok)).json();
    expect(again.activity).toHaveLength(corrected.activity.length);
  });
});

describe("merchant isolation", () => {
  it("requires a session and the same-origin request header", async () => {
    expect((await anonymous("book")).status).toBe(401);
    expect((await request("rupiya=" + "0".repeat(64))("book")).status).toBe(401);
    expect((await fetch(url + "/api/session", { method: "POST" })).status).toBe(
      403,
    );
    const crossSite = await fetch(url + "/api/session", {
      method: "POST",
      headers: { "X-Rupiya-Request": "1", Origin: "https://evil.example" },
    });
    expect(crossSite.status).toBe(403);
  });

  it("hides one shop's customers, proposals and entries from another", async () => {
    const mine = await openShop();
    const other = await openShop();
    const ayush = await mine.customer("Ayush");
    const { proposal } = await mine.propose(khataSentence(200));

    expect((await other.call("customers/" + ayush.id)).status).toBe(404);
    expect((await other.confirm(proposal.id)).status).toBe(404);
    const foreignCustomer = await other.call("proposals", {
      transcript: "Manual entry",
      manual: {
        entries: [{ kind: "payment", paise: 100, method: "cash" }],
        customer: ayush.id,
        currency: "INR",
      },
    });
    expect(foreignCustomer.status).toBe(404);
    const chosen = await other.propose("Ramesh ne 300 cash diye", {
      selected: ayush.id,
    });
    expect(chosen).toHaveProperty("question");

    const { records }: Confirmation = await (
      await mine.confirm(proposal.id)
    ).json();
    const reverse = await other.call(`transactions/${records[0].id}/reverse`, {
      confirm: "reverse",
      reason: "Wrong shop",
    });
    expect(reverse.status).toBe(404);
    expect((await mine.customer("Ayush")).balance).toBe(40000);
    expect(
      (await other.json<Book>("book")).activity.map((t) => t.id),
    ).not.toContain(records[0].id);
  });
});

describe("reconciliation, export and deletion", () => {
  it("imports a statement, links only on request and keeps decision history", async () => {
    const mine = await openShop();
    const other = await openShop();
    const { activity } = await mine.book();
    const seeded = activity.find((t) => t.reference === "DEMO-UPI-450")!;
    const today = day(seeded.occurred);
    const csv = [
      "date,amount,reference,customer",
      `${today},450,DEMO-UPI-450,Meena`,
      `${today},81,UNKNOWN,Asha`,
      `${today},60,REPEATED,Anil`,
      `${today},60,REPEATED,Anil`,
    ].join("\n");
    const upload = (filename: string, text = csv) =>
      mine.call("reconciliation/import", { filename, csv: text });

    expect((await upload("photo.png")).status).toBe(400);
    expect((await upload("empty.csv", "date,amount\n")).status).toBe(400);
    expect((await mine.json<Match[]>("reconciliation")).length).toBe(0);

    const rows: Match[] = await (await upload("sample.csv")).json();
    expect(rows.map((r) => r.status)).toEqual([
      "Suggested match",
      "Unmatched",
      "Possible duplicate",
      "Possible duplicate",
    ]);
    expect(rows.every((r) => r.linked === null)).toBe(true);
    expect((await mine.book()).activity).toHaveLength(activity.length);

    const resolve = (shop: typeof mine, row: Match, body: object) =>
      shop.call("reconciliation/" + row.id, body);
    const link = { action: "link", payment: seeded.id };
    expect((await resolve(other, rows[0], link)).status).toBe(404);
    expect((await resolve(mine, rows[1], link)).status).toBe(409);

    const rejected: Match[] = await (
      await resolve(mine, rows[0], { action: "reject" })
    ).json();
    expect(rejected[0].status).toBe("Rejected");
    const linked: Match[] = await (await resolve(mine, rows[0], link)).json();
    expect(linked[0]).toMatchObject({ status: "Matched", linked: seeded.id });

    const exported = await mine.json<Record<string, unknown[]>>("export");
    expect(exported.decisions).toHaveLength(2);
    expect(exported.statement_rows).toHaveLength(4);
    expect(await other.json<Match[]>("reconciliation")).toEqual([]);
  });

  it("deletes one shop's data on a typed confirmation and nobody else's", async () => {
    const mine = await openShop();
    const other = await openShop();
    expect((await mine.call("data", { confirm: "yes" }, "DELETE")).status).toBe(
      400,
    );
    expect(
      (await mine.call("data", { confirm: "delete my demo" }, "DELETE")).status,
    ).toBe(200);
    expect((await mine.call("book")).status).toBe(401);
    expect((await other.call("book")).status).toBe(200);
  });
});
