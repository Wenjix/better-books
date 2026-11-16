/**
 * Placeholder sounds, made in code. Nothing here is downloaded, and nothing is
 * a recording: each sound is a few oscillators and some filtered noise. Final
 * audio will replace them file by file.
 */

export type InterfaceSound = "pageTurn" | "lift" | "open" | "close" | "pinch" | "note" | "mark";

let noise: AudioBuffer | null = null;

/** Four seconds of soft noise that loops without a click. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Brown-ish noise: each sample leans on the last, which takes the hiss out.
  let last = 0;
  for (let i = 0; i < length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    data[i] = last * 3.5;
  }
  // Fade the end into the start so the loop point cannot be heard.
  const blend = Math.floor(ctx.sampleRate * 0.25);
  for (let i = 0; i < blend; i++) {
    const t = i / blend;
    data[length - blend + i] = data[length - blend + i] * (1 - t) + data[i] * t;
  }
  noise = buffer;
  return buffer;
}

function noiseSource(ctx: BaseAudioContext, loop = false): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = loop;
  return source;
}

/** A gain that rises to `peak` and falls away again, starting now. */
function envelope(ctx: BaseAudioContext, peak: number, attack: number, release: number, at = ctx.currentTime): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + release);
  return gain;
}

/** The ambient bed: wind, rising and falling slowly. Runs until stopped. */
export function startWind(ctx: AudioContext, destination: AudioNode): { stop(): void } {
  const source = noiseSource(ctx, true);
  const low = ctx.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.value = 520;
  const body = ctx.createBiquadFilter();
  body.type = "bandpass";
  body.frequency.value = 260;
  body.Q.value = 0.6;
  const level = ctx.createGain();
  level.gain.value = 0.7;

  // Two slow, unrelated swells make gusts that do not repeat audibly.
  const swells = [0.07, 0.113].map((hz, i) => {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = hz;
    const depth = ctx.createGain();
    depth.gain.value = i === 0 ? 0.3 : 110;
    lfo.connect(depth);
    depth.connect(i === 0 ? level.gain : body.frequency);
    lfo.start();
    return lfo;
  });

  source.connect(low).connect(body).connect(level).connect(destination);
  source.start();
  return {
    stop() {
      source.stop();
      for (const lfo of swells) lfo.stop();
      level.disconnect();
    },
  };
}

/** One distant gun: a low thump with a rumble behind it. Connect `destination` to a panner. */
export function playGun(ctx: AudioContext, destination: AudioNode): void {
  const now = ctx.currentTime;
  const thump = ctx.createOscillator();
  thump.frequency.setValueAtTime(70, now);
  thump.frequency.exponentialRampToValueAtTime(38, now + 0.5);
  const thumpLevel = envelope(ctx, 0.9, 0.012, 0.7, now);
  thump.connect(thumpLevel).connect(destination);
  thump.start(now);
  thump.stop(now + 0.9);

  const rumble = noiseSource(ctx);
  const far = ctx.createBiquadFilter();
  far.type = "lowpass";
  far.frequency.value = 220;
  const rumbleLevel = envelope(ctx, 0.8, 0.03, 1.8, now);
  rumble.connect(far).connect(rumbleLevel).connect(destination);
  rumble.start(now, Math.random() * 2);
  rumble.stop(now + 2.1);
}

/** The short sounds the interface makes. */
export function playInterface(ctx: AudioContext, destination: AudioNode, sound: InterfaceSound): void {
  const now = ctx.currentTime;
  const tone = (from: number, to: number, seconds: number, peak: number, delay = 0, type: OscillatorType = "sine"): void => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, now + delay);
    osc.frequency.exponentialRampToValueAtTime(to, now + delay + seconds);
    osc.connect(envelope(ctx, peak, seconds * 0.25, seconds * 0.75, now + delay)).connect(destination);
    osc.start(now + delay);
    osc.stop(now + delay + seconds + 0.05);
  };
  const swish = (from: number, to: number, seconds: number, peak: number): void => {
    const source = noiseSource(ctx);
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 1.2;
    band.frequency.setValueAtTime(from, now);
    band.frequency.exponentialRampToValueAtTime(to, now + seconds);
    source.connect(band).connect(envelope(ctx, peak, seconds * 0.35, seconds * 0.65, now)).connect(destination);
    source.start(now, Math.random() * 2);
    source.stop(now + seconds + 0.05);
  };

  if (sound === "pageTurn") swish(700, 2600, 0.42, 1.4);
  else if (sound === "lift") {
    tone(196, 392, 0.7, 0.16);
    swish(400, 1400, 0.7, 0.5);
  } else if (sound === "open") {
    tone(82, 55, 2.4, 0.3);
    swish(180, 900, 2.6, 0.9);
  } else if (sound === "close") {
    // The opening, the other way: the air settles and the pitch comes to rest.
    tone(55, 82, 1.8, 0.24);
    swish(900, 180, 2.0, 0.7);
  } else if (sound === "pinch") tone(900, 700, 0.06, 0.2);
  else if (sound === "note") {
    tone(660, 660, 0.3, 0.14, 0, "triangle");
    tone(990, 990, 0.42, 0.11, 0.09, "triangle");
  } else if (sound === "mark") {
    // A soft press: one low knock under a short breath of paper.
    tone(180, 110, 0.16, 0.3);
    swish(1200, 500, 0.14, 0.35);
  }
}
