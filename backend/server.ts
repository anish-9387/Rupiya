/** Process entry point: pick a database, migrate it, start listening. */
import { existsSync } from "node:fs";
import { createApp } from "./app";
import { migrate } from "./db/migrate";
import { embedded, postgres } from "./db/store";
import {
  claudeInterpreter,
  withAiFallback,
} from "./parsing/claude-interpreter";
import { localParser } from "./parsing/local-parser";

if (!existsSync("frontend/out/index.html"))
  throw Error("Build the interface with npm run build before starting Rupiya.");

// PostgreSQL by default; an in-process PGlite directory for local development.
const localDirectory =
  process.env.RUPIYA_LOCAL_DB ||
  (process.argv.includes("--local") ? ".local/ledger" : undefined);
const store = localDirectory ? await embedded(localDirectory) : postgres();
await migrate(store);

// The AI interpreter is opt-in: without a key, transcripts never leave
// this server and only the built-in rules are used.
const interpreter = process.env.ANTHROPIC_API_KEY
  ? withAiFallback(localParser, claudeInterpreter())
  : localParser;
console.log("Understanding speech with " + interpreter.name);

const port = Number(process.env.PORT ?? 3000);
const server = createApp(store, interpreter).listen(
  port,
  process.env.RUPIYA_BIND ?? "127.0.0.1",
  () => console.log("Rupiya listening on port " + port),
);

/**
 * Stops taking requests, lets in-flight ones finish, then closes the
 * database. Closing it cleanly matters most for the embedded database,
 * which cannot reopen a folder that was left mid-write. Browsers hold idle
 * keep-alive connections open indefinitely, so those are dropped instead of
 * waited for.
 */
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  server.close(async () => {
    await store.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  // A request that is still busy after this long is abandoned.
  setTimeout(() => server.closeAllConnections(), 5000).unref();
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, shutdown);
