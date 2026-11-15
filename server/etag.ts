/**
 * The ETag to send back with a conditional write.
 *
 * Reading a document of more than about a kilobyte, the store compresses the
 * response and marks its ETag as weak: W/"abc". The store itself knows the
 * document as "abc", and a write that asks for W/"abc" is refused every time.
 * Found on the first deployed test: a plate stopped taking marks after its
 * fourth, when its document passed that size.
 */
export function strongEtag(etag: string | null | undefined): string | null {
  if (!etag) return null;
  return etag.startsWith("W/") ? etag.slice(2) : etag;
}
