import { respond } from "../../../server/vercel.js";

/** GET /api/plates/:plate/count?since=<ISO>: how many marks and readers, and how many since then. */
export const GET = respond;
