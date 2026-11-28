import { createApp } from "./app";
import { embedded, migrate, postgres } from "./store";
import { existsSync } from "node:fs";
if (!existsSync("frontend/out/index.html"))
  throw Error("Build the interface with npm run build before starting Rupiya.");
const directory =
  process.env.RUPIYA_LOCAL_DB ||
  (process.argv.includes("--local") ? ".local/ledger" : undefined);
const store = directory ? await embedded(directory) : postgres();
await migrate(store);
const port = Number(process.env.PORT ?? 3000);
const server = createApp(store).listen(
  port,
  process.env.RUPIYA_BIND ?? "127.0.0.1",
  () => console.log("Rupiya listening on port " + port),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () =>
    server.close(async () => {
      await store.close();
      process.exit(0);
    }),
  );
