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
  private onlyOwn = false;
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
    this.pins = new PaintingPins((u, v) =>
      this.change(() => {
        this.state.spot = { u, v };
        this.state.task = "phrase";
      }),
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

  update(dt: number): void {
    const experience = this.experience,
      state = this.state;
    this.sheet.animate(dt);
    this.pins.animate(dt);
    const ready = !experience.inXR || cycles.ready;
    // Counted only while the reader is there, a frame at a time: time away is not time spent without a hand.
    this.missing = ready || !experience.watched ? 0 : this.missing + Math.min(dt, 0.1);
    // Something waits on a hand: a choice that is open, or the story held since the reader came back.
    const waiting = state.held || experience.awaitingHand;
    const needsHand = !ready && (this.readyGate || experience.machine.state === "book" || (waiting && this.missing > 1.5));
    const teach =
      !this.readyGate &&
      !state.menu &&
      experience.machine.state === "book" &&
      !experience.machine.isTransitioning &&
      !needsHand;
    this.lesson.update(
      experience.watched && (teach || state.menu === "help") && !state.hidden,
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
    this.hint = needsHand && waiting;
    this.root.visible = experience.watched;
    const inside = experience.machine.state === "inside" && !experience.machine.isTransitioning;
    const exposed = experience.watched && !this.readyGate && !state.hidden && !state.menu;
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
    this.pins.update(
      experience.relief,
      exposed && inside && state.task === "spot",
      exposed && inside && state.drafting ? state.spot : null,
    );
    if (!experience.watched) return;
    if (inside && state.hidden) {
      this.sheet.row(rows[1], [
        action("Show overlays", () =>
          this.change(() => {
            state.hidden = false;
          }),
        ),
      ]);
      // Hidden is not silent. If the story has waited for a hand since the reader came back, it says so
      // here too; Show overlays stays the one thing that can be chosen. A hand resting out of view while
      // a draft waits behind the hidden view asks for nothing.
      if (needsHand && experience.awaitingHand) this.handHint();
      return;
    }
    if (
      exposed &&
      inside &&
      state.friends &&
      ["explore", "thought", "friends"].includes(state.task) &&
      experience.demo
    ) {
      const marks = experience.demo.list(experience.currentPlateId);
      const selected = marks.find((m) => m.id === state.selected);
      const peers = marks.filter((m) => m !== selected);
      this.pins.draw(this.sheet, selected ? [selected, ...peers.slice(0, 3)] : peers.slice(0, 3), (m) =>
        this.change(() => this.thought(m)),
      );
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
      // The instruction has said it: no second line with the same words.
      if (needsHand) this.hint = false;
    } else if (experience.machine.state === "page" && !experience.machine.isTransitioning) {
      if (experience.book.plateMissing) this.row(rows[0], [action("Retry painting", () => experience.retryPlate())]);
      else if (experience.relief)
        this.sheet.tile(action("Open painting", () => experience.liftPlate()), 0.28, -0.068, 0.34, 0.108);
    }
    const footer: Choice[] = [];
    if (inside && experience.demo?.persona === "maya" && !this.readyGate)
      footer.push(action("Return to You", () => state.leave(() => this.switchPersona("you"))));
    // The book is up at reading height: what would lie across its pages sits above it instead.
    const atBook = !this.readyGate && (experience.machine.state === "book" || experience.machine.state === "page");
    if (!state.menu)
      this.sheet.menuLauncher(
        () =>
          this.change(() => {
            this.usedMenu = true;
            this.menu(inside && !this.readyGate ? "more" : "session");
          }),
        teach && !this.usedMenu,
        atBook,
      );
    else if (state.menu === "more" || state.menu === "session")
      this.sheet.resume(() => this.change(() => this.menu(null)), atBook);
    if (inside && !this.readyGate)
      footer.push(
        action("Hide overlays", () => {
          state.hidden = true;
        }),
      );
    if (this.hint && !this.readyGate) {
      this.handHint();
    } else if (inside && experience.demo?.persona === "maya" && !this.readyGate) {
      this.sheet.tile({ label: "Previewing as Maya · Demo" }, 0, 0.416, 0.47, 0.065);
    }
    this.sheet.dockActions(footer.map((c) => ({ ...c, run: () => this.change(c.run!) })));
  }

  /** One quiet line at the top of the forward area. It takes no pinch. */
  private handHint(): void {
    this.sheet.tile({ label: "Bring either hand into view" }, 0, 0.405, 0.49, 0.055);
  }

  resetPainting(): void {
    // A note left open when the visit was finished must not stay open behind the fresh painting:
    // it would keep the ribbon and the other rings put away with nothing on show to close.
    this.experience.notes.closeNote();
    const menu = this.state.menu;
    this.state.clearTask();
    this.state.menu = menu;
    this.state.friends = false;
    this.state.selected = "";
    this.state.hidden = false;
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
      this.state.friends = false;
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
          ...(experience.activePlate?.notes.length && state.task !== "learn"
            ? [action("Learn", () => state.leave(() => this.startTask("learn")))]
            : []),
          ...(experience.passage && state.task !== "read"
            ? [action("Read & explore", () => state.leave(() => this.startTask("read")))]
            : []),
          ...(experience.demo && (experience.demo.persona === "you" || experience.demo.canReset)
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
            : []),
          ...(experience.demo?.canReset ? [action("Reset demo activity", () => this.menu("reset"))] : []),
          action("Back", () => this.menu("more")),
        ]);
        break;
      case "reset":
        this.panel("Remove local marks and responses and restore the demo examples?", [
          action("Reset demo activity", () =>
            state.leave(() => {
              experience.demo?.reset();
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
        this.panel("Point and pinch with either hand. Release between choices. The small hand icon opens Menu.", [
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
  private thought(mark: DemoMark): void {
    this.startTask("thought");
    this.state.friends = true;
    this.state.selected = mark.id;
    this.replyPage = 0;
  }
  private switchPersona(persona: "you" | "maya"): void {
    const demo = this.experience.demo!;
    demo.persona = persona;
    this.onlyOwn = false;
    const selected = demo.list(this.experience.currentPlateId).find((m) => m.id === this.state.selected);
    if (persona === "you" && selected) this.thought(selected);
    else {
      this.startTask("friends");
      this.state.friends = true;
    }
  }
  private painting(): void {
    const experience = this.experience,
      state = this.state,
      demo = experience.demo,
      plate = experience.activePlate;
    const marks = demo?.list(experience.currentPlateId) ?? [];
    const mark = marks.find((m) => m.id === state.selected);
    const close = action("Close", () => this.startTask("explore"));
    const cancel = action("Cancel", () => state.leave(() => this.startTask("explore")));
    const spot = action("Choose another spot", () => {
      state.spot = null;
      state.task = "spot";
    });
    const destination = demo ? "demo friends" : "this painting";
    const status = demo?.status;
    switch (state.task) {
      case "explore": {
        const buttons = [
          ...(demo && marks.length
            ? [
                action("Friends", () => {
                  state.friends = true;
                  this.onlyOwn = false;
                  state.task = "friends";
                }),
              ]
            : []),
          action("Leave a mark", () => {
            this.draftId = crypto.randomUUID();
            state.phrase = 0;
            this.startTask(
              (demo ? demo.canShare(experience.currentPlateId) : experience.marks.canMark) ? "spot" : "limit",
            );
          }),
        ];
        this.row(rows[2], buttons);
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
      case "friends": {
        const visible = this.onlyOwn ? marks.filter((m) => m.actor === demo?.persona) : marks;
        this.panel("Demo friends · fictional profiles", [
          ...visible.map((m) => ({
            ...action(
              profiles[m.actor].name +
                (marks.filter((other) => other.actor === m.actor).length > 1
                  ? " · " + (marks.filter((other) => other.actor === m.actor).indexOf(m) + 1)
                  : ""),
              () => this.thought(m),
            ),
            portrait: profiles[m.actor].portrait,
          })),
          close,
        ]);
        break;
      }
      case "thought":
      case "thread":
      case "reply":
        if (demo && mark) this.conversation(mark);
        break;
      case "limit":
        this.panel("You have three marks in this painting.", [
          ...(demo
            ? [
                action("View your marks", () => {
                  this.onlyOwn = true;
                  state.friends = true;
                  state.task = "friends";
                }),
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
                this.thought(shared);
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

  private conversation(mark: DemoMark): void {
    const experience = this.experience,
      state = this.state,
      demo = experience.demo!;
    const profile = profiles[mark.actor],
      who = profiles[demo.persona].name;
    const close = action("Close", () => state.clearTask());
    const edit = mark.replies[demo.persona] !== undefined;
    const entries = Object.entries(mark.replies) as [Actor, number][];
    if (state.task === "thought") {
      const liked = mark.likes.includes(demo.persona);
      const others = demo.list(experience.currentPlateId).filter((m) => m.actor === mark.actor);
      const index = others.indexOf(mark);
      this.sheet.tile({ label: profile.name + "\n" + mark.text, portrait: profile.portrait }, 0, 0.231, 0.75, 0.201);
      const names = mark.likes.map((a) => profiles[a].name.split(" ")[0]);
      this.sheet.tile(
        {
          label: names.length ? "Liked by " + names.join(", ") : "No likes yet",
          faces: mark.likes.map((a) => profiles[a].portrait),
        },
        0,
        0.081,
        0.75,
        0.075,
      );
      this.row(rows[1], [
        {
          ...action((liked ? "👍 Liked" : "👍 Like") + " · " + mark.likes.length, () => demo.like(mark.id, !liked)),
          selected: liked,
        },
        action("Replies · " + entries.length, () => {
          state.task = "thread";
        }),
        close,
      ]);
      this.row(rows[2], [
        ...(index > 0 ? [action("Previous mark", () => this.thought(others[index - 1]))] : []),
        ...(index + 1 < others.length ? [action("Next mark", () => this.thought(others[index + 1]))] : []),
      ]);
    } else if (state.task === "thread") {
      const item = entries[this.replyPage];
      this.panel(
        profile.name + " · Replies\n" + (item ? profiles[item[0]].name + " · " + replies[item[1]] : "No replies yet."),
        [
          action(edit ? "Change your reply" : "Add a reply", () => {
            state.reply = mark.replies[demo.persona] ?? null;
            state.task = "reply";
          }),
          action("Back to thought", () => {
            state.task = "thought";
          }),
          ...(this.replyPage > 0
            ? [
                action("Previous reply", () => {
                  this.replyPage--;
                }),
              ]
            : []),
          ...(this.replyPage + 1 < entries.length
            ? [
                action("Next reply", () => {
                  this.replyPage++;
                }),
              ]
            : []),
        ],
        profile.portrait,
      );
    } else {
      this.panel(who + " → " + profile.name + "\n" + mark.text, [
        ...replies.map((label, i) => ({
          ...action(label, () => {
            state.reply = i;
          }),
          selected: state.reply === i,
        })),
        {
          label: "Post reply",
          run:
            state.reply === null
              ? undefined
              : () => {
                  demo.post(mark.id, state.reply!);
                  this.replyPage = Object.keys(mark.replies).indexOf(demo.persona);
                  state.reply = null;
                  state.task = "thread";
                },
        },
        action("Cancel", () =>
          state.leave(() => {
            state.task = "thread";
          }),
        ),
      ]);
    }
  }
}
