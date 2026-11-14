import {
  CanvasTexture,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import { BOOK, SEAT } from "../config.js";
import { PinchSource, PinchTarget } from "../platform/pinch.js";

/**
 * M0 scaffold check: one plaque where the book will rest. Each pinch or click
 * adds one to the count and says which kind of pointer did it. Remove this
 * file when the book arrives in M1.
 */

const SIZE = 0.16; // metres
const PIXELS = 512;

const SOURCE_LABEL: Record<PinchSource, string> = {
  xr: "pinch or trigger (ray)",
  screen: "click or tap (screen)",
};

export interface TestTarget {
  readonly count: number;
  readonly lastSource: PinchSource | null;
  readonly target: PinchTarget;
  /** World position of the plaque centre. */
  readonly position: Vector3;
}

export function addTestTarget(stage: Group, canvas: HTMLCanvasElement): TestTarget {
  const face = document.createElement("canvas");
  face.width = PIXELS;
  face.height = PIXELS;
  const ctx = face.getContext("2d")!;
  const texture = new CanvasTexture(face);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;

  const plaque = new Mesh(
    new PlaneGeometry(SIZE, SIZE),
    new MeshBasicMaterial({ map: texture }),
  );
  plaque.name = "test-target";

  const eye = new Vector3(0, SEAT.eyeHeight, 0);
  plaque.position.set(0, SEAT.eyeHeight - BOOK.drop, -BOOK.distance);
  plaque.lookAt(eye);
  stage.add(plaque);

  const state = {
    count: 0,
    lastSource: null as PinchSource | null,
    hovered: false,
  };

  const draw = (): void => {
    const lit = state.count % 2 === 1;
    ctx.fillStyle = lit ? "#e9dcc0" : "#2a241d";
    ctx.fillRect(0, 0, PIXELS, PIXELS);
    ctx.lineWidth = state.hovered ? 28 : 12;
    ctx.strokeStyle = state.hovered ? "#f2b84b" : "#8a7a5c";
    ctx.strokeRect(0, 0, PIXELS, PIXELS);

    ctx.fillStyle = lit ? "#2a241d" : "#e9dcc0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 44px Georgia, 'Times New Roman', serif";
    ctx.fillText("Test target", PIXELS / 2, 96);
    ctx.font = "700 200px Georgia, 'Times New Roman', serif";
    ctx.fillText(String(state.count), PIXELS / 2, 268);
    ctx.font = "400 30px Georgia, 'Times New Roman', serif";
    ctx.fillText(
      state.lastSource ? SOURCE_LABEL[state.lastSource] : "point here and pinch",
      PIXELS / 2,
      432,
    );
    texture.needsUpdate = true;
  };

  const target = new PinchTarget(plaque, {
    onPinch: ({ source }) => {
      state.count += 1;
      state.lastSource = source;
      draw();
    },
    onHover: (hovered) => {
      state.hovered = hovered;
      canvas.style.cursor = hovered ? "pointer" : "";
      draw();
    },
  });

  draw();

  return {
    get count() {
      return state.count;
    },
    get lastSource() {
      return state.lastSource;
    },
    target,
    position: plaque.position,
  };
}
