import type { Actor } from "../social/fixtures.js";
import type { DemoMark } from "../social/store.js";

export type Task =
  | "explore"
  | "friends"
  | "thought"
  | "thread"
  | "reply"
  | "spot"
  | "phrase"
  | "review"
  | "learn"
  | "note"
  | "read"
  | "limit";
export type Menu = "more" | "session" | "rooms" | "help" | "centre" | "finish" | "discard";

/** A menu covers the current task. Hide changes neither layer. */
export class OverlayState {
  task: Task = "explore";
  menu: Menu | null = null;
  hidden = false;
  filter: Actor | null = null;
  selected = "";
  spot: { u: number; v: number } | null = null;
  phrase = 0;
  reply: number | null = null;
  private replyDrafts = new Map<string, number | null>();
  private viewer: Actor = "you";
  private pending?: () => void;
  /** The pending way out leaves the painting, and with it every parked reply. */
  private pendingLeavesPainting = false;
  private suspendedMenu: Menu | null = null;

  get drafting(): boolean {
    return ["spot", "phrase", "review", "reply"].includes(this.task);
  }
  get held(): boolean {
    return this.task !== "explore" || this.menu !== null;
  }
  /** A reply begun and put away with its comment, with a sentence chosen. */
  get parkedReply(): boolean {
    for (const sentence of this.replyDrafts.values()) if (sentence !== null) return true;
    return false;
  }
  get inGallery(): boolean {
    return ["friends", "thought", "thread", "reply"].includes(this.task);
  }
  private get replyKey(): string {
    return this.viewer + "/" + this.selected;
  }
  private parkReply(): void {
    if (this.task === "reply") this.replyDrafts.set(this.replyKey, this.reply);
  }
  browse(filter: Actor | null): void {
    this.parkReply();
    this.clearTask();
    this.filter = filter;
    this.selected = "";
    this.task = "friends";
  }
  chooseFriend(actor: Actor, marks: DemoMark[]): void {
    const spots = marks.filter((mark) => mark.actor === actor);
    this.browse(actor);
    if (spots.length === 1) this.openComment(spots[0]);
  }
  openComment(mark: DemoMark): void {
    this.parkReply();
    this.clearTask();
    this.selected = mark.id;
    this.task = this.replyDrafts.has(this.replyKey) ? "reply" : "thought";
    this.reply = this.replyDrafts.get(this.replyKey) ?? null;
  }
  endReply(): void {
    this.replyDrafts.delete(this.replyKey);
    this.reply = null;
  }
  resetGallery(viewer: Actor): void {
    this.replyDrafts.clear();
    this.viewer = viewer;
    this.filter = null;
    this.selected = "";
  }
  browseAs(viewer: Actor, filter: Actor | null): void {
    this.browse(filter);
    this.viewer = viewer;
  }
  /** Leave the current draft, asking first if there is one. */
  leave(run: () => void): void {
    this.ask(run, this.drafting, false);
  }
  /** Leave the painting. The replies parked in it go too, so a parked reply also asks first. */
  leavePainting(run: () => void): void {
    this.ask(run, this.drafting || this.parkedReply, true);
  }
  private ask(run: () => void, losing: boolean, painting: boolean): void {
    if (!losing) {
      run();
      return;
    }
    this.pending = run;
    this.pendingLeavesPainting = painting;
    this.suspendedMenu = this.menu;
    this.menu = "discard";
  }
  confirm(discard: boolean): void {
    const next = this.pending;
    const painting = this.pendingLeavesPainting;
    this.pending = undefined;
    this.pendingLeavesPainting = false;
    this.menu = this.suspendedMenu;
    if (discard) {
      if (this.task === "reply") this.endReply();
      if (painting) this.replyDrafts.clear();
      this.clearTask();
      next?.();
    }
  }
  clearTask(): void {
    this.menu = null;
    this.task = "explore";
    this.spot = null;
    this.reply = null;
    this.pending = undefined;
  }
}
