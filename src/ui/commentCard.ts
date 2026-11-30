import { Group } from "three";
import { CARD, type commentLayout } from "./commentLayout.js";
import { PX, Sheet, surfaceCanvas, wrap, type Choice } from "./sheet.js";
import { circle, drawGlyph } from "./paintingTools.js";

interface CommentAction extends Choice {
  icon?: "like" | "reply" | "close" | "persona";
}

export interface CommentContent {
  title: string;
  text?: string;
  credit?: string;
  actions: CommentAction[][];
}

function cardAction(sheet: Sheet, choice: CommentAction, x: number, y: number, w: number, h: number, group: Group) {
  const glyph = choice.icon;
  if (!glyph) return sheet.tile(choice, x, y, w, h, group);
  const canvas = surfaceCanvas(w, h), ctx = canvas.getContext("2d")!;
  const cx = canvas.width / 2, cy = canvas.height * 0.35, radius = canvas.height * 0.24;
  const label = glyph === "close" ? "Close note" : choice.label;
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (hot) circle(ctx, cx, cy, radius + 5, "#fff1c5");
    circle(ctx, cx, cy, radius, choice.selected || hot ? "#ffda89" : "#efe8d6");
    drawGlyph(ctx, sheet.glyphs, glyph, cx, cy, radius * 1.52);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (choice.selected) {
      const bx = cx + radius * 0.73, by = cy + radius * 0.68;
      circle(ctx, bx, by, radius * 0.45, "#ffda89");
      ctx.fillStyle = "#25362f";
      ctx.font = "bold " + radius * 0.76 + "px system-ui";
      ctx.fillText("✓", bx, by);
    }
    ctx.fillStyle = hot ? "#ffe2a0" : "#fff3d7";
    ctx.font = "600 " + 0.029 * PX + "px system-ui";
    ctx.fillText(label, cx, canvas.height * 0.81, canvas.width - 8);
  };
  paint(false);
  return sheet.mount(choice, canvas, x, y, w, h, paint, group);
}

/** One world-space parent for the paper, the words and the actual pinch targets. */
export function drawCommentCard(sheet: Sheet, pose: ReturnType<typeof commentLayout>, content: CommentContent): void {
  const group = new Group();
  group.name = "Painting comment";
  group.position.copy(sheet.root.worldToLocal(pose.position.clone()));
  group.rotation.y = pose.yaw;
  group.scale.setScalar(pose.size);
  sheet.root.add(group);

  const { width, height } = CARD;
  const canvas = surfaceCanvas(width, height);
  const ctx = canvas.getContext("2d")!;
  const w = canvas.width, h = canvas.height;
  const inset = 0.02 * PX;
  const bodyFont = "500 " + 0.04 * PX + 'px "EB Garamond", Georgia, serif';
  const creditFont = "500 " + 0.0355 * PX + "px system-ui";
  const lines = (words: string, font: string) => {
    ctx.font = font;
    return wrap(words, w - 2 * inset, (s) => ctx.measureText(s).width).map((text) => ({ text, font }));
  };
  const body = [
    ...(content.text ? lines(content.text, bodyFont) : []),
    ...(content.credit ? lines(content.credit, creditFont) : []),
  ];
  const pages = Math.max(1, Math.ceil(body.length / 3));
  let page = 0;
  const paint = (hot: boolean) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#203530";
    ctx.strokeStyle = hot ? "#ffe4ac" : "#9aa99a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, 18);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#edd7a9";
    ctx.font = "600 " + 0.036 * PX + "px system-ui";
    ctx.fillText(content.title, inset, 0.039 * PX);
    if (pages > 1) {
      ctx.textAlign = "right";
      ctx.fillText((page + 1) + "/" + pages + " ›", w - inset, 0.039 * PX);
      ctx.textAlign = "left";
    }
    body.slice(page * 3, page * 3 + 3).forEach((line, index) => {
      ctx.font = line.font;
      ctx.fillStyle = line.font === creditFont ? "#ced8ca" : "#fff8e8";
      ctx.fillText(line.text, inset, (0.093 + index * 0.046) * PX);
    });
  };
  paint(false);
  const paper = sheet.mount({
    label: [content.title, content.text, content.credit].filter(Boolean).join("\n"),
    run: pages > 1 ? () => {
      page = (page + 1) % pages;
      paint(true);
      paper.material.map!.needsUpdate = true;
    } : undefined,
  }, canvas, 0, 0, width, height, pages > 1 ? paint : undefined, group);
  paper.renderOrder = 45;
  const pad = 0.013, gap = 0.028, buttonH = 0.111;
  const available = width - 2 * pad;
  content.actions.forEach((row, rowIndex) => {
    const equalWidth = (available - (row.length - 1) * gap) / row.length;
    let left = -available / 2;
    row.forEach((choice, i) => {
      // Give the longest suggested sentence the space beside Cancel.
      const split = content.actions.length === 2 && rowIndex === 1;
      const buttonW = split ? (i === 0 ? available - gap - 0.14 : 0.14) : equalWidth;
      const y = -height / 2 + pad + buttonH / 2 + (content.actions.length - 1 - rowIndex) * (buttonH + gap);
      const button = cardAction(sheet, choice, left + buttonW / 2, y, buttonW, buttonH, group);
      button.position.z = 0.001;
      button.pointerEventsOrder = 3;
      left += buttonW + gap;
    });
  });
}
