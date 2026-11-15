import italicUrl from "@fontsource/eb-garamond/files/eb-garamond-latin-500-italic.woff2?url";
import normalUrl from "@fontsource/eb-garamond/files/eb-garamond-latin-500-normal.woff2?url";

import { DEADLINES, withTimeout } from "../content/timeout.js";
import { problems } from "../platform/problems.js";

/**
 * The book face: EB Garamond Medium (SIL Open Font Licence), bundled with the
 * build. To change the face, swap the two files above and the name below.
 */
const FAMILY = "EB Garamond";
const WEIGHT = "500";
const FALLBACK = 'Georgia, "Times New Roman", serif';

/** A canvas `font` string for the book face at `px` pixels per em. */
export function fontSpec(px: number, style: "normal" | "italic" = "normal"): string {
  return `${style} ${WEIGHT} ${px}px "${FAMILY}", ${FALLBACK}`;
}

/** Load the faces before any page is drawn. A face that fails falls back to a system serif. */
export async function loadBookFonts(): Promise<void> {
  const faces = [
    new FontFace(FAMILY, `url(${normalUrl}) format("woff2")`, { weight: WEIGHT, style: "normal" }),
    new FontFace(FAMILY, `url(${italicUrl}) format("woff2")`, { weight: WEIGHT, style: "italic" }),
  ];
  const results = await Promise.allSettled(faces.map((face) => withTimeout(face.load(), DEADLINES.fonts, "the book face")));
  for (const result of results) {
    if (result.status === "fulfilled") document.fonts.add(result.value);
    else problems.note("A font did not load; the pages are set in a system serif.", result.reason);
  }
}
