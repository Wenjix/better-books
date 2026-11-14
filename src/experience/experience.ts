import { World, createSystem } from "@iwsdk/core";
import type { Group } from "three";
import { Book } from "../book/book.js";
import { loadBookFonts } from "../book/fonts.js";
import { countWords, lineOfWord } from "../book/layout.js";
import { Narration, lineStartTime } from "../book/narration.js";
import { parseTiming } from "../book/timing.js";
import { TURN } from "../config.js";
import { contentUrl, loadBook, loadJson, loadPlate } from "../content/content.js";
import { Presence } from "../platform/presence.js";
import { StateMachine } from "./machine.js";

/**
 * The experience: one state machine and the things it drives.
 *
 *   book  The book lies open at the title page. Its corner glows.
 *   page  The page has turned. The chapter is read aloud, line by line.
 *
 * The later states (plate, inside, mark, other eyes, close) are not built yet.
 */
export type StateId = "book" | "page";

/** Mirror the current state on <html data-state>, so it can be read from outside the 3D view. */
function announce(state: StateId): void {
  document.documentElement.dataset.state = state;
}

/** A frame longer than this is a pause (a hidden tab, a headset coming off), not time passing. */
const LONGEST_FRAME = 0.1;

export class Experience {
  readonly machine: StateMachine<StateId>;

  private session: XRSession | null = null;
  private pausedForAbsence = false;

  private constructor(
    private readonly world: World,
    readonly book: Book,
    readonly narration: Narration,
    readonly presence: Presence,
    private readonly timing: ReturnType<typeof parseTiming>,
    plateId: string,
  ) {
    this.machine = new StateMachine<StateId>(
      {
        book: {
          targets: [book.turnTarget],
          enter: () => announce("book"),
        },
        page: {
          enter: () => {
            announce("page");
            book.releaseOpeningPages();
            narration.start();
            if (!presence.isPresent) this.absent();
            // Plate assets load now, never before: the opening must not wait for them.
            loadPlate(plateId).then(
              (plate) => book.showPlate(plate),
              (err) => console.error("[experience] The plate did not load.", err),
            );
          },
          update: () => {
            book.setLine(narration.isFinished ? null : lineOfWord(book.lines, narration.word));
          },
        },
      },
      "book",
    );

    presence.onChange((present) => (present ? this.returned() : this.absent()));
  }

  static async create(world: World, stage: Group): Promise<Experience> {
    const [content] = await Promise.all([loadBook(), loadBookFonts()]);
    const timing = parseTiming(
      await loadJson(content.page.timing),
      countWords(content.page.paragraphs),
    );

    const audio = new Audio(contentUrl(content.page.audio));
    audio.preload = "auto";
    const narration = new Narration(timing, audio);

    let experience: Experience | null = null;
    const book = new Book(content, () => experience?.turnPage());
    stage.add(book.root);

    experience = new Experience(world, book, narration, new Presence(document), timing, content.plate);
    return experience;
  }

  update(dt: number): void {
    this.followSession();
    const step = Math.min(dt, LONGEST_FRAME);
    this.narration.update(step);
    this.machine.update(step);
    this.book.update(step);
  }

  private turnPage(): void {
    this.machine.go("page", {
      duration: TURN.seconds,
      step: (progress) => this.book.setTurn(progress),
    });
  }

  /** The viewer has gone: stop the voice where it is. */
  private absent(): void {
    if (!this.narration.isPlaying) return;
    this.narration.pause();
    this.pausedForAbsence = true;
  }

  /** The viewer is back: pick the reading up at the start of the line it stopped in. */
  private returned(): void {
    if (!this.pausedForAbsence) return;
    this.pausedForAbsence = false;
    this.narration.resume(lineStartTime(this.timing, this.book.lines, this.narration.time));
  }

  /** Tell Presence about the headset session as it starts and ends. */
  private followSession(): void {
    const session = this.world.renderer.xr.getSession();
    if (session === this.session) return;
    this.session = session;
    this.presence.attachSession(session);
    // A pinch in the headset is a user gesture; use it to start audio the browser held back.
    session?.addEventListener("select", () => this.narration.retryAudio());
  }
}

/** Runs the experience from IWSDK's frame loop. */
export class ExperienceSystem extends createSystem({}, {}) {
  experience: Experience | null = null;

  update(dt: number): void {
    this.experience?.update(dt);
  }
}
