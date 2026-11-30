import { World, createSystem } from "@iwsdk/core";
import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from "three";
import { Book } from "../book/book.js";
import { loadBookFonts } from "../book/fonts.js";
import { countWords, lineOfWord } from "../book/layout.js";
import { Narration, lineStartTime } from "../book/narration.js";
import { evenTiming, parseTiming } from "../book/timing.js";
import { type PlateVisit, demoMarginRows, marginRows } from "../book/margin.js";
import { DESKTOP, SEAT, TURN } from "../config.js";
import { type Plate, contentUrl, loadBook, loadJson, loadPlate } from "../content/content.js";
import { PlateCache } from "../content/plateCache.js";
import { Ribbon } from "../links/ribbon.js";
import { MarksClient } from "../marks/client.js";
import { MarksLayer } from "../marks/layer.js";
import { recentReaders } from "../marks/model.js";
import { LocalStore, browserStorage } from "../marks/storage.js";
import { Notes } from "../notes/notes.js";
import type { DesktopLookSystem } from "../platform/desktopLook.js";
import { faultOn } from "../dev/faults.js";
import { shouldReanchor } from "../platform/drift.js";
import { PinchTarget, onAnyPinch } from "../platform/pinch.js";
import { Presence } from "../platform/presence.js";
import { problems } from "../platform/problems.js";
import { slowPulse } from "../platform/pulse.js";
import type { Stage } from "../platform/stage.js";
import { Ground } from "../relief/ground.js";
import { ease, foldThenFade } from "../relief/math.js";
import { Relief } from "../relief/relief.js";
import { RoomLibrary } from "../rooms/library.js";
import { ReadingRoom } from "../rooms/readingRoom.js";
import { leavingSound, narrationFadeSeconds } from "../sound/gains.js";
import { Mixer } from "../sound/mixer.js";
import { PlateVoice } from "../sound/voice.js";
import { TUNABLES, onTunablesChange } from "../tunables.js";
import { WalkinClip } from "../walkin/clip.js";
import { WALKIN_IN_SECONDS, WALKIN_OUT_SECONDS, canvasGrowth, clipEnded, steppingBack, steppingIn } from "../walkin/motion.js";
import { Plaque } from "../walkin/plaque.js";
import { DemoSocialStore } from "../social/store.js";
import { ReaderControls } from "../ui/readerControls.js";
import { cycles } from "../platform/handInput.js";
import { StateMachine } from "./machine.js";
import { quietFor } from "./overlays.js";
import { type Progress, type ProgressStore, savedState } from "./progress.js";
import type { VisitFacts } from "./visitLine.js";

/**
 * The experience: one state machine and the things it drives.
 *
 *   book    The book lies open at the title page. Its corner glows.
 *   page    The page has turned. The chapter is read aloud; the plate is on the facing page.
 *   plate   The plate has lifted off the page and hangs flat at its real size.
 *   inside  The plate has opened into a relief round the viewer. The book waits at lap height.
 *           A few rings glow on details of the painting; a pinch on one opens its note.
 *           Leave a mark arms a spot, phrase and share sequence.
 *           Only one of these overlays is up at a time: see overlays.ts.
 *
 *   walkin  A plate that has a clip offers, on a plaque, to step past the frame. The relief
 *           smooths away, a world model's clip carries the painting on from the picture, a
 *           caption says so, and the canvas grows a little. When the clip ends the plate is
 *           as it was. Off unless the walk-in is on offer: see features.ts.
 *
 *   between The dark moment after a plate has folded and gone dark. One plate is taken
 *           off the GPU and the next put on, where the hitch cannot be seen.
 *
 * Between them run timed transitions: the page turn, the lift, the opening,
 * and the leaving (the relief folds flat and goes dark).
 *
 * Leaving leads one of two ways. A pinch on the ribbon leads to another plate:
 * it comes up from dark, flat and at its own true size, holds, and opens. A
 * pinch on the book leads back to the page, with the book's own plate printed
 * on it again whichever plate was open.
 *
 * Only one plate is ever on the GPU. A plate's marks are sealed until it is
 * opened: before that the page shows only how many readers left them.
 */
export type StateId = "book" | "page" | "plate" | "inside" | "walkin" | "between";

/** Where the reader is going once the open plate has folded and gone dark. */
interface Journey {
  /** The plate to have loaded on arrival. Meaningless when `then` is "bare". */
  to: string;
  /** Hang it flat and open it, put it back on the page of the book, or return to the page with no plate at all. */
  then: "plate" | "page" | "bare";
}

export interface ExperienceOptions {
  screenVerb?: "Click" | "Tap";
  /** Use this plate instead of the one book.json names. */
  plateId?: string;
  /** Where to keep how far the reader has got, so a visit can be continued. */
  progress?: ProgressStore;
  /** The seat: how far the head has drifted from it, and a way to put the world back under the reader. */
  seat?: { readonly drift: number; requestRecentre(): void; centreWithFade(): void };
  /** Keep a walk-in's clip going round until the page is reloaded, to judge it. */
  loop?: boolean;
  demo?: DemoSocialStore;
  onFinish?: () => void;
}

/** How often the reader's place is saved while the narration runs, seconds. */
const SAVE_EVERY = 1;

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

/** How strongly a sheet that can be pinched glows at its rim, at the top of its swell. */
const PULSE_STRENGTH = 0.55;

/**
 * Why the narration is being held. It carries on only when no reason is left. The film holds the
 * voices alone: the clip and the walk-in that plays it carry on under it.
 */
type Hold = "absent" | "recovery" | "landing" | "ui" | "film";

export class Experience {
  readonly machine: StateMachine<StateId>;
  readonly controls: ReaderControls;
  readonly room: ReadingRoom;
  roomJustEarned = false;
  private turningOpeningLeaf = false;
  private queued: "book" | "painting" | null = null;
  private retried = false;
  private visitGeneration = 0;
  private restorePlace: Progress | null = null;
  private restoring = false;
  private checkpoint: Progress | null = null;

  get inXR(): boolean { return !!this.world.renderer.xr.getSession(); }
  /** The story is held since the reader came back, until a hand is seen open: see the "recovery" hold. */
  get awaitingHand(): boolean { return this.holds.has("recovery"); }
  get demo(): DemoSocialStore | undefined { return this.options.demo; }
  get activePlate(): Plate | null { return this.plate; }
  get inClip(): boolean { return this.machine.state === "walkin" || this.machine.destination === "walkin"; }
  get clipAvailable(): boolean { return this.clip !== null; }
  get clipLoading(): boolean { return this.clipRequest !== null; }
  get nextPlate(): string | null {
    const link = this.plate?.link;
    return link && this.cache.ready(link.to) ? link.to : null;
  }
  setUIHold(held: boolean): void {
    if (held) this.hold("ui"); else this.release("ui");
  }
  frameMenu(open: boolean): void {
    if (!this.inXR && ["book","page"].includes(this.machine.state)) this.look?.easeTo(0,open ? 0 : DESKTOP.startPitchDeg);
  }
  centre(): void {
    this.options.seat?.centreWithFade();
    this.look?.easeTo(0, this.machine.state === "page" ? DESKTOP.startPitchDeg : 0);
  }
  private endVisit(): void {
    this.queued = null;
    this.saveProgress();
    const interrupted = this.machine.isTransitioning || this.machine.state === "between" || this.inClip || this.restoring;
    const saved = this.progress();
    this.setAtFirstPage(true);
    if (interrupted) this.reopenBook(saved);
  }
  finish(): void {
    this.endVisit();
    if (this.inXR) this.world.exitXR();
    else this.options.onFinish?.();
  }
  startAgain(): void {
    this.reopenBook(null);
    this.options.progress?.clear();
  }
  private reopenBook(saved: Progress | null): void {
    this.visitGeneration++;
    this.turningOpeningLeaf = this.roomJustEarned = false;
    this.room.setLift(0);
    this.queued = null;
    this.journey = null;
    this.machine.reset("book");
    this.detachPlate();
    this.cache.keep([]);
    this.loading = null;
    this.voice?.stop();
    this.voice = null;
    this.visits.clear();
    this.spoken.clear();
    this.plateId = this.bookPlateId;
    this.narration.reset();
    this.heldNarration = this.lineStartPending = false;
    this.book.reopenTitle();
    this.controls.resetPainting();
    this.controls.state.menu = null;
    this.checkpoint = this.restorePlace = saved;
    this.restoring = false;
    this.frameMenu(false);
  }
  continueVisit(): void {
    if (this.restorePlace && !this.restoring) void this.resume(this.restorePlace);
  }
  navigate(to: "book" | "painting"): void {
    this.queued = to;
    this.fulfilNavigation();
  }
  private fulfilNavigation(): void {
    if (!this.watched || !this.queued || this.machine.isTransitioning || this.machine.state === "between") return;
    this.controls.state.menu = null;
    if (this.machine.state === "walkin") {
      if (this.queued === "painting") this.queued = null;
      this.stepBack();
      return;
    }
    const to = this.queued;
    this.queued = null;
    // A return during the film's closing dissolve can settle here too.
    if (to === "painting") return;
    this.controls.state.clearTask();
    if (this.machine.state === "plate" || this.machine.state === "inside") this.closePlate();
  }

  /** The plate that is loaded, if any. */
  relief: Relief | null = null;
  /** The dim ground below the open plate, if its picture's colours could be read. */
  ground: Ground | null = null;

  /** The rings and note panel inside the plate. */
  readonly notes: Notes;
  /** The marks readers leave on the painting. */
  readonly marks: MarksLayer;
  /** The strip that leads from the open plate to another. */
  readonly ribbon: Ribbon;
  /** The label that offers a plate's walk-in, and the caption shown while its clip plays. */
  readonly plaque: Plaque;

  private session: XRSession | null = null;
  private readonly holds = new Set<Hold>();
  /** Whether anything but the film holds the story: the film, and the scene under it, wait only for these. */
  private get sceneHeld(): boolean {
    return this.holds.size > (this.holds.has("film") ? 1 : 0);
  }
  private heldNarration = false;
  /** An absence ended while another hold kept the voice paused: resume at a line start. */
  private lineStartPending = false;
  private readonly eye = new Vector3(0, SEAT.eyeHeight, 0);
  private readonly gunPositions = GUN_POINTS.map(() => new Vector3());
  private holdTimer = 0;
  /** How long the flat canvas hangs before it opens: longer off the page than after a ribbon. */
  private holdFor = 0;
  /** The plate printed in the book: the one the page shows and a close returns to. */
  private bookPlateId: string;
  /** The plate that is loaded or loading. Only this one is on the GPU. */
  private plateId: string;
  private plate: Plate | null = null;
  private loading: Promise<void> | null = null;
  /** Plates fetched and decoded ahead of need, so the dark moment never waits on the network. */
  private readonly cache = new PlateCache<Plate>(loadPlate, (plate) => plate.texture.dispose());
  /** What is known of each plate in this visit, the book's own first. Until a plate is opened only its count is asked for. */
  private readonly visits = new Map<string, PlateVisit>();
  private journey: Journey | null = null;
  /** The clip spoken inside the open plate, if it has one and has not spoken yet. */
  private voice: PlateVoice | null = null;
  private readonly clips = new Map<string, HTMLAudioElement>();
  private readonly spoken = new Set<string>();
  private sinceSaved = 0;
  /** The reader is at the first page, not in the book: nothing moves and nothing sounds. */
  private atFirstPage = false;
  /** The slow swell on a sheet that can be pinched: its clock, and how far it has faded in. */
  private pulseTime = 0;
  private pulseLevel = 0;
  /** An unseen sheet where the flat canvas hangs: pinch it to skip the wait. */
  private readonly canvasSheet: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly canvasTarget: PinchTarget;
  /** The open plate's walk-in clip, once it has been fetched. */
  private clip: WalkinClip | null = null;
  private clipRequest: Promise<WalkinClip> | null = null;
  /** Settles when the open plate's clip has been fetched, or could not be. */
  private clipReady: Promise<void> = Promise.resolve();
  /** How long the clip has been asked to play, by this build's own clock: it ends the walk-in if the clip stalls. */
  private walkWaited = 0;
  /** Whether the ribbon was up when the reader stepped in: it is then up again when they step back. */
  private ribbonWasUp = false;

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
    private readonly client: MarksClient | null,
    readonly passage: string,
    plateId: string,
    passageRoom: string | undefined,
    private readonly options: ExperienceOptions = {},
  ) {
    this.plateId = plateId;
    this.bookPlateId = plateId;
    this.room = new ReadingRoom(new RoomLibrary(browserStorage()), passageRoom);
    stage.backdrop.add(this.room.mesh);

    this.ribbon = new Ribbon((link) => this.followLink(link.to));
    stage.stage.add(this.ribbon.root);

    this.plaque = new Plaque(() => this.stepIn());
    stage.stage.add(this.plaque.root);

    this.marks = new MarksLayer(client, store, {
      onBarePaint: () => this.controls.toggleOverlays(),
      onPlace: () => {
        mixer.play("mark");
        // A reader who has left a mark is ready to be shown the way on.
        this.ribbon.noteMark();
      },
    });
    stage.stage.add(this.marks.root);

    this.notes = new Notes({
      // A note stops the voice; the ambient bed carries on under it.
      onOpen: (note) => {
        mixer.play("note");
        this.controls.showNote(note);
      },
      onClose: (switching) => {
        // A note swapped for another keeps the hold; the voice stays stopped.
        if (!switching && this.controls.state.task === "note") this.controls.state.task = "learn";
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
          targets: [book.plateTarget, book.retryTarget],
          enter: (from) => {
            announce("page");
            look?.easeTo(0, DESKTOP.startPitchDeg);
            this.showMargin();
            if (from !== "book") return;
            if (this.turningOpeningLeaf || this.restoring) {
              const earned = this.room.library.earn(this.room.passageRoom);
              this.roomJustEarned = earned && this.turningOpeningLeaf;
              if (this.roomJustEarned) mixer.play("note");
            }
            this.turningOpeningLeaf = false;
            book.releaseOpeningPages();
            narration.start();
            if (!presence.isPresent) this.hold("absent");
            // A hold taken before the voice began (the reader is still at the first page) holds it now.
            this.pauseIfHeld();
            // Plate assets load now, never before: the opening must not wait for them.
            void this.setPlate(this.bookPlateId);
          },
          update: () => {
            book.setLine(narration.isFinished ? null : lineOfWord(book.lines, narration.word));
          },
        },
        plate: {
          targets: [this.canvasTarget],
          enter: (from) => {
            announce("plate");
            this.holdTimer = 0;
            this.holdFor = from === "between" ? TUNABLES.linkHoldSeconds : TUNABLES.holdSeconds;
            // Up from the dark the view still points into the plate just left:
            // aim it at the new canvas, the way lifting from the page does.
            if (from === "between") look?.easeTo(0, 0);
          },
          update: (dt) => {
            // A narration cue will replace this timer.
            this.holdTimer += dt;
            if (this.holdTimer >= this.holdFor) this.openPlate();
          },
        },
        inside: {
          targets: [book.closeTarget, this.notes, this.marks, this.ribbon, this.plaque],
          enter: (from) => {
            announce("inside");
            book.setCloseHint(true);
            // On a desktop the book at lap height is below the frame; tip the view to show its glow.
            look?.easeTo(0, DESKTOP.insidePitchDeg);
            if (from === "walkin") {
              // Back from the walk-in the reader has been in this plate all along: nothing arrives afresh.
              if (this.ribbonWasUp) this.ribbon.skipWait();
              return;
            }
            this.controls.resetPainting();
            this.arriveInside();
          },
          exit: (to) => {
            book.setCloseHint(false);
            // Stepping into the walk-in does not leave the plate.
            if (to !== "walkin") this.leaveInside();
          },
        },
        walkin: {
          // Return to painting stays available throughout playback.
          enter: () => {
            announce("walkin");
            this.walkWaited = 0;
            this.clip?.start(this.options.loop ?? false);
          },
          update: (dt) => this.followClip(dt),
        },
        between: {
          enter: () => {
            announce("between");
            // The one moment the world may be put back under a reader who has drifted: nothing can be seen.
            this.reanchorIfDrifted(false);
          },
          update: () => this.arrive(),
        },
      },
      "book",
    );

    this.controls = new ReaderControls(this, !!options.demo, options.screenVerb);
    stage.stage.add(this.controls.root);
    presence.onChange((present) => {
      cycles.reset();
      this.controls.refresh();
      mixer.setPresent(this.watched);
      this.holdClip();
      if (present) {
        if (this.inXR && this.watched) this.hold("recovery");
        this.reanchorIfDrifted(true);
        this.release("absent");
      } else {
        this.hold("absent");
        // The headset may not come back on: keep the reader's place now.
        this.saveProgress();
      }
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

  /** Id of the plate printed in the book. */
  get bookPlate(): string {
    return this.bookPlateId;
  }

  static async create(
    world: World,
    stage: Stage,
    look: DesktopLookSystem | undefined,
    options: ExperienceOptions = {},
  ): Promise<Experience> {
    const [content] = await Promise.all([loadBook(), loadBookFonts()]);
    const words = countWords(content.page.paragraphs);
    // Without its timing file the page is paced evenly: the lit line still moves.
    const timing = await loadJson(content.page.timing)
      .then((raw) => parseTiming(raw, words))
      .catch((err) => {
        problems.note("The narration timing did not load; the page is paced evenly.", err);
        return evenTiming(words);
      });

    // Sound is never waited on. With no audio at all the narration keeps its
    // own time, so the lit line reads down the page in silence.
    const silent = faultOn("audio");
    if (silent) problems.note("Audio is off (?fail=audio); the page reads on in silence.");
    const audio = silent ? null : new Audio(contentUrl(content.page.audio));
    if (audio) audio.preload = "auto";
    const narration = new Narration(timing, audio);
    const mixer = new Mixer({ silent });
    if (audio) mixer.attachNarration(audio);
    const store = new LocalStore(options.demo ? null : browserStorage());
    // With ?fail=marks the service is unreachable: the snapshot and the reader's own marks stand in.
    const client = options.demo ? null : faultOn("marks")
      ? new MarksClient(store, (input, init) =>
          String(input).includes("/api/") ? Promise.reject(new Error("made to fail (?fail=marks)")) : fetch(input, init),
        )
      : new MarksClient(store);
    if (!options.demo && faultOn("marks")) problems.note("The marks service is off (?fail=marks); the snapshot and this device's marks are shown.");

    let experience: Experience | null = null;
    const book = new Book(content, {
      onTurn: () => experience?.turnPage(),
      onPlate: () => experience?.liftPlate(),
      onRetry: () => experience?.retryPlate(),
      // Pinching the book shut leaves the painting like Back to book: a parked reply asks first.
      onClose: () => experience?.controls.state.leavePainting(() => experience?.closePlate()),
    }, options.screenVerb);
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
      content.page.paragraphs.join("\n"),
      options.plateId ?? content.plate,
      content.roomPassage?.room,
      options,
    );

    return experience;
  }

  update(dt: number): void {
    this.followSession();
    // Nobody is watching: hold everything. A hidden session stops sending frames
    // by itself, but one under the system menu may keep going. The same goes for
    // a reader who is at the first page, with the book behind it.
    const watched = this.watched;
    // A clip that is playing waits with everything else. The events that end and
    // begin the watching have told it already; this only keeps the two in step.
    if (cycles.ready || !this.inXR) this.release("recovery");
    this.controls.update(dt);
    // The voices wait while the film plays. Let them go only once the controls have taken any hold of their own.
    if (!this.inClip) this.release("film");
    this.holdClip();
    if (!watched) return;
    const step = Math.min(dt, LONGEST_FRAME);
    this.narration.update(step);
    if (this.machine.isTransitioning || this.machine.state === "between" || !this.sceneHeld) this.machine.update(step);
    this.fulfilNavigation();
    this.controls.update(0);
    this.book.update(step);
    this.room.update(step);
    this.clip?.update();

    const relief = this.relief;
    if (relief) {
      relief.setPage(this.book.printMatrix());
      relief.update(step);
      this.ground?.update();
      // What can be pinched says so: the plate on its page and the flat canvas
      // before it opens both swell slowly at the rim, and stop once they move.
      const state = this.machine.state;
      const pinchable = !this.machine.isTransitioning && ((state === "page" && !this.book.plateMissing) || state === "plate");
      this.pulseTime += step;
      this.pulseLevel += ((pinchable ? 1 : 0) - this.pulseLevel) * (1 - Math.exp(-step * 5));
      relief.setPulse(this.pulseLevel * (this.book.plateHovered ? 0.95 : PULSE_STRENGTH * (0.2 + 0.8 * slowPulse(this.pulseTime))));
      // Keep the skip target where this plate's flat canvas hangs, whatever the tunables say.
      this.canvasSheet.position.set(0, SEAT.eyeHeight, -relief.shape.D0);
      this.canvasSheet.scale.set(relief.width, relief.height, 1);
      // The guns sound from fixed points of the picture, well beyond it.
      GUN_POINTS.forEach(([u, v], i) => {
        relief.anchor(u, v, this.gunPositions[i]).sub(this.eye).setLength(GUN_DISTANCE).add(this.eye);
      });
    }
    // One overlay at a time: while a note or the list of marks is open, the rest steps back.
    const quiet = quietFor({ noteOpen: this.notes.openNote !== null, pickerOpen: this.controls.state.drafting });
    this.notes.setQuiet(quiet.rings);
    this.marks.setQuiet(quiet.markLabels);
    this.ribbon.setQuiet(quiet.ribbon);
    // The ribbon rests just above the book, wherever the book waits, and at its distance.
    const standTop = this.book.standTopFrom(this.eye);
    this.ribbon.setFloor(standTop.dropDeg, standTop.distanceM);
    // The plaque rests one row above the ribbon, or in the ribbon's place if this plate has none there.
    const ribbon = this.ribbon.rest;
    const ribbonBelow = this.plate?.link != null && ribbon.atBook;
    this.plaque.setQuiet(quiet.ribbon);
    this.plaque.setFloor(ribbonBelow ? ribbon.dropDeg - ribbon.heightDeg / 2 : standTop.dropDeg, standTop.distanceM);
    this.notes.update(step);
    this.marks.update(step);
    this.ribbon.update(this.sceneHeld ? 0 : step);
    this.plaque.update(step);
    // A plate's own clip never speaks over the page's narration.
    this.voice?.update(this.narration.isPlaying);
    // It has had its say once it is actually heard, not just asked for.
    if (this.voice?.isPlaying) this.spoken.add(this.plateId);
    const narrating = this.narration.isPlaying || (this.voice?.isPlaying ?? false);

    this.sinceSaved += step;
    if (this.sinceSaved >= SAVE_EVERY) this.saveProgress();
    this.mixer.setEmitters(relief ? this.gunPositions : []);
    this.mixer.update(step, { held:this.holds.has("ui"), open: relief?.open ?? 0, narrating }, this.world.camera);
  }

  // --- The page turn --------------------------------------------------------

  turnPage(): void {
    if (this.machine.state !== "book" || this.machine.isTransitioning) return;
    this.turningOpeningLeaf = true;
    const started = this.machine.go("page", {
      duration: TURN.seconds,
      step: (progress) => this.book.setTurn(progress),
    });
    if (started) this.mixer.play("pageTurn");
  }

  // --- The plate ------------------------------------------------------------

  /** Page to plate: the print leaves the page and grows to the flat canvas. The lamp dims; the book sinks. */
  liftPlate(): void {
    this.saveProgress();
    if (!this.relief) return;
    const started = this.machine.go("plate", {
      duration: TUNABLES.liftSeconds,
      step: (progress) => this.applyLift(progress),
    });
    if (started) {
      this.look?.easeTo(0, 0);
      this.mixer.play("lift");
      this.roomJustEarned = false;
    }
  }

  /** Plate to inside: the flat canvas opens into depth and wraps round the viewer. */
  openPlate(): void {
    this.saveProgress();
    const relief = this.relief;
    if (!relief) return;
    const started = this.machine.go("inside", {
      duration: TUNABLES.openSeconds,
      step: (progress) => relief.setOpen(ease(progress)),
    });
    if (started) this.mixer.play("open");
  }

  /** Back to the book: the open plate folds flat and goes dark, then the page returns with its plate on it. */
  closePlate(): void {
    this.leave({ to: this.bookPlateId, then: "page" }, TUNABLES.closeSeconds);
  }

  /** On to another plate: the open one folds flat and goes dark, then the next comes up, holds flat and opens. */
  followLink(to: string): void {
    // The ribbon only shows once its plate is ready, so this never waits in the dark.
    if (!this.cache.ready(to)) return;
    this.leave({ to, then: "plate" }, TUNABLES.foldSeconds);
  }

  // --- The walk-in ------------------------------------------------------------

  /**
   * Inside to the walk-in: the relief smooths away, which moves nothing as
   * seen from the seat, and the clip's first frame comes over the picture.
   * The clip plays once the state has settled.
   */
  stepIn(): void {
    const relief = this.relief;
    const clip = this.clip;
    if (!relief || !clip || this.machine.state !== "inside" || this.machine.isTransitioning) return;
    this.ribbonWasUp = this.ribbon.shown;
    clip.rewind();
    relief.setClip(clip.texture, clip.walkin.rect);
    const started = this.machine.go("walkin", {
      duration: WALKIN_IN_SECONDS,
      step: (progress) => {
        const at = steppingIn(progress);
        relief.setSmooth(at.smooth);
        relief.setClipShare(at.clip);
      },
    });
    if (!started) {
      relief.setClip(null);
      return;
    }
    // At once, before the controls let go of a comment's hold for the film: the story must not slip out between.
    this.hold("film");
    this.plaque.showCaption(true);
    // On a desktop the view is tipped towards the book: bring it up to the picture.
    this.look?.easeTo(0, 0);
  }

  /** Whether anyone is watching: the viewer is there, and in the book, not at the first page. */
  get watched(): boolean {
    return this.presence.isPresent && !this.atFirstPage;
  }

  /**
   * Make the clip wait, or let it carry on, to match whether anyone is
   * watching. This is called from the events themselves, not left to the
   * frame loop: when a headset comes off the frames stop, and a video would
   * play on by itself with nobody there.
   */
  private holdClip(): void {
    this.clip?.setHeld(!this.watched || this.sceneHeld);
  }

  /** Each frame of the walk-in: the canvas grows with the clip, and when the clip is over the plate comes back. */
  private followClip(dt: number): void {
    const relief = this.relief;
    const clip = this.clip;
    if (!relief || !clip) {
      this.stepBack();
      return;
    }
    this.walkWaited += dt;
    const { seconds, fps } = clip.walkin;
    relief.setGrowth(canvasGrowth(clip.time / seconds, TUNABLES.walkinGrow));
    if (clip.failed) problems.note("The walk-in clip would not play; the plate carries on without it.");
    const over = !clip.looping && clipEnded({ seconds, fps, time: clip.time, ended: clip.ended, waited: this.walkWaited });
    if (clip.failed || over) this.stepBack();
  }

  /** The walk-in back to the open plate: the clip goes, the canvas returns to its size, the relief comes back. */
  private stepBack(): void {
    if (this.machine.state !== "walkin" || this.machine.isTransitioning) return;
    const relief = this.relief;
    this.clip?.stop();
    const grown = relief?.growth ?? 1;
    const started = this.machine.go("inside", {
      duration: WALKIN_OUT_SECONDS,
      step: (progress) => {
        if (!relief) return;
        const at = steppingBack(progress, grown);
        relief.setClipShare(at.clip);
        relief.setGrowth(at.growth);
        relief.setSmooth(at.smooth);
        if (progress >= 1) relief.setClip(null);
      },
    });
    if (started) this.plaque.showCaption(false);
  }

  retryClip(): void {
    if (this.plate && this.machine.state === "inside") this.clipReady = this.prepareClip(this.plate);
  }

  /** Only the latest request for the attached painting can supply its film. */
  private prepareClip(plate: Plate): Promise<void> {
    const walkin = plate.walkin;
    if (!walkin) return Promise.resolve();
    if (this.clip?.plateId === plate.id) {
      this.plaque.setReady(true);
      return Promise.resolve();
    }
    if (this.clipRequest) return this.clipReady;
    const load = faultOn("walkin") ? Promise.reject(new Error("made to fail (?fail=walkin)")) : WalkinClip.load(plate.id, walkin);
    this.clipRequest = load;
    return load.then(
      (clip) => {
        if (this.clipRequest !== load) {
          clip.dispose();
          return;
        }
        this.clipRequest = null;
        this.clip?.dispose();
        this.clip = clip;
        // It may have arrived while nobody was watching.
        this.holdClip();
        this.plaque.setReady(true);
      },
      (err) => {
        if (this.clipRequest !== load) return;
        this.clipRequest = null;
        problems.note(`The world video for plate "${plate.id}" could not load.`, err);
      },
    );
  }

  /** Fold the open plate flat and take its light away. What happens next is `journey`. */
  private leave(journey: Journey, foldSeconds: number): void {
    this.saveProgress();
    const relief = this.relief;
    if (!relief) return;
    // A half-open plate folds from where it is.
    const from = relief.open;
    const fadeSeconds = TUNABLES.fadeSeconds;
    const started = this.machine.go("between", {
      duration: foldSeconds + fadeSeconds,
      step: (progress) => {
        const phase = foldThenFade(progress, foldSeconds, fadeSeconds);
        relief.setOpen(from * ease(phase.open));
        relief.setLight(phase.light);
      },
    });
    if (!started) return;
    const sound = leavingSound(journey.then);
    if (sound) this.mixer.play(sound);
    this.journey = journey;
    if (journey.to !== this.plateId) {
      // It should be ready already. If it is not, the dark waits for it; if it cannot be had, the book comes back.
      this.cache.prepare(journey.to).catch((err) => this.abandon(journey, err));
    }
  }

  /**
   * In the dark: have the journey's plate loaded, then bring up the light.
   * Called every frame of the dark moment until the plate is there.
   */
  private arrive(): void {
    const journey = this.journey;
    if (!journey) return;
    if (journey.then === "bare") {
      // No plate could be had: come back to a page without one. The machine is
      // settled here, so the way back can always start — go() in abandon's
      // place would be refused mid-fold and leave the reader in the dark.
      this.journey = null;
      this.detachPlate();
      this.book.clearPlate();
      this.machine.go("page", { duration: TUNABLES.returnSeconds, step: (progress) => this.applyRoom(1 - progress) });
      return;
    }
    if (journey.to !== this.plateId || !this.relief) {
      const next = this.cache.ready(journey.to);
      if (!next) return;
      this.swapTo(next);
    }
    this.journey = null;
    const relief = this.relief;
    if (!relief) return;
    relief.setOpen(0);

    if (journey.then === "plate") {
      // The new canvas comes up from dark, flat and at its own true size.
      relief.setLift(1);
      this.machine.go("plate", { duration: TUNABLES.fadeSeconds, step: (progress) => relief.setLight(progress) });
      return;
    }
    // Back on its page: the print comes up as the book rises and the lamp brightens.
    relief.setLift(0);
    this.machine.go("page", {
      duration: TUNABLES.returnSeconds,
      step: (progress) => {
        relief.setLight(ease(progress));
        this.applyRoom(1 - progress);
      },
    });
  }

  /** The journey's plate could not be had. Go back to the book; if even its plate is gone, to a page without one. */
  private abandon(journey: Journey, err: unknown): void {
    if (this.journey !== journey) return;
    problems.note(`Plate "${journey.to}" did not load; returning to the book.`, err);
    if (journey.to !== this.bookPlateId) {
      this.journey = { to: this.bookPlateId, then: "page" };
      if (this.bookPlateId !== this.plateId) {
        this.cache.prepare(this.bookPlateId).catch((again) => this.abandon(this.journey!, again));
      }
      return;
    }
    // Even the book's plate is gone. Do not go() here: the fold may still be
    // running, and a refused transition strands the reader in a dark "between"
    // with nothing to pinch. `arrive` carries the way back once it settles.
    this.journey = { to: this.bookPlateId, then: "bare" };
  }

  /**
   * One plate off the GPU and the next on, where it cannot be seen. The
   * texture is uploaded here and now, so the hitch is spent in the dark.
   */
  private swapTo(next: Plate): void {
    const renderer = this.world.renderer;
    const onGpu = (plate: Plate | null): boolean =>
      plate !== null && (renderer.properties.get(plate.texture) as { __webglTexture?: unknown }).__webglTexture !== undefined;
    const leaving = this.plate;
    const before = renderer.info.memory.textures;
    this.detachPlate();
    const leftBehind = onGpu(leaving) ? 1 : 0;
    this.attachPlate(next, { arriving: true });
    renderer.initTexture(next.texture);
    // The count the brief asks for: every texture the renderer holds, and how many of them are plates.
    console.debug(
      `[plates] ${leaving?.id ?? "none"} -> ${next.id}: ${before} textures before, ${renderer.info.memory.textures} after; ` +
        `plate pictures on the GPU: ${leftBehind} once "${leaving?.id ?? "none"}" was let go, ${(onGpu(leaving) ? 1 : 0) + (onGpu(next) ? 1 : 0)} now.`,
    );
  }

  /**
   * Put a plate in the book, in place of the one that was there. Its textures
   * and geometry are disposed. Resolves when the new plate is on the page.
   */
  setPlate(id: string): Promise<void> {
    return this.swapPlate(id, true);
  }

  /**
   * Fetch a fresh copy of a plate and put it where the old one was. `book`
   * says whether it also takes the book's page: only the plate printed there
   * may rewrite `bookPlateId` or the page's painting.
   */
  private swapPlate(id: string, book: boolean): Promise<void> {
    this.plateId = id;
    if (book) this.bookPlateId = id;
    const generation = this.visitGeneration;
    const load = (this.loading ?? Promise.resolve())
      .then(() => this.cache.prepare(id))
      .then((plate) => {
        if (generation !== this.visitGeneration) return;
        this.detachPlate();
        if (book) this.visits.clear();
        this.attachPlate(plate);
        if (book) {
          this.book.setPlateMissing(false);
          this.book.setPlate(plate.meta, !!this.demo);
          this.showMargin();
          void this.askCount(id);
        }
        // The reader may have moved on while the plate loaded: pose it for the
        // state it lands in, not always flat on the page. A running lift or
        // close drives the lift itself; an open transition animates the relief
        // it captured — the one this replaces — so this one arrives open.
        const state = this.machine.destination;
        if (state === "inside") {
          this.applyLift(1);
          this.relief?.setOpen(1);
          // A swap landing inside a settled "inside" gets no enter() call:
          // its seal, links and clip are set up here instead.
          if (!this.machine.isTransitioning) this.arriveInside();
        } else if (state === "plate" && !this.machine.isTransitioning) {
          this.applyLift(1);
        }
      })
      .catch((err) => {
        if (generation !== this.visitGeneration) return;
        // The reader stays where they are. On the page, a line says so and a pinch there asks again.
        problems.note(`Plate "${id}" did not load.`, err);
        if (book && !this.relief) this.book.setPlateMissing(true);
      });
    this.loading = load;
    return load;
  }

  /** The line on the page that says the plate did not arrive was pinched: ask for it again. */
  retryPlate(): void {
    if (!this.book.plateMissing) return;
    this.book.setPlateMissing(false);
    void this.setPlate(this.bookPlateId);
  }

  /** Fetch the plate on screen afresh and put it back, so edited files show. For the debug panel. */
  reloadPlate(): Promise<void> {
    // The plate on the page still owns its texture: the cache only forgets it,
    // and its relief frees it when the replacement arrives. Inside a linked
    // plate the plate on screen is not the book's: the page keeps its own.
    this.cache.forget();
    return this.swapPlate(this.plateId, this.plateId === this.bookPlateId);
  }

  // --- Continuing a visit ---------------------------------------------------------

  /** Where the reader is, in a form that can be come back to. Null on the opening spread and in the dark between plates. */
  progress(): Progress | null {
    if (this.restorePlace) return this.restorePlace;
    if (this.machine.isTransitioning || this.machine.state === "between") return this.checkpoint;
    const state = savedState(this.machine.state);
    if (!state) return null;
    const opened = [...this.visits.values()].filter((visit) => visit.opened).map((visit) => visit.id);
    return {
      state,
      book: this.bookPlateId,
      plate: state === "page" ? this.bookPlateId : this.plateId,
      narration: Math.round(this.narration.time * 10) / 10,
      opened,
      savedAt: new Date().toISOString(),
    };
  }

  /**
   * What the first page may say of the visit there is to pick up: where the reader's place is, and
   * what they have left in the paintings. Null when there is nothing to pick up.
   */
  visitFacts(saved: Progress | null = this.progress()): VisitFacts | null {
    if (!saved) return null;
    const demo = this.demo;
    // Every mark the reader has left, not only those in the plates opened in this visit:
    // Start again clears the reader's place, and their marks stay where they are.
    if (!demo) return { state: saved.state, marks: this.store.ownCount, likes: 0, replies: 0, demo: false };
    const own = demo.all().filter((mark) => mark.actor === "you");
    return {
      state: saved.state,
      marks: own.length,
      likes: own.reduce((sum, mark) => sum + mark.likes.filter((actor) => actor !== "you").length, 0),
      replies: own.reduce((sum, mark) => sum + Object.keys(mark.replies).filter((actor) => actor !== "you").length, 0),
      demo: true,
    };
  }

  private saveProgress(): void {
    this.sinceSaved = 0;
    const progress = this.progress();
    if (progress) { this.checkpoint = progress; this.options.progress?.save(progress); }
  }

  /**
   * Pick a visit up where it was left: the same state, the same plate, the
   * narration at the same place. Called from the opening spread, in place of
   * turning the page. If the plate it was in cannot be had, it lands on the page.
   */
  async resume(saved: Progress): Promise<void> {
    if (this.restoring || this.machine.state !== "book" || saved.book !== this.bookPlateId) return;
    const generation = this.visitGeneration;
    this.restorePlace = saved;
    this.restoring = true;
    try {
      await this.restore(saved,generation);
    } finally {
      if (generation === this.visitGeneration) {
        this.restorePlace = null;
        this.restoring = false;
      }
    }
  }
  private async restore(saved: Progress,generation: number): Promise<void> {
    // Read afresh after each wait: the reader may have pinched something meanwhile.
    const at = (): StateId => this.machine.state;
    this.book.setTurn(1);
    this.machine.go("page");
    // The page has started the voice, or is holding it until the reader is in the book: either way, from here.
    this.narration.seek(saved.narration);
    await this.loading;
    if (generation !== this.visitGeneration) return;

    // The plates opened before are opened still: their rows return to the page margin.
    for (const id of saved.opened) {
      const plate = id === this.bookPlateId ? this.plate : await this.cache.prepare(id).catch(() => null);
      if (generation !== this.visitGeneration) return;
      if (!plate) continue;
      this.noteVisit(plate).opened = true;
      void this.client?.list(id).then(({ marks, source }) => {
        const visit = this.visits.get(id);
        if (!visit || generation !== this.visitGeneration) return;
        const own = new Set(this.store.ownMarks(id).map((mark) => mark.id));
        visit.recent = recentReaders(marks, own, RECENT_READERS);
        visit.marksKnown = source !== "none";
        this.showMargin();
      });
    }
    this.showMargin();

    if (saved.state === "page" || !this.relief || at() !== "page") return;
    if (saved.plate !== this.bookPlateId) {
      const next = await this.cache.prepare(saved.plate).catch(() => null);
      if (!next || generation !== this.visitGeneration || at() !== "page") return;
      this.detachPlate();
      this.attachPlate(next, { arriving: true });
      this.relief?.setLight(1);
    }
    this.applyLift(1);
    this.machine.go("plate");
    this.look?.easeTo(0, 0);
    if (saved.state === "plate") return;
    this.relief?.setOpen(1);
    this.machine.go("inside");
  }

  /**
   * The first page is up, or has gone. While it is up the book behind it is
   * held exactly as it is: no animation, no timer and no sound moves on, so
   * that a session which ended is picked up where it ended. When it goes the
   * voice carries on from the same word.
   */
  setAtFirstPage(waiting: boolean): void {
    if (waiting === this.atFirstPage) return;
    this.atFirstPage = waiting;
    cycles.reset();
    this.controls.refresh();
    this.mixer.setPresent(!waiting && this.presence.isPresent);
    this.holdClip();
    if (waiting) {
      this.hold("landing");
      this.saveProgress();
    } else {
      if (!this.retried && this.client) {
        this.retried = true;
        void this.client.retryPending();
      }
      this.release("landing");
    }
  }

  /** Put the world back under a reader who has drifted off the seat, if this is a moment when it cannot be seen. */
  private reanchorIfDrifted(returning: boolean): void {
    const seat = this.options.seat;
    if (seat && shouldReanchor({ drift: seat.drift, state: this.machine.destination, returning })) seat.requestRecentre();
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
    if (state !== "walkin") return;
    // Straight to the clip, as soon as it has been fetched.
    await this.clipReady;
    if (!this.clip) problems.note(`Plate "${this.plateId}" has no walk-in clip that could be had (?state=walkin).`);
    this.stepIn();
  }

  // --- The plate that is loaded ---------------------------------------------------

  /** Build a plate's scene and hand it to everything that follows the plate: notes, marks, ribbon. */
  private attachPlate(plate: Plate, options: { arriving?: boolean } = {}): void {
    this.plate = plate;
    this.plateId = plate.id;
    this.relief = new Relief(plate, options);
    this.stage.backdrop.add(this.relief.mesh);
    // The ground below the open plate takes its colours from the foot of this picture.
    // If they could not be read there is simply no ground: the foot fades into the dark.
    if (this.relief.foot) {
      this.ground = new Ground(this.relief, this.relief.foot);
      this.stage.backdrop.add(this.ground.mesh);
    }
    this.notes.setPlate(this.relief, plate.notes);
    this.marks.setPlate(this.demo ? null : this.relief, this.demo ? null : plate.id);
    this.ribbon.setLink(this.demo ? null : plate.link);
    this.plaque.setWords(plate.walkin ?? null);
    this.noteVisit(plate);
  }

  /** What is known of a plate in this visit, made on first meeting it. */
  private noteVisit(plate: Plate): PlateVisit {
    let visit = this.visits.get(plate.id);
    if (!visit) {
      // A short name for its row in the page margin: the painter's surname.
      const name = plate.meta.artist.trim().split(/\s+/).pop() || plate.id;
      visit = { id: plate.id, name, opened: false, count: null, recent: [], marksKnown: false };
      this.visits.set(plate.id, visit);
    }
    return visit;
  }

  /** Take the loaded plate's scene away: its texture and geometry leave the GPU. The decoded plate stays in the cache. */
  private detachPlate(): void {
    this.notes.setPlate(null, []);
    this.marks.setPlate(null, null);
    this.ribbon.setLink(null);
    this.plaque.setWords(null);
    this.clipRequest = null;
    this.clip?.dispose();
    this.clip = null;
    this.ground?.dispose();
    this.ground = null;
    this.relief?.dispose();
    this.relief = null;
    this.plate = null;
  }

  /** The plate has finished opening round the reader. */
  private arriveInside(): void {
    const plate = this.plate;
    if (!plate) return;
    // The seal is broken: from here the marks themselves may be asked for.
    const visit = this.visits.get(plate.id);
    if (visit) visit.opened = true;
    this.store.setLastSeen(plate.id, new Date().toISOString());

    // A reader who marked this plate before need not wait for the ribbon again.
    if (this.store.ownMarks(plate.id).length > 0) this.ribbon.noteMark();

    // Fetch and decode, in the background, every plate the reader can go to from here:
    // the one the ribbon leads to, and the book's own, which a close returns to.
    const link = this.demo ? null : plate.link;
    this.cache.keep([plate.id, this.bookPlateId, ...(link ? [link.to] : [])]);
    if (link) {
      this.cache.prepare(link.to).then(
        () => {
          if (this.plate === plate) this.ribbon.setReady(true);
        },
        (err) => problems.note(`Plate "${link.to}" did not load, so there is no ribbon to it.`, err),
      );
    }
    if (plate.id !== this.bookPlateId) void this.cache.prepare(this.bookPlateId).catch(() => {});

    // Fetch the film only once the reader enters the painting.
    this.clipReady = this.prepareClip(plate);

    // Its own clip, if it has one, speaks once in a visit.
    const clip = plate.meta.narration;
    if (clip && !this.spoken.has(plate.id) && !faultOn("audio")) {
      let audio = this.clips.get(plate.id);
      if (!audio) {
        audio = new Audio(contentUrl(`plates/${plate.id}/${clip}`));
        audio.preload = "auto";
        this.clips.set(plate.id, audio);
        this.mixer.attachVoice(audio);
      }
      this.voice = new PlateVoice(audio);
      this.voice.setHeld(this.holds.size > 0);
    }
  }

  /** The open plate is being left, for the page or for another plate. */
  private leaveInside(): void {
    this.voice?.stop();
    this.voice = null;
    // Remember who had marked it, for its row in the page margin once its marks are put away.
    const visit = this.visits.get(this.plateId);
    if (visit) {
      visit.recent = recentReaders([...this.marks.marks], this.marks.ownIds, RECENT_READERS);
      visit.marksKnown = this.marks.source !== "none";
    }
  }

  // --- The page margin ---------------------------------------------------------

  /** Ask how many marks the plate holds. This is the only request made before the plate is opened. */
  private async askCount(plate: string): Promise<void> {
    if (this.demo) {
      this.showMargin();
      return;
    }
    const count = await this.client!.count(plate);
    const visit = this.visits.get(plate);
    if (!visit) return;
    visit.count = count.source === "none" ? null : { readers: count.readers, fresh: count.fresh };
    this.showMargin();
  }

  /**
   * Print the foot of the page. Before the plate is opened: a seal and how
   * many readers left marks. After: one row for each plate the reader opened,
   * with the bookplates of the readers who marked it most lately, and the
   * reader's own stamp.
   */
  private showMargin(): void {
    const visits = [...this.visits.values()];
    const demo = this.demo;
    this.book.setMargin({
      rows: demo
        ? demoMarginRows(visits, (plate) => {
            const marks = demo.list(plate);
            return { total: marks.length, own: marks.filter((mark) => mark.actor === "you").length };
          })
        : marginRows(visits),
      bookplate: this.store.bookplate,
      stamped: visits.some((visit) => visit.opened),
    });
  }

  /**
   * Everything that follows the plate off the page, for un-eased progress 0..1:
   * the sheet itself, and the room around it.
   */
  private applyLift(progress: number): void {
    this.relief?.setLift(ease(progress));
    this.applyRoom(progress);
  }

  /**
   * The room, from 0 (the lamp-lit book at reading height) to 1 (the plate is
   * up: the lamp is dim and the book waits at lap height). The book moves in
   * the first part, so its lamp is out of the plate's way early.
   */
  private applyRoom(progress: number): void {
    this.room.setLift(ease(progress));
    this.book.setLowered(ease(Math.min(1, progress * 1.8)));
    this.book.setLamp(1 - (1 - TUNABLES.lampDim) * ease(progress));
  }

  // --- Holding the narration -------------------------------------------------

  /** Stop the voice where it is, for a reason. It stays stopped until every reason is gone. */
  private hold(reason: Hold): void {
    this.holds.add(reason);
    this.holdClip();
    this.pauseIfHeld();
    this.voice?.setHeld(true);
  }

  /** Stop the voice if anything holds it. Also called when the voice starts under a hold taken earlier. */
  private pauseIfHeld(): void {
    if (this.holds.size === 0 || !this.narration.isPlaying) return;
    this.narration.pause();
    this.heldNarration = true;
  }

  /** A reason to hold has gone. If it was the last, the voice carries on. */
  private release(reason: Hold): void {
    const wasAbsent = this.holds.has("absent");
    if (!this.holds.delete(reason)) return;
    this.holdClip();
    // The viewer came back while something else still holds the voice: when it
    // finally plays, it still picks up at the start of the line it stopped in.
    if (wasAbsent && !this.holds.has("absent") && this.heldNarration) this.lineStartPending = true;
    if (this.holds.size > 0) return;
    this.voice?.setHeld(false);
    if (!this.heldNarration) return;
    this.heldNarration = false;
    if (reason === "absent" || this.lineStartPending) {
      this.lineStartPending = false;
      // Back after an absence: pick the reading up at the start of the line it stopped in.
      this.narration.resume(lineStartTime(this.timing, this.book.lines, this.narration.time));
    } else {
      // A note closed, or the reader came in from the first page: carry on from the
      // same word. Gently after a note; at once after the first page.
      this.narration.resume();
      this.mixer.fadeNarrationIn(narrationFadeSeconds(reason === "landing" ? "landing" : "note"));
    }
  }

  /** Tell Presence about the headset session as it starts and ends. */
  private followSession(): void {
    const session = this.world.renderer.xr.getSession();
    if (session === this.session) return;
    this.session = session;
    session?.addEventListener("end", () => this.endVisit(), { once: true });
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
  /** Called once a frame after the experience: the debug panels count frames here. */
  readonly eachFrame = new Set<(dt: number) => void>();

  update(dt: number): void {
    this.experience?.update(dt);
    for (const listener of this.eachFrame) listener(dt);
  }
}
