import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import {
  change,
  day,
  entrySchema,
  rupees,
  type Proposal,
  type Review,
} from "../shared/ledger";
import {
  audit,
  book,
  lockMerchant,
  Problem,
  type Store,
  type Sql,
} from "./store";
import { seed } from "../database/seed/demo";
import { parser } from "./parser";
import { matches, readCsv } from "./reconciliation";

const uuid = z.string().uuid();
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const manual = z
  .object({
    entries: z.array(entrySchema).min(1).max(8),
    customer: uuid.nullable(),
    currency: z.literal("INR"),
  })
  .strict();
const draft = z
  .object({
    transcript: z.string().trim().min(1).max(2000),
    selected: uuid.optional(),
    manual: manual.optional(),
  })
  .strict();
export function createApp(store: Store) {
  const app = express();
  const scriptSources = new Set(["'self'"]);
  for (const file of ["frontend/out/index.html", "frontend/out/404.html"]) {
    if (!existsSync(file)) continue;
    const html = readFileSync(file, "utf8");
    for (const match of html.matchAll(
      /<script\b[^>]*>([\s\S]*?)<\/script>/gi,
    )) {
      if (match[1])
        scriptSources.add(
          "'sha256-" +
            createHash("sha256").update(match[1]).digest("base64") +
            "'",
        );
    }
  }
  app.disable("x-powered-by");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "script-src": [...scriptSources],
          "upgrade-insecure-requests": null,
        },
      },
    }),
    express.json({ limit: "160kb" }),
  );
  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.get("/api/ready", async (_req, res) => {
    const versions = await store.transaction((sql) =>
      sql("SELECT version FROM schema_versions WHERE version=2"),
    );
    if (!versions.length) throw new Problem(503, "Ledger setup is incomplete.");
    res.json({ ready: true });
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 180,
      standardHeaders: "draft-7",
      legacyHeaders: false,
    }),
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (
        req.method !== "GET" &&
        (req.get("X-Rupiya-Request") !== "1" ||
          (req.headers.origin &&
            new URL(req.headers.origin).host !== req.get("host")))
      )
        throw new Problem(403, "Reload Rupiya and retry.");
      next();
    },
  );
  const token = (req: Request) =>
    req.headers.cookie?.match(/(?:^|; )rupiya=([a-f0-9]{64})(?:;|$)/)?.[1] ??
    "";
  const identity = async (sql: Sql, req: Request) =>
    (
      await sql<{ id: string }>(
        "SELECT id FROM merchants WHERE token_hash=$1 AND created_at > now()-interval '30 days'",
        [hash(token(req))],
      )
    )[0]?.id;
  app.post(
    "/api/session",
    rateLimit({ windowMs: 60000, limit: 20 }),
    async (req, res) => {
      z.object({})
        .strict()
        .parse(req.body ?? {});
      const secret = randomBytes(32).toString("hex");
      const created = await store.transaction(async (sql) => {
        if (await identity(sql, req)) return false;
        const m = randomUUID();
        await sql("INSERT INTO merchants(id,token_hash) VALUES($1,$2)", [
          m,
          hash(secret),
        ]);
        await seed(sql, m);
        return true;
      });
      if (created)
        res.cookie("rupiya", secret, {
          httpOnly: true,
          sameSite: "strict",
          secure: req.secure || process.env.COOKIE_SECURE === "true",
          maxAge: 30 * 86400000,
          path: "/",
        });
      res.json({ demo: true });
    },
  );
  function route(
    method: "get" | "post" | "delete",
    path: string,
    work: (sql: Sql, m: string, req: Request) => Promise<unknown>,
  ) {
    app[method]("/api/" + path, async (req, res) => {
      const result = await store.transaction(async (sql) => {
        const m = await identity(sql, req);
        if (!m) throw new Problem(401, "Start a demo session.");
        await lockMerchant(sql, m);
        return work(sql, m, req);
      });
      res.json(result);
    });
  }
  route("get", "book", (sql, m) => book(sql, m));
  route("get", "customers", async (sql, m) => (await book(sql, m)).customers);
  route("get", "customers/:id", async (sql, m, req) => {
    const id = uuid.parse(req.params.id),
      b = await book(sql, m),
      customer = b.customers.find((c) => c.id === id);
    if (!customer) throw new Problem(404, "Customer unavailable.");
    return { customer, activity: b.activity.filter((t) => t.customer === id) };
  });
  route("get", "transactions", async (sql, m, req) => {
    const q = z
      .object({
        date: z.string().date().optional(),
        customer: uuid.optional(),
        kind: z.enum(["credit", "sale", "payment", "expense"]).optional(),
        method: z.enum(["upi", "cash"]).optional(),
      })
      .strict()
      .parse(req.query);
    return (await book(sql, m)).activity.filter(
      (t) =>
        (!q.date || day(t.occurred) === q.date) &&
        (!q.customer || t.customer === q.customer) &&
        (!q.kind || t.kind === q.kind) &&
        (!q.method || q.method === t.method),
    );
  });
  route("post", "proposals", async (sql, m, req): Promise<Review> => {
    const input = draft.parse(req.body),
      b = await book(sql, m);
    const result =
      input.manual ?? parser.interpret(input.transcript, b, input.selected);
    if (!("entries" in result)) return result;
    const person = b.customers.find((c) => c.id === result.customer);
    if (result.customer && !person)
      throw new Problem(404, "Customer unavailable.");
    if (
      !person &&
      result.entries.some((e) => ["credit", "payment"].includes(e.kind))
    )
      throw new Problem(400, "Choose a customer.");
    const before = person?.balance ?? null;
    const proposal: Proposal = {
      id: randomUUID(),
      customer: result.customer,
      entries: result.entries,
      before,
      after:
        before === null
          ? null
          : before + result.entries.reduce((n, e) => n + change(e), 0),
      transcript: input.transcript,
    };
    await sql(
      "INSERT INTO proposals(merchant,id,transcript,payload,balance_before) VALUES($1,$2,$3,$4,$5)",
      [m, proposal.id, input.transcript, JSON.stringify(proposal), before],
    );
    await audit(sql, m, "proposed", proposal.id);
    return { proposal };
  });
  route("post", "proposals/:id/confirm", async (sql, m, req) => {
    z.object({ confirm: z.literal("save") })
      .strict()
      .parse(req.body);
    const id = uuid.parse(req.params.id);
    const [row] = await sql<{ payload: Proposal; confirmed: boolean }>(
      "SELECT payload,confirmed FROM proposals WHERE merchant=$1 AND id=$2 FOR UPDATE",
      [m, id],
    );
    if (!row) throw new Problem(404, "Proposal unavailable.");
    const p = row.payload;
    if (!row.confirmed) {
      if (
        p.customer &&
        (await book(sql, m)).customers.find((c) => c.id === p.customer)
          ?.balance !== p.before
      )
        throw new Problem(409, "Balance changed. Review a fresh proposal.");
      for (const [i, e] of p.entries.entries())
        await sql(
          "INSERT INTO transactions(merchant,id,customer,proposal,position,kind,paise,method,actor) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",
          [m, randomUUID(), p.customer, id, i, e.kind, e.paise, e.method, m],
        );
      await sql(
        "UPDATE proposals SET confirmed=true WHERE merchant=$1 AND id=$2",
        [m, id],
      );
      await audit(sql, m, "confirmed", id);
    }
    const records = await sql<{ id: string }>(
      "SELECT id FROM transactions WHERE merchant=$1 AND proposal=$2 ORDER BY position",
      [m, id],
    );
    if (records.length !== p.entries.length) throw Error("Verification failed");
    return { records, book: await book(sql, m) };
  });
  route("post", "transactions/:id/reverse", async (sql, m, req) => {
    const { reason, confirm } = z
      .object({
        reason: z.string().trim().min(1).max(300),
        confirm: z.literal("reverse"),
      })
      .strict()
      .parse(req.body);
    const id = uuid.parse(req.params.id),
      b = await book(sql, m),
      t = b.activity.find((t) => t.id === id);
    if (!t || t.reverses) throw new Problem(404, "Original entry unavailable.");
    if (!b.activity.some((t) => t.reverses === id)) {
      await sql(
        "INSERT INTO transactions(merchant,id,customer,kind,paise,method,actor,reverses,reason) VALUES($1,$2,$3,$4,$5,$6,$9,$7,$8)",
        [m, randomUUID(), t.customer, t.kind, t.paise, t.method, id, reason, m],
      );
      await audit(sql, m, confirm, id);
    }
    return book(sql, m);
  });
  route("get", "reconciliation", async (sql, m) =>
    matches(sql, m, (await book(sql, m)).activity),
  );
  route("post", "reconciliation/import", async (sql, m, req) => {
    const { filename, csv } = z
      .object({
        filename: z
          .string()
          .max(200)
          .regex(/\.csv$/i),
        csv: z.string().max(100000),
      })
      .strict()
      .parse(req.body);
    if (!filename || Buffer.byteLength(csv) > 100000)
      throw new Problem(400, "Choose a CSV under 100 KB.");
    for (const r of readCsv(csv))
      await sql("INSERT INTO statement_rows(merchant,id,original,source_record,source_filename) VALUES($1,$2,$3,$4,$5)", [
        m,
        randomUUID(),
        JSON.stringify(r.original),r.raw,filename,
      ]);
    return matches(sql, m, (await book(sql, m)).activity);
  });
  route("post", "reconciliation/:id", async (sql, m, req) => {
    const id = uuid.parse(req.params.id),
      input = z
        .discriminatedUnion("action", [
          z.object({ action: z.literal("reject") }).strict(),
          z.object({ action: z.literal("link"), payment: uuid }).strict(),
        ])
        .parse(req.body);
    const activity = (await book(sql, m)).activity,
      rows = await matches(sql, m, activity),
      row = rows.find((r) => r.id === id);
    if (!row) throw new Problem(404, "Statement row unavailable.");
    const payment = input.action === "link" ? input.payment : null;
    if (
      payment &&
      (!row.candidates.includes(payment) ||
        rows.some((r) => r.id !== id && r.linked === payment))
    )
      throw new Problem(409, "Choose an available matching payment.");
    await sql(
      "INSERT INTO decisions(merchant,row_id,payment,action) VALUES($1,$2,$3,$4)",
      [m, id, payment, input.action],
    );
    return matches(sql, m, activity);
  });
  route("post", "reports", async (sql, m, req) => {
    const input = z
        .object({ customer: uuid, kind: z.enum(["reminder", "statement"]) })
        .strict()
        .parse(req.body),
      b = await book(sql, m),
      c = b.customers.find((c) => c.id === input.customer);
    if (!c) throw new Problem(404, "Customer unavailable.");
    const balance =
      c.balance < 0
        ? "Advance " + rupees(-c.balance)
        : "Balance due " + rupees(c.balance);
    const lines = b.activity
      .filter((t) => t.customer === c.id)
      .map((t) =>
        [
          day(t.occurred),
          t.reverses ? "Reversal" : t.kind,
          rupees(t.paise),
          t.method,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    return {
      text:
        input.kind === "reminder"
          ? "Hello " +
            c.name +
            ", your shop balance is " +
            balance +
            ". Please check your khata. Thank you."
          : [c.name, c.detail, ...lines, balance].join("\n"),
    };
  });
  route("get", "export", async (sql, m) => {
    const tables = [
      "customers",
      "transactions",
      "proposals",
      "statement_rows",
      "decisions",
      "audit_events",
    ] as const;
    const data: Record<string, unknown> = {};
    for (const table of tables)
      data[table] = await sql("SELECT * FROM " + table + " WHERE merchant=$1", [
        m,
      ]);
    return data;
  });
  route("delete", "data", async (sql, m, req) => {
    z.object({ confirm: z.literal("delete my demo") })
      .strict()
      .parse(req.body);
    await sql("DELETE FROM merchants WHERE id=$1", [m]);
    return { deleted: true };
  });
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Endpoint unavailable." }),
  );
  app.use(express.static("frontend/out"));
  app.use(
    (error: unknown, _req: Request, res: Response, next: NextFunction) => {
      if (res.headersSent) {
        next(error);
        return;
      }
      const status =
        error instanceof Problem
          ? error.status
          : error instanceof z.ZodError || error instanceof SyntaxError
            ? 400
            : typeof error === "object" &&
                error &&
                "status" in error &&
                error.status === 413
              ? 413
              : 503;
      res.status(status).json({
        error:
          error instanceof Problem
            ? error.message
            : status === 400
              ? "Check the submitted fields."
              : status === 413
                ? "File too large."
                : "Service unavailable. Retry shortly.",
      });
    },
  );
  return app;
}
