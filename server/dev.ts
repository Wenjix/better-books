import type { IncomingMessage, ServerResponse } from "node:http";
import { fileStore } from "./fileStore.js";
import { readPlates } from "./plates.js";
import { serve } from "./serve.js";

/**
 * The marks service inside `npm run dev`, with files for a store.
 * It always runs as a development deployment, so it can never touch the
 * competition circle whatever the shell's environment says.
 */
export async function serveNode(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 64 * 1024) break;
    chunks.push(chunk as Buffer);
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    // Over HTTP/2 the request line arrives as ":method", ":authority" and so on; those are not headers.
    if (typeof value === "string" && !name.startsWith(":")) headers.set(name, value);
  }
  const authority = req.headers[":authority"];
  const host = req.headers.host ?? (typeof authority === "string" ? authority : "localhost");
  headers.set("host", host);
  headers.set("x-real-ip", req.socket.remoteAddress ?? "local");
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const request = new Request(`https://${host}${req.url ?? "/"}`, {
    method: req.method,
    headers,
    body: hasBody ? Buffer.concat(chunks) : undefined,
  });
  const response = await serve(request, {
    store: fileStore(),
    plates: readPlates(),
    env: { MARKS_SALT: "dev-only-salt", ...process.env, VERCEL_ENV: "development" },
  });
  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(await response.text());
}
