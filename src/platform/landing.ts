/**
 * The first page: a title, one line, one button. It lies over the 3D view
 * until the reader enters, and comes back when a headset session ends.
 *
 * Where there is something to pick up, the button reads "Continue" and a
 * second, quieter one offers "Start again". A browser that cannot show the
 * book gets a plain sentence in place of the button.
 */
export class Landing {
  private readonly root: HTMLElement | null;
  private readonly enter: HTMLButtonElement | null;
  private readonly again: HTMLButtonElement | null;
  private readonly status: HTMLElement | null;
  private readonly hint: HTMLElement | null;
  private isReady = false;
  private failed = false;

  constructor(private readonly doc: Document) {
    this.root = doc.getElementById("landing");
    this.enter = doc.getElementById("enter") as HTMLButtonElement | null;
    this.again = doc.getElementById("start-again") as HTMLButtonElement | null;
    this.status = doc.getElementById("landing-status");
    this.hint = doc.getElementById("hint");
  }

  get isShown(): boolean {
    return this.root !== null && !this.root.hidden;
  }

  onEnter(handler: () => void): void {
    this.enter?.addEventListener("click", handler);
  }

  onStartAgain(handler: () => void): void {
    this.again?.addEventListener("click", handler);
  }

  /** Whether there is a visit to pick up: the button then reads "Continue", with "Start again" beside it. */
  setResume(available: boolean, useHeadset: boolean): void {
    const enterLabel = useHeadset ? "Enter VR" : "Enter";
    if (this.enter) this.enter.textContent = available ? "Continue" : enterLabel;
    if (this.again) this.again.hidden = !available;
    const gesture = this.doc.getElementById("entry-gesture");
    if (gesture) gesture.hidden = available;
  }

  /** The book can be used: let the reader in. */
  ready(): void {
    if (this.failed) return;
    this.isReady = true;
    if (this.enter) this.enter.disabled = false;
    if (this.again) this.again.disabled = false;
    this.say("");
  }

  retry(message: string): void {
    this.show();
    this.say(message);
    if (this.enter) { this.enter.textContent = "Retry"; this.enter.disabled = false; }
  }

  /** One line under the button: what is happening, or what went wrong. */
  say(text: string): void {
    if (this.status) this.status.textContent = text;
  }

  /** The book cannot be shown here. Say so plainly, and offer no button that would do nothing. */
  fail(text: string): void {
    this.failed = true;
    if (this.enter) {
      this.enter.disabled = false;
      this.enter.textContent = "Retry";
      this.enter.onclick = () => location.reload();
    }
    if (this.again) this.again.hidden = true;
    this.say(text);
    this.show();
  }

  show(): void {
    if (this.root) this.root.hidden = false;
    if (this.hint) this.hint.hidden = true;
  }

  /** Into the book. `withHint` shows the one line that teaches the mouse, until the first press. */
  hide(withHint: boolean): void {
    if (!this.isReady || !this.root) return;
    this.root.hidden = true;
    if (!this.hint) return;
    this.hint.hidden = !withHint;
    if (withHint) {
      this.doc.addEventListener("pointerdown", () => (this.hint!.hidden = true), { once: true, capture: true });
    }
  }
}

/** User-Agent tokens identifying standalone XR headset browsers and WebApp runtimes (Meta Quest and PICO). */
export const HEADSET_USER_AGENT = /OculusBrowser|\bQuest\b|PicoBrowser|PicoWebApp|PicoXR|\bPICO\b/i;

export function isHeadsetUserAgent(userAgent: string): boolean {
  return HEADSET_USER_AGENT.test(userAgent);
}

/** Whether this browser can start a headset session. */
export async function headsetOnOffer(): Promise<boolean> {
  try {
    return (await navigator.xr?.isSessionSupported("immersive-vr")) ?? false;
  } catch {
    return false;
  }
}

/** Whether this browser can draw the book at all. */
export function canDraw(doc: Document): boolean {
  try {
    return doc.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
}

export const UNSUPPORTED = "This browser cannot show the book. Open this page in a current desktop browser, or in the browser of a headset.";
