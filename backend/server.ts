/** Process entry point: pick a database, migrate it, start listening. */
import { existsSync } from "node:fs";
import { createApp } from "./app";
import { migrate } from "./db/migrate";
import { embedded, postgres } from "./db/store";
import { loadConfig } from "./config";
import { groqInterpreter } from "./parsing/groq-interpreter";
import { withAiFallback } from "./parsing/with-ai-fallback";
import { localParser } from "./parsing/local-parser";

const serveFrontend = !process.argv.includes("--api-only");
if (serveFrontend && !existsSync("frontend/out/index.html"))
  throw Error("Build the interface with npm run build before starting Rupiya.");

const config = loadConfig(process.argv.includes("--local"));
const store = config.localDirectory
  ? await embedded(config.localDirectory)
  : postgres(config.database);
await migrate(store);

// The AI interpreter is opt-in: without a key, transcripts never leave
// this server and only the built-in rules are used.
const interpreter = config.groq
  ? withAiFallback(localParser, groqInterpreter(config.groq))
  : localParser;
console.log("Understanding speech with " + interpreter.name);

const { port, host } = config.server;
const app = createApp(store, interpreter, config.http, serveFrontend);
const server = app.listen(port, host, () => {
  console.log("Rupiya listening on port " + port);
});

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
  setTimeout(
    () => server.closeAllConnections(),
    config.server.shutdownTimeoutMs,
  ).unref();
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, shutdown);
