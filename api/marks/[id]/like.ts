import { respond } from "../../../server/vercel.js";

/** POST /api/marks/:id/like: once per device. Answers 404 unless FEATURE_LIKES=1. */
export const POST = respond;
