import { countLine } from "../marks/model.js";
import type { Bookplate } from "../marks/storage.js";

/**
 * What the foot margin of the chapter page says, worked out from where the
 * reader has been. One row for each plate they have opened; before any is
 * opened, one row for the plate ahead with its seal and count.
 */

/** One line of the foot margin. */
export interface MarginRow {
  /** A wax seal before the line: the plate has not been opened in this visit. */
  sealed: boolean;
  /** One short line, or null for none. */
  line: string | null;
  /** Other readers' bookplates, drawn after the line. */
  recent: Bookplate[];
}

/** What is known about one plate in this visit. */
export interface PlateVisit {
  id: string;
  /** A short name for its row: the painter's surname. */
  name: string;
  opened: boolean;
  /** What the service said before the plate was opened, if it answered. */
  count: { readers: number; fresh: number } | null;
  /** Bookplates of the readers who marked it most lately, as seen when it was last open. */
  recent: Bookplate[];
  /** Whether the marks were really heard of (from the service or the snapshot), not just absent. */
  marksKnown: boolean;
}

/** The foot of the page has room for this many rows. */
const MAX_ROWS = 2;

/** `visits` starts with the book's own plate; the others follow in the order they were first opened. */
export function marginRows(visits: PlateVisit[]): MarginRow[] {
  const shown = visits.filter((visit, index) => visit.opened || index === 0);
  const named = shown.length > 1;
  const rows = shown.map((visit): MarginRow => {
    if (!visit.opened) {
      const line = visit.count ? countLine(visit.count.readers, visit.count.fresh) : null;
      return { sealed: true, line: named && line ? `${visit.name} \u00b7 ${line}` : line, recent: [] };
    }
    if (visit.recent.length > 0) {
      return { sealed: false, line: named ? `${visit.name} \u00b7 lately marked by` : "Lately marked by", recent: visit.recent };
    }
    if (!visit.marksKnown) return { sealed: false, line: null, recent: [] };
    const line = named ? `${visit.name} \u00b7 no other reader's marks yet` : "No other reader has marked this plate yet";
    return { sealed: false, line, recent: [] };
  });
  return rows.slice(-MAX_ROWS);
}
