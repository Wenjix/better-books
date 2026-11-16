/**
 * What the credits page says about the audio, from the record the audio
 * scripts keep (content/audio/audio.json). A reader is told plainly that the
 * voice is synthetic and which voice it is, and that the sounds were generated.
 */
export function audioCredits(manifest: unknown): string[] {
  if (!manifest || typeof manifest !== "object") return [];
  const { service, narration, sounds } = manifest as { service?: unknown; narration?: { voice?: unknown; clips?: unknown } | null; sounds?: unknown };
  const by = typeof service === "string" && service ? service : "a speech and sound generator";
  const lines: string[] = [];
  if (narration && typeof narration.voice === "string" && Array.isArray(narration.clips) && narration.clips.length > 0) {
    lines.push(`The page is read aloud by a synthetic voice, not a person: the stock voice "${narration.voice}", generated with ${by}.`);
  }
  if (Array.isArray(sounds) && sounds.length > 0) {
    lines.push(`The wind, the distant guns and the sounds of the page, the plate and the marks were generated with ${by} from written descriptions. None is a recording of a place or an event.`);
  }
  return lines;
}
