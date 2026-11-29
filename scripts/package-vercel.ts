import { cp, mkdir, writeFile } from "node:fs/promises";
import { builtScriptHashes } from "../backend/http/security";

const configuredOrigin = process.env.RENDER_API_ORIGIN;
if (!configuredOrigin) {
  throw new Error("Set RENDER_API_ORIGIN to the HTTPS origin of the Render web service.");
}

const upstream = new URL(configuredOrigin);
if (upstream.protocol !== "https:" || upstream.origin !== configuredOrigin) {
  throw new Error("RENDER_API_ORIGIN must be an HTTPS origin without credentials, path or trailing slash.");
}

const source = "frontend/out";
const output = ".vercel/output";
const policy = [
  "default-src 'self'",
  "script-src " + builtScriptHashes(source).join(" "),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

const routes = [
  { src: "/api/(.*)", dest: upstream.origin + "/api/$1", headers: { "Cache-Control": "private, no-store" } },
  {
    src: "/(.*)",
    headers: {
      "Content-Security-Policy": policy,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
    },
    continue: true,
  },
  { src: "^/$", dest: "/index.html" },
  { handle: "filesystem" },
  { src: "/(.*)", dest: "/404.html", status: 404 },
];

await mkdir(output, { recursive: true });
await cp(source, output + "/static", { recursive: true });
await writeFile(output + "/config.json", JSON.stringify({ version: 3, routes }, null, 2));
