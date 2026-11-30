import { Group, type Object3D } from "three";
import type { Experience } from "../experience/experience.js";
import type { Note } from "../content/rules.js";
import { KINDS } from "../marks/model.js";
import { profiles, replies, type Actor } from "../social/fixtures.js";
import type { DemoMark } from "../social/store.js";
import { HandLesson } from "./handLesson.js";
import { PaintingPins } from "./paintingPins.js";
import { cycles } from "../platform/handInput.js";
import { setPinchScope } from "../platform/pinch.js";
import { action, menuX, rows, Sheet, type Choice } from "./sheet.js";
import { OverlayState, type Menu } from "./overlayState.js";
import { readingTab, roomShelf } from "./roomShelf.js";
import { friendButton, friendsEdgeY, friendsRailX } from "./galleryPortraits.js";
import { drawCommentCard, type CommentContent } from "./commentCard.js";
import { friendsY, paintingTool, placesY, toolPitch, toolSize, toolY, type ToolIcon } from "./paintingTools.js";

const paintingControl = { x: -0.24, y: 0.145 };
const restoreHintDuration = 3;

const under = (object: Object3D, root: Object3D): boolean => {
  for (let p: Object3D | null = object; p; p = p.parent) if (p === root) return true;
  return false;
};

export class ReaderControls {
  readonly root = new Group();
  readonly state = new OverlayState();
  readonly sheet: Sheet;
  private signature = "";
  private readonly lesson = new HandLesson();
  private readonly roomStudies = new Image();
  private readonly pins: PaintingPins;
  private draftId = "";
  private note: Note | null = null;
  private markReturn: { filter: Actor | null; selected: string } | null = null;
  private replyPage = 0;
  private paintingToolsOpened = false;
  private quietPainting = false;
  private restoreHintSeconds = restoreHintDuration;
  private hint = false;
  private readyGate = false;
  private missing = 0;
  private pages = new Map<string, number>();

  constructor(
    private readonly experience: Experience,
    demo: boolean,
    private readonly screenVerb: "Click" | "Tap" = "Click",
  ) {
    this.sheet = new Sheet(demo, () => this.refresh());
    this.pins = new PaintingPins(
      (u, v) => this.change(() => {
        this.state.spot = { u, v };
        this.state.task = "phrase";
      }),
      () => this.toggleOverlays(),
    );
    this.root.add(this.sheet.root, this.pins.root, this.lesson.mesh);
  }

  enter(returning: boolean): void {
    if (this.experience.demo) this.experience.demo.persona = "you";
    this.paintingToolsOpened = false;
    this.readyGate = returning;
    this.state.menu = null;
    this.resetPainting();
    this.restoreHintSeconds = restoreHintDuration;
    if (returning) this.experience.frameMenu(true);
    this.refresh();
  }

  private menu(name: Menu | null): void {
    this.state.menu = name;
    if (name === "rooms") {
      this.experience.roomJustEarned = false;
      if (!this.roomStudies.src) {
        this.roomStudies.onload = () => { if (this.state.menu === "rooms") this.refresh(); };
        this.roomStudies.src = "./content/rooms/studies.webp";
      }
    }
    this.experience.frameMenu(name !== null || this.readyGate);
    if (name) for (const key of this.pages.keys()) if (key.startsWith(name + "/")) this.pages.delete(key);
  }
  refresh(): void {
    this.signature = "";
    this.update(0);
  }
  toggleOverlays(): void {
    this.change(() => {
      if (this.quietPainting) this.restoreHintSeconds = 0;
      this.state.hidden = !this.state.hidden;
      this.quietPainting = this.state.hidden;
      if (!this.state.hidden) this.paintingToolsOpened = true;
    });
  }

  update(dt: number): void {
    const experience = this.experience,
      state = this.state;
    this.sheet.animate(dt);
    const ready = !experience.inXR || cycles.ready;
    // Counted only while the reader is there, a frame at a time: time away is not time spent without a hand.
    this.missing = ready || !experience.watched ? 0 : this.missing + Math.min(dt, 0.1);
    if (this.quietPainting && experience.watched) this.restoreHintSeconds = Math.max(0, this.restoreHintSeconds - dt);
    const showRestoreHint = this.quietPainting && this.restoreHintSeconds > 0;
    // The film borrows the painting. Keep the open conversation in place for
    // the return, but only an actual session menu should pause playback.
    const uiHold = experience.inClip ? state.menu !== null : state.held;
    // Something waits on a hand: a choice that is open, or the story held since the reader came back.
    const waiting = uiHold || experience.awaitingHand;
    const needsHand =
      !ready && (this.readyGate || experience.machine.state === "book" || (waiting && this.missing > 1.5));
    this.lesson.update(
      experience.watched && state.menu === "help" && !(experience.machine.state === "inside" && state.hidden),
      dt,
    );
    const signature = [
      experience.watched,
      experience.machine.state,
      experience.machine.destination,
      experience.machine.isTransitioning,
      state.task,
      state.hidden,
      this.quietPainting,
      showRestoreHint,
      state.menu,
      this.readyGate,
      needsHand,
      experience.currentPlateId,
      experience.clipAvailable,
      experience.clipLoading,
      experience.nextPlate,
      !!experience.relief,
      experience.book.plateMissing,
      experience.room.library.state,
      experience.room.status,
      experience.roomJustEarned,
    ].join("|");
    if (signature === this.signature) return;
    this.signature = signature;
    experience.setUIHold(uiHold || this.readyGate || (!ready && experience.machine.state === "book"));
    this.sheet.clear();
    this.hint = needsHand && waiting;
    this.root.visible = experience.watched;
    const inside = experience.machine.state === "inside" && !experience.machine.isTransitioning;
    const hidden = inside && state.hidden && !this.readyGate;
    const exposed = experience.watched && !this.readyGate && !hidden && !state.menu;
    const painting = exposed && inside && state.task === "explore";
    const rings = exposed && inside && state.task === "learn";
    experience.notes.root.visible = rings;
    experience.ribbon.root.visible = painting && !experience.demo;
    experience.marks.root.visible = painting && !experience.demo;
    experience.plaque.root.visible = (painting && !experience.demo) || experience.inClip;
    experience.book.setCloseHint(painting);
    setPinchScope(
      (o) =>
        experience.watched &&
        (under(o, this.root) ||
          (exposed &&
            (!inside ||
              (painting && (experience.demo ? o === experience.book.closeTarget.object : !under(o, experience.notes.root))) ||
              (rings && under(o, experience.notes.root))))),
    );
    // The regular reader's public mark surface handles bare paint while it is visible.
    const background = inside && experience.watched && !this.readyGate &&
      (hidden || (!state.menu && (state.inGallery || (state.task === "explore" && !!experience.demo))));
    this.pins.update(
      experience.relief,
      exposed && inside && state.task === "spot" ? "place" : background ? "tools" : "off",
      exposed && inside && state.drafting ? state.spot : null,
    );
    if (!experience.watched) return;
    if (hidden) {
      if (showRestoreHint) {
        const verb = experience.inXR ? "Pinch" : this.screenVerb;
        this.sheet.legend(`${verb} the painting to bring back the tools`, paintingControl.x, paintingControl.y).visible = true;
      } else if (!this.quietPainting) {
        paintingTool(this.sheet, "tools", "Painting tools", () => this.toggleOverlays(), paintingControl.x, paintingControl.y, {
          captionAtRest: experience.inXR && !this.paintingToolsOpened,
        });
      }
      // Hidden is not silent. If the story has waited for a hand since the reader came back, it says so
      // here too. A hand resting out of view while a draft waits behind the hidden view asks for nothing.
      if (needsHand && experience.awaitingHand) this.handHint();
      return;
    }
    if (state.menu) this.drawMenu();
    else if (this.readyGate)
      this.panel(needsHand ? "Bring either hand into view. Release to begin." : "Your place is saved.", [
        action("Continue reading", () => {
          this.readyGate = false;
          this.experience.continueVisit();
          this.experience.frameMenu(false);
        }),
      ]);
    else if (inside) this.painting();
    else if (experience.inClip) {
      const returnToPainting = () => experience.navigate("painting");
      if (experience.demo) paintingTool(this.sheet, "back", "Return to painting", returnToPainting, paintingControl.x, paintingControl.y);
      else this.panel("Seated world preview · 10 seconds", [action("Return to painting", returnToPainting)]);
      return;
    } else if (experience.machine.state === "book" && !experience.machine.isTransitioning && needsHand) {
      this.sheet.place({ label: "Bring either hand into view." }, -0.05, 0.11, 0.62);
      // The instruction has said it: no second line with the same words.
      this.hint = false;
    } else if (experience.machine.state === "page" && !experience.machine.isTransitioning) {
      if (experience.book.plateMissing) this.row(rows[0], [action("Retry painting", () => experience.retryPlate())]);
      else if (experience.relief)
        readingTab(this.sheet, "painting", () => experience.liftPlate());
      if (experience.room.library.state !== "locked")
        readingTab(this.sheet, "room", () => this.change(() => this.menu("rooms")), experience.roomJustEarned);
    }
    // The book is up at reading height: what would lie across its pages sits above it instead.
    const atBook = !this.readyGate && (experience.machine.state === "book" || experience.machine.state === "page");
    if (inside && !this.readyGate) this.paintingDock();
    else if (!state.menu) {
      paintingTool(this.sheet, "tools", "Menu", () => this.change(() => this.menu("session")), menuX, atBook ? 0.014 : rows[3]);
    } else if (state.menu === "more" || state.menu === "session")
      this.sheet.resume(() => this.change(() => this.menu(null)), atBook);
    if (this.hint && !this.readyGate) this.handHint();
  }

  /** One quiet line at the top of the forward area. It takes no pinch. */
  private handHint(): void {
    this.sheet.tile({ label: "Bring either hand into view" }, 0, 0.405, 0.49, 0.055);
  }

  private worldVideo(): Choice | undefined {
    const experience = this.experience;
    if (!experience.demo || !experience.activePlate?.walkin) return;
    if (experience.clipAvailable) return action("Play world video", () => experience.stepIn());
    if (experience.clipLoading) return { label: "Loading video…" };
    return action("Retry world video", () => experience.retryClip());
  }

  private paintingDock(): void {
    const state = this.state;
    const hide = () => this.toggleOverlays();
    const demo = this.experience.demo;
    const video = this.worldVideo();
    if (!state.menu && state.inGallery) {
      if (demo?.persona === "maya") {
        // Once the reply is posted, its primary action is on the card.
        if (state.task !== "thread")
          paintingTool(this.sheet, "persona", "Return to You", () => this.change(() => this.switchPersona("you")),
            -toolPitch / 2, friendsY);
        paintingTool(this.sheet, "close", "Hide overlays", hide, state.task === "thread" ? 0 : toolPitch / 2, friendsY, { text: "Hide controls" });
        if (state.task !== "thread")
          this.sheet.guardRail([[-toolPitch / 2, friendsY], [toolPitch / 2, friendsY]], toolSize);
      } else {
        const edgeX = Math.abs(friendsRailX(0, !!video));
        const edgeY = video ? friendsEdgeY : friendsY;
        paintingTool(this.sheet, "back", "Back to tools", () => this.change(() => {
          state.browse(null); // Park a reply with its portrait before putting Friends away.
          this.startTask("explore");
        }), -edgeX, edgeY);
        if (video) paintingTool(this.sheet, "play", video.label, video.run, friendsRailX(5, true), friendsY,
          { below: true, faceLabel: this.experience.clipAvailable ? "Film" : undefined });
        paintingTool(this.sheet, "close", "Hide overlays", hide, edgeX, edgeY, { text: "Hide controls" });
        this.sheet.guardRail([[-edgeX, edgeY], [-edgeX + toolPitch, friendsY],
          [edgeX - toolPitch, friendsY], [edgeX, edgeY]], toolSize);
      }
      return;
    }
    const tools: [ToolIcon, string, (() => void) | undefined][] = [];
    if (!state.menu) {
      if (state.task === "explore") {
        if (demo) tools.push(["friends", "Friends", () => this.change(() => state.browse(null))]);
        tools.push(["add", "Leave a mark", () => this.change(() => this.beginMark())]);
        if (video) tools.push(["play", video.label, video.run]);
      }
      tools.push(demo
        ? ["menu", "Back to book", () => this.change(() => state.leavePainting(() => this.experience.navigate("book")))]
        : ["menu", "Menu", () => this.change(() => this.menu("more"))]);
    } else if (state.menu === "more" || state.menu === "session") {
      tools.push(["back", "Resume", () => this.change(() => this.menu(null))]);
    }
    tools.push(["close", "Hide overlays", hide]);
    // The video keeps the same position through loading, retry and playback readiness.
    const y = tools.length === 5 ? rows[3] : toolY;
    const centres = tools.map(([icon, label, run], i) => {
      const x = (i - (tools.length - 1) / 2) * toolPitch;
      const faceLabel = icon === "friends" ? "Friends" : icon === "play" && label === "Play world video" ? "Film" : undefined;
      paintingTool(this.sheet, icon, label, run, x, y, { text: icon === "close" ? "Hide controls" : label, faceLabel });
      return [x, y] as const;
    });
    this.sheet.guardRail(centres, toolSize);
  }

  resetPainting(): void {
    // A note left open when the visit was finished must not stay open behind the fresh painting:
    // it would keep the ribbon and the other rings put away with nothing on show to close.
    this.experience.notes.closeNote();
    const menu = this.state.menu;
    if (this.quietPainting) this.restoreHintSeconds = 0;
    this.quietPainting = false;
    this.state.clearTask();
    this.state.menu = menu;
    this.state.resetGallery(this.experience.demo?.persona ?? "you");
    this.markReturn = null;
    this.state.hidden = this.experience.machine.state === "inside" && !menu;
    this.pages.clear();
  }
  showNote(note: Note): void {
    this.note = note;
    this.state.menu = null;
    this.state.task = "note";
    this.refresh();
  }
  private startTask(task: OverlayState["task"]): void {
    this.experience.notes.closeNote();
    this.state.clearTask();
    this.state.task = task;
    if (task === "explore") {
      this.state.filter = null;
      this.state.selected = "";
    }
  }
  private change(run: () => void): void {
    run();
    this.refresh();
  }
  private row(y: number, choices: Choice[]): void {
    this.sheet.row(
      y,
      choices.map((c) => ({ ...c, run: c.run && (() => this.change(c.run!)) })),
    );
  }

  /** Long text and action lists share explicit pages. Menu and task pages
   * retain independent positions while the reader covers a draft. */
  private panel(text: string, choices: Choice[], portrait?: number): void {
    const width = 0.645;

    const lines = this.sheet.lines(text, width - (portrait === undefined ? 0 : 0.068));
    const pages = Math.max(Math.ceil(lines.length / 4), choices.length <= 6 ? 1 : Math.ceil(choices.length / 4));
    const paged = pages > 1;
    const count = paged ? 4 : 6;
    const n = Math.max(pages, Math.ceil(choices.length / count));
    const key = [this.state.menu ?? this.state.task, text].join("/");
    const page = Math.min(this.pages.get(key) ?? 0, n - 1);
    const textPage = Math.min(page, Math.floor((lines.length - 1) / 4));
    if (this.state.menu === "more" || this.state.menu === "session")
      this.sheet.tile({ label: text }, 0, 0.237, 0.245, 0.072);
    else
      this.sheet.tile(
        { label: lines.slice(textPage * 4, textPage * 4 + 4).join("\n"), portrait },
        0,
        0.27,
        width,
        0.173,
      );
    const start = choices.length > count ? page * count : 0;
    const items = choices.slice(start, start + count);
    for (let i = 0; i < items.length; i += 2) this.row(rows[i / 2], items.slice(i, i + 2));
    if (page > 0)
      this.sheet.tile(
        action("Previous", () => this.change(() => this.pages.set(key, page - 1))),
        -0.14,
        rows[2],
        0.25,
        0.123,
      );
    if (page + 1 < n)
      this.sheet.tile(
        action("Next", () => this.change(() => this.pages.set(key, page + 1))),
        0.14,
        rows[2],
        0.25,
        0.123,
      );
  }

  private drawMenu(): void {
    const experience = this.experience,
      state = this.state;
    const back = action("Back", () => this.menu("session"));
    switch (state.menu) {
      case "rooms": {
        const room = experience.room;
        roomShelf(this.sheet, room, this.roomStudies);
        const actions: Choice[] = [];
        if (room.status === "unavailable") actions.push(action("Retry room", () => room.load()));
        else if (room.library.state !== "locked" && room.status === "ready") {
          const inUse = room.library.state === "in-use";
          actions.push(action(inUse ? "Use lamplight" : "Use ballroom", () => room.library.useBallroom(!inUse)));
        }
        actions.push(action("Back to reading", () => this.menu(null)));
        this.placeChoices(actions, -0.21, 0.34);
        break;
      }
      case "more":
        this.panel("Painting", [
          action("Session", () => this.menu("session")),
          ...(experience.activePlate?.notes.length && state.task !== "learn"
            ? [action("Learn", () => state.leave(() => this.startTask("learn")))]
            : []),
          ...(experience.passage && state.task !== "read"
            ? [action("Read & explore", () => state.leave(() => this.startTask("read")))]
            : []),
          ...(experience.clipAvailable
            ? [
                action("World preview · 10 seconds", () =>
                  state.leave(() => {
                    this.startTask("explore");
                    experience.stepIn();
                  }),
                ),
              ]
            : []),
          ...(experience.nextPlate
            ? [
                action("Next painting", () =>
                  state.leavePainting(() => {
                    this.startTask("explore");
                    experience.followLink(experience.nextPlate!);
                  }),
                ),
              ]
            : []),
          action("Back to book", () => state.leavePainting(() => experience.navigate("book"))),
        ]);
        break;
      case "session": {
        const machine = experience.machine;
        const reading = !this.readyGate && !machine.isTransitioning && machine.state === "page";
        this.panel("Session", [
          ...(!this.readyGate && !machine.isTransitioning && (reading || machine.state === "book") && experience.room.offered
            ? [action("Reading rooms", () => this.menu("rooms"))] : []),
          ...(!experience.demo && reading && experience.relief && !experience.book.plateMissing
            ? [
                action("Open painting", () => {
                  this.menu(null);
                  experience.liftPlate();
                }),
              ]
            : []),
          ...(!experience.demo ? [action("Help", () => this.menu("help"))] : []),
          action("Centre view", () => this.menu("centre")),
          action("Finish", () => this.menu("finish")),
          ...(experience.inClip ? [action("Return to painting", () => experience.navigate("painting"))] : []),
          ...(!this.readyGate && !experience.inClip && machine.destination !== "page" && machine.destination !== "book"
            ? [action("Back to book", () => state.leavePainting(() => experience.navigate("book")))]
            : []),
        ]);
        break;
      }
      case "help":
        this.panel("Pinch with either hand to select the highlighted target. Pinch an unmarked detail to show or hide painting tools.", [
          back,
        ]);
        break;
      case "centre":
        this.panel("Face comfortably forward, then choose Centre view.", [
          action("Centre view", () => {
            experience.centre();
            this.menu(null);
          }),
          back,
        ]);
        break;
      case "finish":
        this.panel("Save your place and return to the browser?", [
          action("Finish", () => state.leavePainting(() => experience.finish())),
          action("Keep reading", () => this.menu(null)),
        ]);
        break;
      case "discard":
        this.panel("Leave this draft?", [
          action("Keep editing", () => {
            state.confirm(false);
            this.menu(null);
          }),
          action("Discard draft and continue", () => state.confirm(true)),
        ]);
        break;
    }
  }
  private switchPersona(persona: "you" | "maya"): void {
    const demo = this.experience.demo!;
    const selected = demo.list(this.experience.currentPlateId).find((m) => m.id === this.state.selected);
    if (!selected || selected.actor !== "you") return;
    demo.persona = persona;
    this.state.browseAs(persona, selected.actor);
    this.state.openComment(selected);
    const mayaReply = Object.keys(selected.replies).indexOf("maya");
    this.replyPage = Math.max(0, mayaReply);
    if (persona === "you" && mayaReply >= 0) this.state.task = "thread";
  }
  private beginMark(): void {
    const { state, experience } = this;
    this.markReturn = state.inGallery ? { filter: state.filter, selected: state.selected } : null;
    this.draftId = crypto.randomUUID();
    state.phrase = 0;
    const allowed = experience.demo ? experience.demo.canShare(experience.currentPlateId) : experience.marks.canMark;
    this.startTask(allowed ? "spot" : "limit");
  }
  private cancelMark(): void {
    const previous = this.markReturn;
    this.markReturn = null;
    if (!previous) return this.startTask("explore");
    this.state.browse(previous.filter);
    const mark = this.experience.demo?.list(this.experience.currentPlateId).find((m) => m.id === previous.selected);
    if (mark) this.state.openComment(mark);
  }
  private painting(): void {
    const experience = this.experience,
      state = this.state,
      demo = experience.demo,
      plate = experience.activePlate;
    const marks = demo?.list(experience.currentPlateId) ?? [];
    const close = action("Close", () => this.startTask("explore"));
    const cancel = action("Cancel", () => state.leave(() => this.cancelMark()));
    const spot = action("Choose another spot", () => {
      state.spot = null;
      state.task = "spot";
    });
    const destination = demo ? "demo friends" : "this painting";
    const status = demo?.status;
    switch (state.task) {
      case "explore": {
        if (status) this.sheet.tile({ label: status }, 0, 0.23, 0.7, 0.16);
        break;
      }
      case "learn": {
        const notes = plate?.notes ?? [];
        this.panel(notes.length ? "Learn · choose a detail" : (plate?.meta.title ?? "Learn"), [
          ...notes.map((n) => action(n.title ?? n.id.replace(/-/g, " "), () => experience.notes.pinch(n.id))),
          close,
        ]);
        break;
      }
      case "note":
        this.panel(this.note?.text ?? "", [close, action("All details", () => this.startTask("learn"))]);
        break;
      case "read":
        this.panel(experience.passage, [action("Return to painting", () => this.startTask("explore"))]);
        break;
      case "friends":
      case "thought":
      case "thread":
      case "reply":
        if (demo) this.gallery(marks);
        break;
      case "limit":
        this.panel("You have three marks in this painting.", [
          ...(demo
            ? [
                action("View your marks", () => state.chooseFriend(demo.persona, marks)),
              ]
            : []),
          close,
        ]);
        break;
      case "spot":
        this.sheet.tile({ label: "Choose a painted detail for your mark." }, 0, 0.27, 0.64, 0.17);
        this.row(rows[2], [cancel]);
        break;
      case "phrase": {
        this.row(0.263, [spot, cancel]);
        const phrases = demo ? KINDS.slice(0, 2) : KINDS;
        for (let i = 0; i < phrases.length; i += 2) {
          this.row(
            rows[i / 2],
            phrases.slice(i, i + 2).map((label, n) =>
              action(label, () => {
                state.phrase = i + n;
                state.task = "review";
              }),
            ),
          );
        }
        break;
      }
      case "review":
        this.panel(
          profiles[demo?.persona ?? "you"].name + " → " + destination + "\n" + KINDS[state.phrase],
          [
            action(demo ? "Share with demo friends" : "Share mark", () => {
              if (!state.spot) return;
              if (demo) {
                const shared = demo.share({
                  id: this.draftId,
                  plate: experience.currentPlateId,
                  ...state.spot,
                  phrase: state.phrase,
                  observation: null,
                });
                if (!shared) {
                  state.task = "limit";
                  return;
                }
                this.markReturn = null;
                state.browse(shared.actor);
                state.openComment(shared);
                this.replyPage = 0;
                experience.ribbon.noteMark();
                experience.mixer.play("mark");
              } else {
                experience.marks.place(state.spot.u, state.spot.v, state.phrase);
                this.startTask("explore");
              }
            }),
            spot,
            action("Change phrase", () => {
              state.task = "phrase";
            }),
            cancel,
          ],
        );
        break;
    }
  }

  private gallery(marks: DemoMark[]): void {
    const state = this.state;
    const preview = this.experience.demo!.persona === "maya";
    const visible = marks.filter((m) => preview ? m.id === state.selected : !state.filter || m.actor === state.filter);
    const selected = visible.find((m) => m.id === state.selected);
    const open = (mark: DemoMark) => {
      state.openComment(mark);
      this.replyPage = 0;
    };
    // Lay out the selected face first so another reader at the same detail
    // cannot displace it or change which comment the connector identifies.
    const ordered = selected ? [selected, ...visible.filter((m) => m !== selected)] : visible;
    const places = !!state.filter && !selected;
    const hasFilm = !preview && !!this.experience.activePlate?.walkin;
    const pose = this.pins.draw(this.sheet, ordered, state.selected, places, hasFilm, (m) => this.change(() => open(m)));
    if (!preview) {
      (Object.keys(profiles) as Actor[]).forEach((actor, index) => {
        friendButton(this.sheet, actor, friendsRailX(index + 1, hasFilm), marks.filter((m) => m.actor === actor).length, state.filter === actor, () =>
          this.change(() => {
            this.replyPage = 0;
            this.pages.delete("spots");
            if (state.filter === actor) state.browse(null);
            else state.chooseFriend(actor, marks);
          }),
        );
      });
    }
    if (selected && pose) {
      const content = this.conversation(selected);
      content.actions = content.actions.map((row) => row.map((c) => ({ ...c, run: c.run && (() => this.change(c.run!)) })));
      drawCommentCard(this.sheet, pose, content);
      return;
    }
    if (!state.filter) return;
    if (visible.length) {
      const directions = visible.map(({u, v}) => {
        const across = u < 0.36 ? "left" : u > 0.63 ? "right" : "";
        const high = v < 0.44 ? "Upper" : v > 0.64 ? "Lower" : "";
        const name = [high, across].filter(Boolean).join(" ") || "Centre";
        return name[0].toUpperCase() + name.slice(1);
      });
      const page = Math.min(this.pages.get("spots") ?? 0, Math.floor((visible.length - 1) / 3));
      const spots = visible.slice(page * 3, page * 3 + 3).map((m, i) => {
        const index = page * 3 + i, place = directions[index];
        const number = directions.slice(0, index + 1).filter((name) => name === place).length;
        const label = directions.filter((name) => name === place).length > 1 ? place + " " + number : place;
        return action(label, () => open(m));
      });
      if (visible.length > 3)
        spots.push(action("More places", () => this.pages.set("spots", (page + 1) % Math.ceil(visible.length / 3))));
      this.placeChoices(spots);
    } else {
      this.placeChoices([
        { label: "No comments here" },
        ...(state.filter === this.experience.demo!.persona ? [action("Leave a mark", () => this.beginMark())] : []),
      ]);
    }
  }
  private placeChoices(choices: Choice[], y = placesY, maxWidth = 0.225): void {
    const width = Math.min(maxWidth, (0.80 - (choices.length - 1) * 0.026) / choices.length);
    const centres = choices.map(({ label, run }, i) => {
      const x = (i - (choices.length - 1) / 2) * (width + 0.026);
      this.sheet.place({ label, run: run && (() => this.change(run)) }, x, y, width);
      return [x, y] as const;
    });
    this.sheet.guardRail(centres, 0.106);
  }

  private conversation(mark: DemoMark): CommentContent {
    const state = this.state, demo = this.experience.demo!;
    const author = profiles[mark.actor].name;
    const first = author.split(" ")[0];
    const preview = demo.persona === "maya";
    const own = mark.actor === demo.persona;
    const ownReply = mark.replies[demo.persona];
    const entries = Object.entries(mark.replies) as [Actor, number][];
    const close = action("Close", () => state.browse(state.filter));
    const back = action("Back", () => { state.task = "thought"; });
    const compose = action(ownReply === undefined ? "Reply" : "Edit reply", () => {
      state.reply = null;
      state.task = "reply";
    });
    if (state.task === "reply") {
      const cancel = action("Cancel", () => state.leave(() => state.openComment(mark)));
      if (state.reply === null) {
        const choices = replies.map((text, i) => action(text, () => { state.reply = i; }));
        return { title: preview ? "Reply as Maya" : "Reply to " + first, actions: [[choices[0], choices[1]], [choices[2], cancel]] };
      }
      const sentence = state.reply;
      return {
        title: preview ? "Maya’s draft to You" : "Your draft to " + first,
        text: replies[sentence],
        actions: [[action("Post reply", () => {
          demo.post(mark.id, sentence);
          this.replyPage = Object.keys(mark.replies).indexOf(demo.persona);
          state.endReply();
          state.task = "thread";
        }), action("Edit", () => { state.reply = null; }), cancel]],
      };
    }
    if (state.task === "thread") {
      const entry = entries[this.replyPage] ?? entries[0];
      const next = action("Next reply", () => { this.replyPage = (this.replyPage + 1) % entries.length; });
      const actions = preview ? [action("Return to You", () => this.switchPersona("you")), compose]
        : [own ? action("Back to book", () => state.leavePainting(() => this.experience.navigate("book"))) : compose, back];
      if (entries.length > 1) actions.push(next);
      return {
        title: entry ? profiles[entry[0]].name + " · Reply" : author,
        text: entry ? replies[entry[1]] : "No replies yet.",
        credit: mark.actor === "you" ? "On the mark you shared" : "On " + first + "’s comment",
        actions: [actions],
      };
    }
    const liked = mark.likes.includes(demo.persona);
    const like = { ...action((liked ? "Liked " : "Like ") + mark.likes.length, () => demo.like(mark.id, !liked)), selected: liked };
    const thread = action(entries.length + (entries.length === 1 ? " reply" : " replies"), () => {
      this.replyPage = 0;
      state.task = "thread";
    });
    const actions: CommentContent["actions"][number] = [];
    if (own) actions.push({ ...action("Preview as Maya", () => this.switchPersona("maya")), icon: entries.length ? "persona" : undefined });
    else actions.push({ ...like, icon: "like" });
    if (entries.length || !own) actions.push({ ...(entries.length ? thread : compose), icon: "reply" });
    if (!preview) actions.push({ ...close, icon: "close" });
    return {
      title: preview ? "You · Viewing as Maya" : own ? "Your comment" : author,
      text: mark.text,
      credit: mark.likes.length ? "Liked by " + mark.likes.map((a) => profiles[a].name.split(" ")[0]).join(", ") : undefined,
      actions: [actions],
    };
  }
}
