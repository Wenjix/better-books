import { Group, type Object3D } from "three";
import type { Experience } from "../experience/experience.js";
import type { Note } from "../content/rules.js";
import { KINDS } from "../marks/model.js";
import { profiles, observations, replies, type Actor } from "../social/fixtures.js";
import type { DemoMark } from "../social/store.js";
import { HandLesson } from "./handLesson.js";
import { PaintingPins } from "./paintingPins.js";
import { cycles } from "../platform/handInput.js";
import { setPinchScope } from "../platform/pinch.js";
import { action, rows, Sheet, type Choice } from "./sheet.js";
import { OverlayState, type Menu } from "./overlayState.js";
import { friendButton } from "./galleryPortraits.js";
import { drawCommentCard, type CommentContent } from "./commentCard.js";
import { friendsY, paintingTool, placesY, toolPitch, toolY, type ToolIcon } from "./paintingTools.js";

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
  private readonly pins: PaintingPins;
  private draftId = "";
  private note: Note | null = null;
  private markReturn: { filter: Actor | null; selected: string } | null = null;
  private replyPage = 0;
  private hint = false;
  private readyGate = false;
  private usedMenu = false;
  private missing = 0;
  private pages = new Map<string, number>();

  constructor(
    private readonly experience: Experience,
    demo: boolean,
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
    this.readyGate = returning;
    this.resetPainting();
    this.state.menu = null;
    if (returning) this.experience.frameMenu(true);
    this.refresh();
  }

  private menu(name: Menu | null): void {
    this.state.menu = name;
    this.experience.frameMenu(name !== null || this.readyGate);
    if (name) for (const key of this.pages.keys()) if (key.startsWith(name + "/")) this.pages.delete(key);
  }
  refresh(): void {
    this.signature = "";
    this.update(0);
  }
  toggleOverlays(): void {
    this.change(() => { this.state.hidden = !this.state.hidden; });
  }

  update(dt: number): void {
    const experience = this.experience,
      state = this.state;
    const ready = !experience.inXR || cycles.ready;
    this.missing = ready ? 0 : this.missing + dt;
    const needsHand =
      !ready && (this.readyGate || experience.machine.state === "book" || (state.held && this.missing > 1.5));
    const teach =
      !this.readyGate &&
      !state.menu &&
      experience.machine.state === "book" &&
      !experience.machine.isTransitioning &&
      !needsHand;
    this.lesson.update(
      experience.watched && (teach || state.menu === "help") && !(experience.machine.state === "inside" && state.hidden),
      dt,
      state.menu === "help",
    );
    const signature = [
      experience.watched,
      experience.machine.state,
      experience.machine.destination,
      experience.machine.isTransitioning,
      state.task,
      state.hidden,
      state.menu,
      this.readyGate,
      needsHand,
      experience.currentPlateId,
      experience.clipAvailable,
      experience.nextPlate,
      !!experience.relief,
      experience.book.plateMissing,
    ].join("|");
    if (signature === this.signature) return;
    this.signature = signature;
    experience.setUIHold(state.held || this.readyGate || (!ready && experience.machine.state === "book"));
    this.sheet.clear();
    this.hint = needsHand && !!state.held;
    this.root.visible = experience.watched;
    const inside = experience.machine.state === "inside" && !experience.machine.isTransitioning;
    const hidden = inside && state.hidden && !this.readyGate;
    const exposed = experience.watched && !this.readyGate && !hidden && !state.menu;
    const painting = exposed && inside && state.task === "explore";
    const rings = exposed && inside && state.task === "learn";
    experience.notes.root.visible = rings;
    experience.ribbon.root.visible = painting;
    experience.marks.root.visible = painting && !experience.demo;
    experience.plaque.root.visible = painting || experience.inClip;
    experience.book.setCloseHint(painting);
    setPinchScope(
      (o) =>
        experience.watched &&
        (under(o, this.root) ||
          (exposed &&
            (!inside || (painting && !under(o, experience.notes.root)) || (rings && under(o, experience.notes.root))))),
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
      const label = state.task === "explore" && !state.menu ? "Painting tools" : "Show overlays";
      paintingTool(this.sheet, "tools", label, () => this.toggleOverlays(), 0, toolY);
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
    else if (experience.inClip)
      this.panel("Seated world preview · 10 seconds", [
        action("Return to painting", () => experience.navigate("painting")),
      ]);
    else if (experience.machine.state === "book" && !experience.machine.isTransitioning) {
      const instruction = this.sheet.tile(
        {
          label: needsHand
            ? "Bring either hand into view."
            : "Point at the glowing page. Pinch thumb and finger. Release to choose again. Either hand.",
        },
        -0.084,
        0.19,
        0.55,
        0.21,
      );
      instruction.pointerEventsOrder = 0;
    } else if (experience.machine.state === "page" && !experience.machine.isTransitioning) {
      if (experience.book.plateMissing) this.row(rows[0], [action("Retry painting", () => experience.retryPlate())]);
      else if (experience.relief)
        this.sheet.tile(action("Open painting", () => experience.liftPlate()), 0.28, -0.068, 0.34, 0.108);
    }
    if (inside && !this.readyGate) this.paintingDock();
    else if (!state.menu)
      this.sheet.menuLauncher(
        () =>
          this.change(() => {
            this.usedMenu = true;
            this.menu(inside && !this.readyGate ? "more" : "session");
          }),
        teach && !this.usedMenu,
        !this.readyGate && (experience.machine.state === "book" || experience.machine.state === "page"),
      );
    else if (state.menu === "more" || state.menu === "session")
      this.sheet.resume(() => this.change(() => this.menu(null)));
    if (this.hint && !this.readyGate) {
      this.sheet.tile({ label: "Bring either hand into view" }, 0, 0.405, 0.49, 0.055);
    }
  }

  private paintingDock(): void {
    const state = this.state;
    const menu = () => this.change(() => this.menu("more"));
    const hide = () => this.toggleOverlays();
    if (!state.menu && state.inGallery) {
      paintingTool(this.sheet, "menu", "Menu", menu, -2.5 * toolPitch, friendsY);
      paintingTool(this.sheet, "close", "Hide overlays", hide, 2.5 * toolPitch, friendsY, "Hide controls");
      if (this.experience.demo?.persona === "maya")
        paintingTool(this.sheet, "persona", "Return to You", () => this.change(() => state.leave(() => this.switchPersona("you"))),
          0, -0.404, "Maya · Return to You");
      return;
    }
    const tools: [ToolIcon, string, () => void][] = [];
    if (!state.menu) {
      if (state.task === "explore") {
        if (this.experience.demo) tools.push(["friends", "Friends", () => this.change(() => state.browse(null))]);
        tools.push(["add", "Leave a mark", () => this.change(() => this.beginMark())]);
      }
      tools.push(["menu", "Menu", menu]);
    } else if (state.menu === "more" || state.menu === "session") {
      tools.push(["back", "Resume", () => this.change(() => this.menu(null))]);
    }
    tools.push(["close", "Hide overlays", hide]);
    tools.forEach(([icon, label, run], i) => {
      paintingTool(this.sheet, icon, label, run, (i - (tools.length - 1) / 2) * toolPitch, toolY,
        icon === "close" ? "Hide controls" : label);
    });
  }

  resetPainting(): void {
    const menu = this.state.menu;
    this.state.clearTask();
    this.state.menu = menu;
    this.state.resetGallery(this.experience.demo?.persona ?? "you");
    this.markReturn = null;
    this.state.hidden = this.experience.machine.state === "inside" && !menu && !this.readyGate;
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
      case "more":
        this.panel("Painting", [
          action("Session", () => this.menu("session")),
          ...(state.inGallery ? [
            action("All friends", () => state.browse(null)),
            action("Leave a mark", () => state.leave(() => this.beginMark())),
            action("Hide friends", () => { state.browse(null); this.startTask("explore"); }),
          ] : []),
          ...(experience.activePlate?.notes.length && state.task !== "learn"
            ? [action("Learn", () => state.leave(() => this.startTask("learn")))]
            : []),
          ...(experience.passage && state.task !== "read"
            ? [action("Read & explore", () => state.leave(() => this.startTask("read")))]
            : []),
          ...(experience.demo
            ? [action("Demo preview", () => this.menu("preview"))]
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
                  state.leave(() => {
                    this.startTask("explore");
                    experience.followLink(experience.nextPlate!);
                  }),
                ),
              ]
            : []),
          action("Back to book", () => state.leave(() => experience.navigate("book"))),
        ]);
        break;
      case "preview":
        this.panel("Demo friends · fictional profiles. Activity stays on this device.", [
          ...(experience.demo?.persona === "you"
            ? [action("Preview as Maya", () => state.leave(() => this.switchPersona("maya")))]
            : [action("Return to You", () => state.leave(() => this.switchPersona("you")))]),
          ...(experience.demo?.canReset ? [action("Reset demo activity", () => this.menu("reset"))] : []),
          action("Back", () => this.menu("more")),
        ]);
        break;
      case "reset":
        this.panel("Remove local marks and responses and restore the demo examples?", [
          action("Reset demo activity", () =>
            state.leave(() => {
              experience.demo?.reset();
              state.resetGallery("you");
              this.markReturn = null;
              this.startTask("explore");
            }),
          ),
          action("Cancel", () => this.menu("preview")),
        ]);
        break;
      case "session": {
        const machine = experience.machine;
        const reading = !this.readyGate && !machine.isTransitioning && machine.state === "page";
        this.panel("Session", [
          ...(reading && experience.relief && !experience.book.plateMissing
            ? [
                action("Open painting", () => {
                  this.menu(null);
                  experience.liftPlate();
                }),
              ]
            : []),
          action("Help", () => this.menu("help")),
          action("Centre view", () => this.menu("centre")),
          action("Finish", () => this.menu("finish")),
          ...(experience.inClip ? [action("Return to painting", () => experience.navigate("painting"))] : []),
          ...(!this.readyGate && !experience.inClip && machine.destination !== "page" && machine.destination !== "book"
            ? [action("Back to book", () => state.leave(() => experience.navigate("book")))]
            : []),
        ]);
        break;
      }
      case "help":
        this.panel("Point and pinch with either hand. In the painting, pinch an unmarked detail to show or hide tools." +
          (experience.demo ? " Choose the people icon for Friends." : ""), [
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
          action("Finish", () => state.leave(() => experience.finish())),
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
    demo.persona = persona;
    this.markReturn = null;
    this.state.browseAs(persona, persona === "you" && selected ? selected.actor : null);
    if (persona === "you" && selected) this.state.openComment(selected);
    this.replyPage = 0;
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
        this.sheet.tile({ label: "Point at a painted detail and pinch to place your mark." }, 0, 0.27, 0.64, 0.17);
        this.row(rows[2], [cancel]);
        break;
      case "phrase":
        this.row(0.263, [spot, cancel]);
        for (let i = 0; i < KINDS.length; i += 2) {
          this.row(
            rows[i / 2],
            KINDS.slice(i, i + 2).map((label, n) =>
              action(label, () => {
                state.phrase = i + n;
                state.task = demo ? "observation" : "review";
              }),
            ),
          );
        }
        break;
      case "observation":
        this.panel(KINDS[state.phrase] + " · Add an observation?", [
          ...observations.map((label, i) =>
            action(label, () => {
              state.observation = i;
              state.task = "review";
            }),
          ),
          action("Skip", () => {
            state.observation = null;
            state.task = "review";
          }),
          spot,
          cancel,
        ]);
        break;
      case "review":
        this.panel(
          [
            profiles[demo?.persona ?? "you"].name + " → " + destination,
            KINDS[state.phrase],
            state.observation === null ? "" : observations[state.observation],
          ]
            .filter(Boolean)
            .join("\n"),
          [
            action(demo ? "Share with demo friends" : "Share mark", () => {
              if (!state.spot) return;
              if (demo) {
                const shared = demo.share({
                  id: this.draftId,
                  plate: experience.currentPlateId,
                  ...state.spot,
                  phrase: state.phrase,
                  observation: state.observation,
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
    const visible = state.filter ? marks.filter((m) => m.actor === state.filter) : marks;
    const selected = visible.find((m) => m.id === state.selected);
    const open = (mark: DemoMark) => {
      state.openComment(mark);
      this.replyPage = 0;
    };
    // Lay out the selected face first so another reader at the same detail
    // cannot displace it or change which comment the connector identifies.
    const ordered = selected ? [selected, ...visible.filter((m) => m !== selected)] : visible;
    const places = !!state.filter && !selected;
    const pose = this.pins.draw(this.sheet, ordered, state.selected, places, (m) => this.change(() => open(m)));
    (Object.keys(profiles) as Actor[]).forEach((actor, index) => {
      friendButton(this.sheet, actor, index, marks.filter((m) => m.actor === actor).length, state.filter === actor, () =>
        this.change(() => {
          this.replyPage = 0;
          this.pages.delete("spots");
          if (state.filter === actor) state.browse(null);
          else state.chooseFriend(actor, marks);
        }),
      );
    });
    if (selected && pose) {
      const content = this.conversation(selected);
      content.actions = content.actions.map((row) => row.map((c) => ({ ...c, run: c.run && (() => this.change(c.run!)) })));
      drawCommentCard(this.sheet, pose, content);
      return;
    }
    const all = action("All friends", () => state.browse(null));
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
      const more = visible.length > 3
        ? action("More places", () => this.pages.set("spots", (page + 1) % Math.ceil(visible.length / 3)))
        : all;
      this.placeChoices([...spots, more]);
    } else {
      this.placeChoices([
        { label: "No comments here" },
        ...(state.filter === this.experience.demo!.persona ? [action("Leave a mark", () => this.beginMark())] : []),
        all,
      ]);
    }
  }
  private placeChoices(choices: Choice[]): void {
    const width = Math.min(0.225, (0.80 - (choices.length - 1) * 0.026) / choices.length);
    choices.forEach(({ label, run }, i) => {
      const x = (i - (choices.length - 1) / 2) * (width + 0.026);
      this.sheet.place({ label, run: run && (() => this.change(run)) }, x, placesY, width);
    });
  }

  private conversation(mark: DemoMark): CommentContent {
    const state = this.state, demo = this.experience.demo!;
    const author = profiles[mark.actor].name;
    const first = author.split(" ")[0];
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
        return { title: "Reply to " + first, actions: [[choices[0], choices[1]], [choices[2], cancel]] };
      }
      const sentence = state.reply;
      return {
        title: "Your draft to " + first,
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
      return {
        title: entry ? profiles[entry[0]].name + " · Reply" : author,
        text: entry ? replies[entry[1]] : "No replies yet.",
        credit: "On " + first + "’s comment",
        actions: [[compose, ...(entries.length > 1 ? [next] : []), back]],
      };
    }
    const liked = mark.likes.includes(demo.persona);
    const like = { ...action((liked ? "Liked " : "Like ") + mark.likes.length, () => demo.like(mark.id, !liked)), selected: liked };
    const thread = action(entries.length + (entries.length === 1 ? " reply" : " replies"), () => {
      this.replyPage = 0;
      state.task = "thread";
    });
    return {
      title: author,
      text: mark.text,
      credit: mark.likes.length ? "Liked by " + mark.likes.map((a) => profiles[a].name.split(" ")[0]).join(", ") : undefined,
      actions: [[{ ...like, icon: "like", count: mark.likes.length },
        { ...(entries.length ? thread : compose), icon: "reply", count: entries.length || undefined },
        { ...close, icon: "close" }]],
    };
  }
}
