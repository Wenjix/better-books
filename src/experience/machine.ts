/**
 * The one state machine. It owns which state the experience is in, the timed
 * transitions between states, and which pinch targets are live.
 *
 * A target is live only while a state that lists it is current and settled.
 * While a transition runs, nothing can be pinched, so a second pinch during
 * a page turn cannot start anything.
 */

export interface Activatable {
  setEnabled(enabled: boolean): void;
}

export interface StateSpec<Id extends string> {
  /** Pinch targets that are live while this state is current and settled. */
  targets?: readonly Activatable[];
  /** Runs once the state is current. `from` is null for the first state. */
  enter?: (from: Id | null) => void;
  /** Runs when the state is being left, before any transition starts. */
  exit?: (to: Id) => void;
  /** Runs every frame while the state is current and settled. */
  update?: (dt: number) => void;
}

export interface Transition {
  /** Seconds. */
  duration: number;
  /** Called with 0 at once, then every frame, and finally with exactly 1. */
  step?: (progress: number) => void;
}

export class StateMachine<Id extends string> {
  private current: Id;
  private pending: { to: Id; transition: Transition; elapsed: number } | null = null;

  constructor(
    private readonly states: Record<Id, StateSpec<Id>>,
    initial: Id,
  ) {
    for (const id of Object.keys(states) as Id[]) this.setTargets(id, false);
    this.current = initial;
    this.setTargets(initial, true);
    states[initial].enter?.(null);
  }

  get state(): Id {
    return this.current;
  }

  get isTransitioning(): boolean {
    return this.pending !== null;
  }

  /** Where the machine rests next: the pending transition's target, or the current state. */
  get destination(): Id {
    return this.pending?.to ?? this.current;
  }

  /** Returns false, and does nothing, if a transition is running or `to` is the current state. */
  go(to: Id, transition?: Transition): boolean {
    if (this.pending || to === this.current || !(to in this.states)) return false;
    const from = this.current;
    this.states[from].exit?.(to);
    this.setTargets(from, false);
    if (!transition || transition.duration <= 0) {
      transition?.step?.(1);
      this.settle(to, from);
      return true;
    }
    this.pending = { to, transition, elapsed: 0 };
    transition.step?.(0);
    return true;
  }

  update(dt: number): void {
    const pending = this.pending;
    if (!pending) {
      this.states[this.current].update?.(dt);
      return;
    }
    pending.elapsed += dt;
    const progress = Math.min(1, pending.elapsed / pending.transition.duration);
    pending.transition.step?.(progress);
    if (progress >= 1) {
      this.pending = null;
      this.settle(pending.to, this.current);
    }
  }

  /** Leave an interrupted visit at a stable scene. A pending transition has
   * already run its exit hook, so it must never run that hook twice. */
  reset(to: Id): void {
    if (!this.pending) this.states[this.current].exit?.(to);
    this.setTargets(this.current,false);
    this.pending = null;
    this.settle(to,this.current);
  }

  private settle(to: Id, from: Id): void {
    this.current = to;
    this.setTargets(to, true);
    this.states[to].enter?.(from);
  }

  private setTargets(id: Id, enabled: boolean): void {
    for (const target of this.states[id].targets ?? []) target.setEnabled(enabled);
  }
}
