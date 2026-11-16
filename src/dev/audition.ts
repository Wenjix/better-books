/**
 * The audition page: a plain list of every take, each with a play button and
 * its file name, and a button to mark the keeper. Dev server only.
 */

interface Sound {
  id: string;
  prompt: string;
  seconds: number | null;
  secondsFrom: string | null;
  loop: boolean;
  shipped: { file: string; seconds: number; level: number; levelBy: string; peakDb: number; chosen: string } | null;
  keeper: string | null;
  chosenByEar: boolean;
  /** `current` is false for a take made for another description or length: it can be played, not kept. */
  takes: { name: string; current: boolean }[];
}

interface Listing {
  sounds: Sound[];
  narration: {
    voice: string;
    model: string;
    voices: string[];
    shipped: { voice: string; model: string; clips: { id: string; file: string; seconds: number; lufs: number; peakDb: number; wordsAMinute?: number }[] } | null;
    firstSentences: string[];
    /** `current` is true for the reading its voice would use with the settings as they are now. */
    readings: { name: string; voice: string; current: boolean }[];
  };
}

const root = document.getElementById("auditions")!;
const said = document.getElementById("said")!;
const player = new Audio();
let playingRow: HTMLElement | null = null;

function make<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  if (text !== undefined) made.textContent = text;
  if (className) made.className = className;
  return made;
}

player.addEventListener("ended", () => {
  if (player.loop) return;
  playingRow?.classList.remove("playing");
  playingRow = null;
});

/** One row: a play button, the file's name, and whatever goes at the end of the row. */
function row(url: string, name: string, loop: boolean, end?: HTMLElement, keeper = false): HTMLElement {
  const line = make("div", undefined, keeper ? "take keeper" : "take");
  const play = make("button", loop ? "Play loop" : "Play");
  play.addEventListener("click", () => {
    const stopping = playingRow === line;
    player.pause();
    playingRow?.classList.remove("playing");
    playingRow = null;
    if (stopping) return;
    player.src = url;
    // A loop is played round and round, so its join can be listened for.
    player.loop = loop;
    void player.play();
    playingRow = line;
    line.classList.add("playing");
  });
  line.append(play, make("code", name), end ?? make("span"));
  return line;
}

async function keep(body: object, button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  said.textContent = "Remaking the shipped file…";
  const response = await fetch("/__auditions/keep", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const answer = (await response.json()) as { said?: string; error?: string };
  said.textContent = answer.error ?? answer.said ?? "Done.";
  await draw();
}

async function draw(): Promise<void> {
  const listing = (await (await fetch("/__auditions/list")).json()) as Listing;
  const { narration } = listing;
  root.replaceChildren();

  // --- The voice ---------------------------------------------------------------
  root.append(make("h2", "Narration"));
  const now = narration.shipped;
  root.append(make("p", now ? `Shipped now: ${now.voice}, ${now.model}.` : "No narration has been made yet.", "quiet"));
  for (const clip of now?.clips ?? []) {
    root.append(row(`/content/${clip.file}?${Date.now()}`, `${clip.file}  (${clip.seconds} s, ${clip.lufs} LUFS, peak ${clip.peakDb} dB${clip.wordsAMinute ? `, ${clip.wordsAMinute} words a minute` : ""})`, false, make("span", "shipped", "quiet"), true));
  }
  root.append(make("p", "The whole passage, as it came back from the service, before levelling:", "quiet"));
  for (const { name, voice, current } of narration.readings) {
    // Only the reading a voice would use now can be switched to. An older one was made with other
    // settings: switching to that voice would make a new reading, which this page never does.
    let end: HTMLElement;
    if (!current) end = make("span", "made with other settings", "quiet");
    else if (voice === narration.voice) end = make("span", "the voice in use", "quiet");
    else {
      const use = make("button", `Use ${voice}`);
      use.addEventListener("click", () => void keep({ voice }, use));
      end = use;
    }
    root.append(row(`/__auditions/file/narration/${encodeURIComponent(name)}`, name, false, end, current && voice === narration.voice));
  }
  root.append(make("p", "The first sentence in each candidate voice:", "quiet"));
  for (const name of narration.firstSentences) root.append(row(`/__auditions/file/voices/${encodeURIComponent(name)}`, name, false));

  // --- The sounds --------------------------------------------------------------
  for (const sound of listing.sounds) {
    root.append(make("h2", sound.id));
    const length = sound.secondsFrom ? `as long as ${sound.secondsFrom}` : `${sound.seconds} s`;
    root.append(make("p", `${length}${sound.loop ? ", looping" : ""}. ${sound.prompt}`, "quiet"));
    if (sound.shipped) {
      const s = sound.shipped;
      root.append(row(`/content/${s.file}?${Date.now()}`, `${s.file}  (${s.seconds} s, ${s.level} dB by ${s.levelBy}, peak ${s.peakDb} dB)`, sound.loop, make("span", sound.chosenByEar ? "shipped: kept by ear" : "shipped: picked by measurement, not yet heard", "quiet"), true));
    } else {
      root.append(make("p", "Nothing shipped: the synthesised sound is used.", "quiet"));
    }
    for (const { name: take, current } of sound.takes) {
      const isKeeper = take === sound.keeper;
      let end: HTMLElement;
      if (!current) {
        end = make("span", "made for another description or length", "quiet");
      } else {
        const mark = make("button", isKeeper && sound.chosenByEar ? "Keeper" : "Keep this one");
        mark.disabled = isKeeper && sound.chosenByEar;
        mark.addEventListener("click", () => void keep({ id: sound.id, take }, mark));
        end = mark;
      }
      root.append(row(`/__auditions/file/sfx/${sound.id}/${encodeURIComponent(take)}`, take, sound.loop, end, isKeeper));
    }
  }
}

void draw().catch((err) => {
  root.replaceChildren(make("p", `The auditions could not be listed: ${(err as Error).message}`));
});
