/**
 * One overlay at a time.
 *
 * Inside a plate several things can hang in front of the painting: a note,
 * the list of marks to choose from, the ribbon, the rings, the label of a
 * mark being pointed at. While a note or the list is open the reader is
 * reading it, so everything else that could lie across it steps back.
 */
export interface Overlays {
  noteOpen: boolean;
  pickerOpen: boolean;
}

export interface Quiet {
  /** The ribbon is put away. */
  ribbon: boolean;
  /** Which rings are put away: every one, every one but the open note's own, or none. */
  rings: "all" | "others" | "none";
  /** Pointing at a mark shows no label. */
  markLabels: boolean;
}

export function quietFor({ noteOpen, pickerOpen }: Overlays): Quiet {
  return {
    ribbon: noteOpen || pickerOpen,
    rings: pickerOpen ? "all" : noteOpen ? "others" : "none",
    markLabels: noteOpen,
  };
}
