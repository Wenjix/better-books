import { World, createSystem } from "@iwsdk/core";
import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from "three";
import { Book } from "../book/book.js";
import { loadBookFonts } from "../book/fonts.js";
import { countWords, lineOfWord } from "../book/layout.js";
import { Narration, lineStartTime } from "../book/narration.js";
import { parseTiming } from "../book/timing.js";
import { DESKTOP, SEAT, TURN } from "../config.js";
import { contentUrl, loadBook, loadJson, loadPlate } from "../content/content.js";
import { type Count, MarksClient } from "../marks/client.js";
import { MarksLayer } from "../marks/layer.js";
import { countLine, recentReaders } from "../marks/model.js";
import { LocalStore, browserStorage } from "../marks/storage.js";
import { Notes } from "../notes/notes.js";
import type { DesktopLookSystem } from "../platform/desktopLook.js";
import { PinchTarget, onAnyPinch } from "../platform/pinch.js";
import { Presence } from "../platform/presence.js";
import type { Stage } from "../platform/stage.js";
import { closePhases, ease } from "../relief/math.js";
import { Relief } from "../relief/relief.js";
import { Mixer } from "../sound/mixer.js";
import { TUNABLES, onTunablesChange } from "../tunables.js";
import { StateMachine } from "./machine.js";

/**
 * The experience: one state machine and the things it drives.
 *
 *   book    The book lies open at the title page. Its corner glows.
 *   page    The page has turned. The chapter is read aloud; the plate is on the facing page.
 *   plate   The plate has lifted off the page and hangs flat at its real size.
 *   inside  The plate has opened into a relief round the viewer. The book waits at lap height.
 *           A few rings glow on details of the painting; a pinch on one opens its note.
 *           A pinch anywhere else on the painting offers six marks to leave there.
 *
 * Between them run timed transitions: the page turn, the lift, the opening,
 * and the close (the relief folds flat, then the canvas returns to the page).
 *
 * A plate's marks are sealed until it is opened: before that the page shows
 * only how many readers left them. The second plate is not built yet.
 */
export type StateId = "book" | "page" | "plate" | "inside";

export interface ExperienceOptions {
  /** Use this plate instead of the one book.json names. */
  plateId?: string;
}

/** Mirror the current state on <html data-state>, so it can be read from outside the 3D view. */
function announce(state: StateId): void {
  document.documentElement.dataset.state = state;
}

/** A frame longer than this is a pause (a hidden tab, a headset coming off), not time passing. */
const LONGEST_FRAME = 0.1;

/** Points of the picture the distant guns sound from: along the horizon, inside the canvas. */
const GUN_POINTS: [u: number, v: number][] = [
  [0.22, 0.5],
  [0.55, 0.52],
  [0.82, 0.5],
];
const GUN_DISTANCE = 12;

/** How many other readers' bookplates the page margin shows after a plate is closed. */
const RECENT_READERS = 6;

/** Why the narration is being held. It carries on only when no reason is left. */
type Hold = "absent" | "note";

export class Experience {
  readonly machine: StateMachine<StateId>;
  /** The plate that is loaded, if any. */
  relief: Relief | null = null;

  /** The rings and note panel inside the plate. */
  readonly notes: Notes;
  /** The marks readers leave on the painting. */
  readonly marks: MarksLayer;

  private session: XRSession | null = null;
  private readonly holds = new Set<Hold>();
  private heldNarration = false;
  /** An absence ended while another hold kept the voice paused: resume at a line start. */
  private lineStartPending = false;
  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly gunPositions = GUN_POINTS.map(() => new Vector3());
  private holdTimer = 0;
  /** How open the relief was when the close began, so a half-open one folds from where it is. */
  private closeFrom = 1;
  private plateId: string;
  private loading: Promise<void> | null = null;
  /** What the service said about the loaded plate's marks, once it has. */
  private count: Count | null = null;
  /** Plates opened in this visit. Until a plate is opened, only its count is asked for. */
  private readonly opened = new Set<string>();
  /** An unseen sheet where the flat canvas hangs: pinch it to skip the wait. */
  private readonly canvasSheet: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly canvasTarget: PinchTarget;

  private constructor(
    private readonly world: World,
    private readonly stage: Stage,
    readonly book: Book,
    readonly narration: Narration,
    readonly presence: Presence,
    private readonly timing: ReturnType<typeof parseTiming>,
    private readonly look: DesktopLookSystem | undefined,
    readonly mixer: Mixer,
    readonly store: LocalStore,
    private readonly client: MarksClient,
    plateId: string,
  ) {
    this.plateId = plateId;

    this.marks = new MarksLayer(client, store, { onPlace: () => mixer.play("note") });
    stage.stage.add(this.marks.root);

    this.notes = new Notes({
      // A note stops the voice; the ambient bed carries on under it.
      onOpen: () => {
        this.marks.cancelPicker();
        mixer.play("note");
        this.hold("note");
      },
      onClose: (switching) => {
        // A note swapped for another keeps the hold; the voice stays stopped.
        if (!switching) this.release("note");
      },
    });
    stage.stage.add(this.notes.root);

    // Every pinch ticks, and any pinch is a gesture that may start the audio.
    onAnyPinch(() => {
      mixer.unlock();
      mixer.play("pinch");
    });

    this.canvasSheet = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    this.canvasSheet.name = "canvas-target";
    stage.stage.add(this.canvasSheet);
    this.canvasTarget = new PinchTarget(this.canvasSheet, { onPinch: () => this.openPlate(), enabled: false });

    this.machine = new StateMachine<StateId>(
      {
        book: {
          targets: [book.turnTarget],
          enter: () => announce("book"),
        },
        page: {
          targets: [book.plateTarget],
          enter: (from) => {
            announce("page");
            look?.easeTo(0, DESKTOP.startPitchDeg);
            this.showMargin();
            if (from !== "book") return;
            book.releaseOpeningPages();
            narration.start();
            if (!presence.isPresent) this.hold("absent");
            // Plate assets load now, never before: the opening must not wait for them.
            void this.setPlate(this.plateId);
          },
          update: () => {
            book.setLine(narration.isFinished ? null : lineOfWord(book.lines, narration.word));
          },
        },
        plate: {
          targets: [this.canvasTarget],
          enter: () => {
            announce("plate");
            this.holdTimer = 0;
          },
          update: (dt) => {
            // A narration cue will replace this timer.
            this.holdTimer += dt;
            if (this.holdTimer >= TUNABLES.holdSeconds) this.openPlate();
          },
        },
        inside: {
          targets: [book.closeTarget, this.notes, this.marks],
          enter: () => {
            announce("inside");
            // The seal is broken: from here the marks themselves may be asked for.
            this.opened.add(this.plateId);
            store.setLastSeen(this.plateId, new Date().toISOString());
            book.setCloseHint(true);
            // On a desktop the book at lap height is below the frame; tip the view to show its glow.
            look?.easeTo(0, DESKTOP.insidePitchDeg);
          },
          exit: () => book.setCloseHint(false),
        },
      },
      "book",
    );

    presence.onChange((present) => {
      mixer.setPresent(present);
      if (present) this.release("absent");
      else this.hold("absent");
    });

    // A tunable changed (the debug panel, or a hot reload): re-pose what is already lifted.
    onTunablesChange(() => {
      const state = this.machine.state;
      if (!this.machine.isTransitioning && (state === "plate" || state === "inside")) this.applyLift(1);
    });
  }

  /** Id of the plate that is loaded or loading. */
  get currentPlateId(): string {
    return this.plateId;
  }

  static async create(
    world: World,
    stage: Stage,
    look: DesktopLookSystem | undefined,
    options: ExperienceOptions = {},
  ): Promise<Experience> {
    const [content] = await Promise.all([loadBook(), loadBookFonts()]);
    const timing = parseTiming(
      await loadJson(content.page.timing),
      countWords(content.page.paragraphs),
    );

    const audio = new Audio(contentUrl(content.page.audio));
    audio.preload = "auto";
    const narration = new Narration(timing, audio);
    const mixer = new Mixer();
    mixer.attachNarration(audio);
    const store = new LocalStore(browserStorage());
    const client = new MarksClient(store);

    let experience: Experience | null = null;
    const book = new Book(content, {
      onTurn: () => experience?.turnPage(),
      onPlate: () => experience?.liftPlate(),
      onClose: () => experience?.closePlate(),
    });
    stage.stage.add(book.root);

    experience = new Experience(
      world,
      stage,
      book,
      narration,
      new Presence(document),
      timing,
      look,
      mixer,
      store,
      client,
      options.plateId ?? content.plate,
    );
    // A mark that could not be sent last time gets its one more try.
    void client.retryPending();
    return experience;
  }

  update(dt: number): void {
    this.followSession();
    // Nobody is watching: hold everything. A hidden session stops sending frames
    // by itself, but one under the system menu may keep going.
    if (!this.presence.isPresent) return;
    const step = Math.min(dt, LONGEST_FRAME);
    this.narration.update(step);
    this.machine.update(step);
    this.book.update(step);

    const relief = this.relief;
    if (relief) {
      relief.setPage(this.book.printMatrix());
      relief.update(step);
      // Keep the skip target where the flat canvas hangs, whatever the tunables say.
      this.canvasSheet.position.set(0, SEAT.eyeHeight, -TUNABLES.D0);
      this.canvasSheet.scale.set(relief.width, relief.height, 1);
      // The guns sound from fixed points of the picture, well beyond it.
      GUN_POINTS.forEach(([u, v], i) => {
        relief.anchor(u, v, this.gunPositions[i]).sub(this.eye).setLength(GUN_DISTANCE).add(this.eye);
      });
    }
    this.notes.update(step);
    this.marks.update(step);
    this.mixer.setEmitters(relief ? this.gunPositions : []);
    this.mixer.update(step, { open: relief?.open ?? 0, narrating: this.narration.isPlaying }, this.world.camera);
  }

  // --- The page turn --------------------------------------------------------

  turnPage(): void {
    const started = this.machine.go("page", {
      duration: TURN.seconds,
      step: (progress) => this.book.setTurn(progress),
    });
    if (started) this.mixer.play("pageTurn");
  }

  // --- The plate ------------------------------------------------------------

  /** Page to plate: the print leaves the page and grows to the flat canvas. The lamp dims; the book sinks. */
  liftPlate(): void {
    if (!this.relief) return;
    const started = this.machine.go("plate", {
      duration: TUNABLES.liftSeconds,
      step: (progress) => this.applyLift(progress),
    });
    if (started) {
      this.look?.easeTo(0, 0);
      this.mixer.play("lift");
    }
  }

  /** Plate to inside: the flat canvas opens into depth and wraps round the viewer. */
  openPlate(): void {
    const relief = this.relief;
    if (!relief) return;
    const started = this.machine.go("inside", {
      duration: TUNABLES.openSeconds,
      step: (progress) => relief.setOpen(ease(progress)),
    });
    if (started) this.mixer.play("open");
  }

  /** Inside to page: the relief folds flat, then the canvas goes back to its page. */
  closePlate(): void {
    const relief = this.relief;
    if (!relief) return;
    this.closeFrom = relief.open;
    this.machine.go("page", {
      duration: TUNABLES.closeSeconds + TUNABLES.returnSeconds,
      step: (progress) => {
        const phase = closePhases(progress, TUNABLES.closeSeconds, TUNABLES.returnSeconds);
        relief.setOpen(this.closeFrom * ease(phase.open));
        this.applyLift(phase.lift);
      },
    });
  }

  /**
   * Load a plate, unloading the one that was there. Its textures and geometry
   * are disposed. Resolves when the new plate is on the page.
   */
  setPlate(id: string): Promise<void> {
    this.plateId = id;
    const load = (this.loading ?? Promise.resolve())
      .then(() => {
        this.unloadPlate();
        return loadPlate(id);
      })
      .then((plate) => {
        this.relief = new Relief(plate);
        this.stage.backdrop.add(this.relief.mesh);
        this.book.setPlate(plate.meta);
        this.notes.setPlate(this.relief, plate.notes);
        this.marks.setPlate(this.relief, id);
        this.showMargin();
        void this.askCount(id);
        // The reader may have moved on while the plate loaded: pose it for the
        // state it lands in, not always flat on the page. A running lift or
        // close drives the lift itself; an open transition animates the relief
        // it captured — the one this replaces — so this one arrives open.
        const state = this.machine.destination;
        if (state === "inside") {
          this.applyLift(1);
          this.relief.setOpen(1);
        } else if (state === "plate" && !this.machine.isTransitioning) {
          this.applyLift(1);
        }
      })
      .catch((err) => console.error(`[experience] Plate "${id}" did not load.`, err));
    this.loading = load;
    return load;
  }

  /** Jump straight to a state, with no animation. For the ?state= debug parameter. */
  async jumpTo(state: StateId, open = 1): Promise<void> {
    if (state === "book" || this.machine.state !== "book") return;
    this.book.setTurn(1);
    this.machine.go("page");
    if (state === "page") return;
    await this.loading;
    const relief = this.relief;
    if (!relief) return;
    this.applyLift(1);
    this.machine.go("plate");
    this.look?.easeTo(0, 0);
    if (state === "plate") return;
    relief.setOpen(open);
    this.machine.go("inside");
  }

  // --- The page margin ---------------------------------------------------------

  /** Ask how many marks the plate holds. This is the only request made before the plate is opened. */
  private async askCount(plate: string): Promise<void> {
    const count = await this.client.count(plate);
    if (plate !== this.plateId) return;
    this.count = count;
    this.showMargin();
  }

  /**
   * Print the foot of the page. Before the plate is opened: a seal and how
   * many readers left marks. After it is closed: the reader's stamp, and the
   * bookplates of the readers who marked it most lately.
   */
  private showMargin(): void {
    const bookplate = this.store.bookplate;
    if (!this.opened.has(this.plateId)) {
      const count = this.count;
      const line = count && count.source !== "none" ? countLine(count.readers, count.fresh) : null;
      this.book.setMargin({ sealed: true, line, recent: [], bookplate, stamped: false });
      return;
    }
    const recent = recentReaders([...this.marks.marks], this.marks.ownIds, RECENT_READERS);
    const known = this.marks.source !== "none";
    const line = recent.length > 0 ? "Lately marked by" : known ? "No other reader has marked this plate yet" : null;
    this.book.setMargin({ sealed: false, line, recent, bookplate, stamped: true });
  }

  private unloadPlate(): void {
    this.count = null;
    this.marks.setPlate(null, null);
    this.notes.setPlate(null, []);
    this.relief?.dispose();
    this.relief = null;
    this.book.clearPlate();
  }

  /**
   * Everything that follows the plate off the page, for un-eased progress 0..1:
   * the sheet itself, the lamp dimming, and the book sinking. The book moves in
   * the first part of the lift, so its lamp is out of the plate's way early.
   */
  private applyLift(progress: number): void {
    const amount = ease(progress);
    this.relief?.setLift(amount);
    this.book.setLowered(ease(Math.min(1, progress * 1.8)));
    this.book.setLamp(1 - (1 - TUNABLES.lampDim) * amount);
  }

  // --- Holding the narration -------------------------------------------------

  /** Stop the voice where it is, for a reason. It stays stopped until every reason is gone. */
  private hold(reason: Hold): void {
    if (this.holds.size === 0 && this.narration.isPlaying) {
      this.narration.pause();
      this.heldNarration = true;
    }
    this.holds.add(reason);
  }

  /** A reason to hold has gone. If it was the last, the voice carries on. */
  private release(reason: Hold): void {
    const wasAbsent = this.holds.has("absent");
    if (!this.holds.delete(reason)) return;
    // The viewer came back while something else still holds the voice: when it
    // finally plays, it still picks up at the start of the line it stopped in.
    if (wasAbsent && !this.holds.has("absent") && this.heldNarration) this.lineStartPending = true;
    if (this.holds.size > 0 || !this.heldNarration) return;
    this.heldNarration = false;
    if (reason === "absent" || this.lineStartPending) {
      this.lineStartPending = false;
      // Back after an absence: pick the reading up at the start of the line it stopped in.
      this.narration.resume(lineStartTime(this.timing, this.book.lines, this.narration.time));
    } else {
      // A note closed: carry on from the same word, brought in gently.
      this.narration.resume();
      this.mixer.fadeNarrationIn();
    }
  }

  /** Tell Presence about the headset session as it starts and ends. */
  private followSession(): void {
    const session = this.world.renderer.xr.getSession();
    if (session === this.session) return;
    this.session = session;
    this.presence.attachSession(session);
    // A pinch in the headset is a user gesture; use it to start audio the browser held back.
    session?.addEventListener("select", () => {
      this.mixer.unlock();
      this.narration.retryAudio();
    });
  }
}

/** Runs the experience from IWSDK's frame loop. */
export class ExperienceSystem extends createSystem({}, {}) {
  experience: Experience | null = null;

  update(dt: number): void {
    this.experience?.update(dt);
  }
}
