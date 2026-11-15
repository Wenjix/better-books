import { BlobPreconditionFailedError, get, put } from "@vercel/blob";
import type { MarksStore, PlateDoc } from "../src/marks/service.js";
import { strongEtag } from "./etag.js";

/**
 * Marks kept in Vercel Blob: one private JSON document per circle and plate.
 *
 * A write goes through only if the document still has the ETag it was read
 * with, so two readers marking at the same moment cannot lose one another's
 * mark: the second write is refused and the service reads and tries again.
 *
 * Reads skip the cache, because a write must start from the latest document.
 */
const ACCESS = { access: "private" as const };

async function fetchDoc(key: string): Promise<{ doc: PlateDoc | null; etag: string | null }> {
  const found = await get(key, { ...ACCESS, useCache: false });
  if (!found || found.statusCode !== 200) return { doc: null, etag: null };
  const text = await new Response(found.stream).text();
  return { doc: JSON.parse(text) as PlateDoc, etag: strongEtag(found.blob.etag) };
}

export function blobStore(): MarksStore {
  return {
    read: fetchDoc,
    async write(key, doc, etag) {
      const body = JSON.stringify(doc);
      const options = { ...ACCESS, addRandomSuffix: false, contentType: "application/json" };
      try {
        // With an ETag: replace only that version. Without: create, and fail if it is already there.
        await put(key, body, etag ? { ...options, ifMatch: etag } : { ...options, allowOverwrite: false });
        return true;
      } catch (err) {
        if (err instanceof BlobPreconditionFailedError) return false;
        // A refused create means someone else made the document first, if it is there now.
        if (!etag && (await fetchDoc(key)).etag) return false;
        throw err;
      }
    },
  };
}
