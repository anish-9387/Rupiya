import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { parseConfig } from "../backend/config";
import { groqInterpreter } from "../backend/parsing/groq-interpreter";
import { localParser } from "../backend/parsing/local-parser";
import { withAiFallback } from "../backend/parsing/with-ai-fallback";

const defaults = parseEnv(readFileSync(".env.example", "utf8"));

describe("runtime configuration", () => {
  it("identifies missing hosted bindings before connecting to a database", () => {
    expect(() => parseConfig({ ...defaults, RENDER: "true" }, false))
      .toThrow("APP_ORIGIN, DATABASE_URL");
  });

  it("uses the managed database on Render and rejects an embedded directory", () => {
    const values = {
      ...defaults, RENDER: "true", APP_ORIGIN: "https://shop.example",
      DATABASE_URL: "postgresql://db.internal/ledger",
    };
    expect(parseConfig(values, false).database.connectionString).toBe(values.DATABASE_URL);
    expect(() => parseConfig({ ...values, RUPIYA_LOCAL_DB: ".local/ledger" }, false))
      .toThrow("linked PostgreSQL");
  });
  it("opens the embedded demo with local rules and no credentials", () => {
    const config = parseConfig(defaults, true);
    expect(config.groq).toBeNull();
    expect(config.localDirectory).toBe(defaults.LOCAL_DB_DIRECTORY);
  });

  it("uses the supplied application and database ports", () => {
    const values = { ...defaults, PORT: "41327", PGPORT: "41328" };
    const config = parseConfig(values, false);
    expect(config.server.port).toBe(Number(values.PORT));
    expect(config.database.port).toBe(Number(values.PGPORT));
  });

  it.each(["", "-1", "65536", "abc"])(
    "rejects invalid port %j at startup",
    (PORT) => {
      expect(() => parseConfig({ ...defaults, PORT }, false)).toThrow("PORT");
    },
  );
});

describe("Groq transcript extraction", () => {
  const config = parseConfig(
    { ...defaults, GROQ_API_KEY: randomUUID() },
    false,
  ).groq!;
  const transcript = "A fictional customer paid one hundred rupees.";
  const message = {
    kind: "record",
    query: null,
    customer_name: "Ayush",
    entries: [{ kind: "payment", amount_rupees: "100", method: "cash" }],
    stated_balance_rupees: null,
    date: null,
  };

  it("sends the configured model and validates the structured reply", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: { content: JSON.stringify(message) },
          },
        ],
      }),
    );
    const result = await groqInterpreter(config, request).interpret(transcript);
    expect(result).toMatchObject({
      intent: "record",
      by: "ai",
      entries: [{ paise: 10000 }],
    });

    const [url, options] = request.mock.calls[0];
    expect(url).toBe(config.endpoint);
    expect(new Headers(options?.headers).get("authorization")).toBe(
      "Bearer " + config.apiKey,
    );
    const body = JSON.parse(String(options?.body));
    expect(body.model).toBe(config.model);
    expect(body.messages[1]).toEqual({ role: "user", content: transcript });
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema.additionalProperties).toBe(
      false,
    );
  });

  it.each([
    () => new Response(null, { status: 429 }),
    () => Response.json({ choices: [] }),
    () =>
      Response.json({
        choices: [{ finish_reason: "stop", message: { content: "{}" } }],
      }),
    () =>
      Response.json({
        choices: [{ finish_reason: "length", message: { content: "{" } }],
      }),
  ])(
    "asks for clarification when the provider cannot interpret the request",
    async (response) => {
      const interpreter = withAiFallback(
        localParser,
        groqInterpreter(config, async () => response()),
      );
      expect(await interpreter.interpret("unrecognized example")).toMatchObject(
        {
          intent: "unclear",
          reason: "ai-unavailable",
        },
      );
    },
  );
});
