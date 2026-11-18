export type Task =
  | "explore"
  | "friends"
  | "thought"
  | "thread"
  | "reply"
  | "spot"
  | "phrase"
  | "review"
  | "observation"
  | "learn"
  | "note"
  | "read"
  | "limit";
export type Menu = "more" | "session" | "help" | "centre" | "finish" | "preview" | "reset" | "discard";

/** A menu covers the current task. Hide changes neither layer. */
export class OverlayState {
  task: Task = "explore";
  menu: Menu | null = null;
  hidden = false;
  friends = false;
  selected = "";
  spot: { u: number; v: number } | null = null;
  phrase = 0;
  observation: number | null = null;
  reply: number | null = null;
  private pending?: () => void;
  private suspendedMenu: Menu | null = null;

  get drafting(): boolean {
    return ["spot", "phrase", "observation", "review", "reply"].includes(this.task);
  }
  get held(): boolean {
    return this.task !== "explore" || this.menu !== null;
  }
  leave(run: () => void): void {
    if (!this.drafting) {
      run();
      return;
    }
    this.pending = run;
    this.suspendedMenu = this.menu;
    this.menu = "discard";
  }
  confirm(discard: boolean): void {
    const next = this.pending;
    this.pending = undefined;
    this.menu = this.suspendedMenu;
    if (discard) {
      this.clearTask();
      next?.();
    }
  }
  clearTask(): void {
    this.menu = null;
    this.task = "explore";
    this.spot = null;
    this.reply = null;
    this.observation = null;
    this.pending = undefined;
  }
}
