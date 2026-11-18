import type { Camera, Vector3 } from "three";
import { faultOn } from "../dev/faults.js";
import { problems } from "../platform/problems.js";
import { TUNABLES } from "../tunables.js";
import { busGains, nextGunDelay } from "./gains.js";
import { AMBIENT, SAMPLE_FOR, Samples } from "./samples.js";
import { type InterfaceSound, playGun, playInterface, startWind } from "./synth.js";

/**
 * All sound goes through here: three buses (narration, ambient, interface)
 * under one master.
 *
 * Nothing exists until the reader's first gesture. Browsers refuse audio
 * before one, and creating the audio context early only earns a console
 * warning, so `unlock` builds the whole graph the first time it is called
 * from a gesture. Before that, every method here quietly does nothing.
 *
 * When nobody is present the context is suspended, which silences
 * everything at once.
 *
 * The bed, the guns and the interface sounds are recorded files (samples.ts),
 * fetched in the background once the graph exists. Each takes over from its
 * synthesised stand-in (synth.ts) when it has arrived; one that never arrives
 * leaves the stand-in in place. Nothing here waits for a file.
 */
export class Mixer {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private narration!: GainNode;
  private narrationFade!: GainNode;
  private ambient!: GainNode;
  private ui!: GainNode;
  private narrationElement: HTMLAudioElement | null = null;
  private narrationWired = false;
  /** Clips spoken inside plates. Each joins the narration bus once. */
  private readonly voices = new Set<HTMLAudioElement>();
  private readonly wiredVoices = new WeakSet<HTMLAudioElement>();
  private wind: { stop(): void } | null = null;
  /** The synthesised wind plays through this, so it can give way to the recorded bed. */
  private windOut!: GainNode;
  private samples: Samples | null = null;
  private bedStarted = false;
  private present = true;
  private ctxOps: Promise<void> = Promise.resolve();
  private gunTimer = 4;
  private readonly silent: boolean;
  private emitters: Vector3[] = [];

  /** `silent` is for a device, or a test, with no audio at all: nothing is ever built and every call is a no-op. */
  constructor(options: { silent?: boolean } = {}) {
    this.silent = options.silent ?? false;
    if (this.silent) return;
    // Any real gesture on the page is enough to start.
    for (const type of ["pointerdown", "keydown", "touchend"]) {
      window.addEventListener(type, this.unlock, { capture: true, passive: true });
    }
  }

  /** The audio context's state, or "none" before the first gesture. For checks and the debug panel. */
  get state(): AudioContextState | "none" {
    return this.ctx?.state ?? "none";
  }

  /** Call from a user gesture, or soon after one. Safe to call again and again. */
  readonly unlock = (): void => {
    if (this.silent) return;
    if (!this.ctx) {
      const Context = window.AudioContext;
      if (!Context) return;
      try {
        this.build(new Context());
      } catch {
        return; // No audio on this device: the experience carries on silent.
      }
    }
    if (this.present && this.ctx?.state === "suspended") void this.ctx.resume().catch(() => {});
  };

  /** Route the narration clip through the narration bus. */
  attachNarration(element: HTMLAudioElement): void {
    this.narrationElement = element;
    this.wireNarration();
  }

  /** Route a plate's own clip through the narration bus too. Safe to call again with the same clip. */
  attachVoice(element: HTMLAudioElement): void {
    this.voices.add(element);
    this.wireNarration();
  }

  /** Where the distant guns can sound from: world positions inside the canvas. */
  setEmitters(positions: Vector3[]): void {
    this.emitters = positions;
  }

  /** The reader left or came back. Leaving silences everything. */
  setPresent(present: boolean): void {
    this.present = present;
    const ctx = this.ctx;
    if (!ctx) return;
    // Suspend and resume return promises: queue them, so a quick leave and
    // return cannot settle with the context in the wrong state.
    this.ctxOps = this.ctxOps.then(async () => {
      if (present !== this.present || present === (ctx.state === "running")) return;
      try {
        if (present) await ctx.resume();
        else await ctx.suspend();
      } catch {
        // The context is closing; there is nothing to bring back.
      }
    });
  }

  play(sound: InterfaceSound): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state === "running") {
      this.sound(ctx, sound);
      return;
    }
    // The first gesture is still bringing the context up: sound when it does,
    // so the pinch tick and the action it announces are not dropped. Never while
    // the reader is away: a resume then would wake the silent bed.
    if (!this.present) return;
    void ctx
      .resume()
      .then(() => {
        if (this.present && ctx.state === "running") this.sound(ctx, sound);
      })
      .catch(() => {});
  }

  /** Bring the narration back in from silence over `seconds`: see narrationFadeSeconds for how long, and why. */
  fadeNarrationIn(seconds = 0.5): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const gain = this.narrationFade.gain;
    gain.cancelScheduledValues(ctx.currentTime);
    gain.setValueAtTime(0, ctx.currentTime);
    gain.linearRampToValueAtTime(1, ctx.currentTime + seconds);
  }

  /** Call every frame the reader is present. */
  update(dt: number, scene: { open: number; narrating: boolean; held?: boolean }, camera: Camera): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const t = TUNABLES;
    const levels = busGains({
      open: scene.open,
      narrating: scene.narrating,
      gains: { narration: t.gainNarration, ambient: t.gainAmbient, interface: t.gainInterface },
    });
    const now = ctx.currentTime;
    this.master.gain.setTargetAtTime(t.gainMaster, now, 0.05);
    this.narration.gain.setTargetAtTime(levels.narration, now, 0.05);
    this.ambient.gain.setTargetAtTime(scene.held ? 0 : levels.ambient, now, 0.25);
    this.ui.gain.setTargetAtTime(levels.interface, now, 0.05);

    // The ears follow the head, so the guns stay where they are in the room.
    const e = camera.matrixWorld.elements;
    const listener = ctx.listener;
    if (listener.positionX) {
      listener.positionX.value = e[12];
      listener.positionY.value = e[13];
      listener.positionZ.value = e[14];
      listener.forwardX.value = -e[8];
      listener.forwardY.value = -e[9];
      listener.forwardZ.value = -e[10];
      listener.upX.value = e[4];
      listener.upY.value = e[5];
      listener.upZ.value = e[6];
    }

    // Distant guns, at uneven intervals, once the plate is well open.
    if (!scene.held && scene.open > 0.6 && this.emitters.length > 0) {
      this.gunTimer -= dt;
      if (this.gunTimer <= 0) {
        this.gunTimer = nextGunDelay(Math.random, t.gunMinSeconds, t.gunMaxSeconds);
        this.gun(this.emitters[Math.floor(Math.random() * this.emitters.length)]);
      }
    }
  }

  private build(ctx: AudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.narration = ctx.createGain();
    this.narrationFade = ctx.createGain();
    this.ambient = ctx.createGain();
    this.ui = ctx.createGain();
    this.ambient.gain.value = 0;
    this.narrationFade.connect(this.narration);
    for (const bus of [this.narration, this.ambient, this.ui]) bus.connect(this.master);
    this.master.connect(ctx.destination);
    this.windOut = ctx.createGain();
    this.windOut.connect(this.ambient);
    this.wind = startWind(ctx, this.windOut);
    this.wireNarration();

    // The recorded sounds, in the background. With ?fail=sounds none is asked for, to show the step down.
    if (faultOn("sounds")) {
      problems.note("Recorded sounds are off (?fail=sounds); the synthesised ones are used.");
      return;
    }
    this.samples = new Samples(ctx, (id) => {
      if (id === AMBIENT) this.startBed();
    });
    void this.samples.load();
  }

  /** The recorded bed has arrived: bring it up as the synthesised wind goes down, then let the wind go. */
  private startBed(): void {
    const ctx = this.ctx;
    const buffer = this.samples?.get(AMBIENT);
    if (!ctx || !buffer || this.bedStarted) return;
    this.bedStarted = true;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const level = ctx.createGain();
    const now = ctx.currentTime;
    const cross = 1.5;
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(1, now + cross);
    this.windOut.gain.setValueAtTime(this.windOut.gain.value, now);
    this.windOut.gain.linearRampToValueAtTime(0, now + cross);
    source.connect(level).connect(this.ambient);
    source.start();
    const wind = this.wind;
    this.wind = null;
    setTimeout(() => wind?.stop(), (cross + 0.5) * 1000);
  }

  /** One sound of the interface: its recording if that has arrived, its synthesised stand-in if not. */
  private sound(ctx: AudioContext, sound: InterfaceSound): void {
    const id = SAMPLE_FOR[sound];
    const buffer = this.samples?.get(id);
    if (!buffer) {
      playInterface(ctx, this.ui, sound);
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const level = ctx.createGain();
    // The long swells are set against the small clicks by one number.
    level.gain.value = this.samples?.groupOf(id) === "transition" ? TUNABLES.gainSwells : 1;
    source.connect(level).connect(this.ui);
    source.onended = () => level.disconnect();
    source.start();
  }

  private wireNarration(): void {
    if (!this.ctx) return;
    const wire = (element: HTMLAudioElement): boolean => {
      try {
        this.ctx!.createMediaElementSource(element).connect(this.narrationFade);
      } catch {
        // The clip keeps playing straight to the speakers, outside the mixer.
      }
      return true;
    };
    if (this.narrationElement && !this.narrationWired) this.narrationWired = wire(this.narrationElement);
    for (const voice of this.voices) {
      if (this.wiredVoices.has(voice)) continue;
      this.wiredVoices.add(voice);
      wire(voice);
    }
  }

  private gun(position: Vector3): void {
    const ctx = this.ctx!;
    const panner = ctx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 6;
    panner.rolloffFactor = 0.6;
    panner.positionX.value = position.x;
    panner.positionY.value = position.y;
    panner.positionZ.value = position.z;
    panner.connect(this.ambient);
    const buffer = this.samples?.cannon();
    if (!buffer) {
      playGun(ctx, panner);
      // The panner has nothing left to play after the gun's tail.
      setTimeout(() => panner.disconnect(), 3000);
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const level = ctx.createGain();
    level.gain.value = TUNABLES.gainGuns;
    source.connect(level).connect(panner);
    source.onended = () => panner.disconnect();
    source.start();
  }
}
