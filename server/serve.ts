import { type MarksStore, type ServiceEnv, handle, resolveCircle } from "../src/marks/service.js";

/**
 * The marks service as a web handler: a Request in, a Response out.
 *
 * This is the thin layer between a platform (a Vercel function, the dev
 * server) and the rules in src/marks/service.ts. It reads the environment,
 * refuses anything that is not from this site, and never lets an error or a
 * device id out in a response.
 */

export interface ServeOptions {
  store: MarksStore;
  /** The plates that may hold marks: public/content/plates.json. */
  plates: string[];
  env: Record<string, string | undefined>;
}

/** Bodies are small JSON objects. Anything longer is refused before it is read. */
const MAX_BODY_BYTES = 1024;
const DEFAULT_DAILY_BUDGET = 25;

function json(status: number, body: unknown, circle?: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...(circle ? { "x-marks-circle": circle } : {}),
      "content-type": "application/json; charset=utf-8",
      // Counts and marks change; nothing between the service and the reader may keep an old answer.
      "cache-control": "no-store",
      "x-robots-tag": "noindex",
    },
  });
}

export async function serve(request: Request, options: ServeOptions): Promise<Response> {
  const { env } = options;
  const salt = env.MARKS_SALT;
  if (!salt) return json(503, { error: "The marks service is not set up." });

  // Same-origin only. Browsers say where a request comes from; anything from another site is refused.
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    return json(403, { error: "Marks can only be read from this site." });
  }

  let body = "";
  if (request.method === "POST") {
    if (Number(request.headers.get("content-length") ?? "0") > MAX_BODY_BYTES) {
      return json(413, { error: "The request is too large." });
    }
    body = await request.text();
  }

  const url = new URL(request.url);
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0];
  const service: ServiceEnv = {
    circle: resolveCircle(env),
    salt,
    plates: options.plates,
    likes: env.FEATURE_LIKES === "1",
    dailyBudget: Number(env.MARKS_DAILY_BUDGET) > 0 ? Number(env.MARKS_DAILY_BUDGET) : DEFAULT_DAILY_BUDGET,
    now: () => Date.now(),
    newId: () => crypto.randomUUID(),
  };

  try {
    const answer = await handle(
      {
        method: request.method,
        path: url.pathname + url.search,
        host: request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host,
        origin: request.headers.get("origin"),
        ip: (request.headers.get("x-real-ip") ?? forwarded ?? "unknown").trim(),
        body,
      },
      options.store,
      service,
    );
    return json(answer.status, answer.body, service.circle);
  } catch (err) {
    console.error("[marks] The store failed.", err);
    return json(503, { error: "The marks are not available just now." });
  }
}
