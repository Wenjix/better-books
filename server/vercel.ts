import { blobStore } from "./blobStore.js";
import { readPlates } from "./plates.js";
import { serve } from "./serve.js";

/** What each function in /api exports: the marks service on Vercel, with Blob behind it. */
let plates: string[] | null = null;

export function respond(request: Request): Promise<Response> {
  plates ??= readPlates();
  return serve(request, { store: blobStore(), plates, env: process.env });
}
