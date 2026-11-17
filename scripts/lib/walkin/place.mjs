// Where a clip's first frame sits in a painting.
//
// A world model is given the painting and carries on from it, so the clip's
// first frame is the painting, or a part of it, at the model's own size and
// softness, often with black bars added to fill a video frame. To lay the clip
// over the painting where it belongs, the build needs the rectangle of the
// painting that first frame shows. This finds it.
//
// Everything here works on grey pictures: { data, width, height }, one number
// a pixel, rows from the top. Nothing here reads a file.

/**
 * The picture inside a frame's black bars: the columns and rows that are lit.
 * Null if the whole frame is black.
 */
export function pictureBox({ data, width, height }, floor = 16) {
  const columns = new Float64Array(width);
  const rows = new Float64Array(height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const value = data[y * width + x];
      columns[x] += value;
      rows[y] += value;
    }
  }
  const lit = (sums, count) => {
    let first = -1;
    let last = -1;
    for (let i = 0; i < sums.length; i++) {
      if (sums[i] / count <= floor) continue;
      if (first < 0) first = i;
      last = i;
    }
    return [first, last];
  };
  const [x0, x1] = lit(columns, height);
  const [y0, y1] = lit(rows, width);
  if (x0 < 0 || y0 < 0) return null;
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** For each pixel along one side of the new size: the old pixels it draws on, and how much of each. */
function taps(from, to) {
  const ratio = from / to;
  const out = [];
  for (let i = 0; i < to; i++) {
    const index = [];
    const weight = [];
    if (ratio > 1) {
      // Smaller: the average of the old pixels it covers, so nothing is skipped.
      const start = i * ratio;
      const end = (i + 1) * ratio;
      for (let s = Math.floor(start); s < Math.min(from, Math.ceil(end)); s++) {
        const cover = Math.min(end, s + 1) - Math.max(start, s);
        if (cover <= 0) continue;
        index.push(s);
        weight.push(cover / ratio);
      }
    } else {
      // Larger, or the same: between the two nearest.
      const centre = (i + 0.5) * ratio - 0.5;
      const low = Math.min(from - 1, Math.max(0, Math.floor(centre)));
      const high = Math.min(from - 1, low + 1);
      const share = Math.min(1, Math.max(0, centre - low));
      index.push(low, high);
      weight.push(1 - share, share);
    }
    out.push([index, weight]);
  }
  return out;
}

/** A grey picture at another size. */
export function resize(data, width, height, toWidth, toHeight) {
  const across = taps(width, toWidth);
  const down = taps(height, toHeight);
  const wide = new Float32Array(toWidth * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < toWidth; x++) {
      const [index, weight] = across[x];
      let sum = 0;
      for (let k = 0; k < index.length; k++) sum += data[y * width + index[k]] * weight[k];
      wide[y * toWidth + x] = sum;
    }
  }
  const out = new Float32Array(toWidth * toHeight);
  for (let y = 0; y < toHeight; y++) {
    const [index, weight] = down[y];
    for (let x = 0; x < toWidth; x++) {
      let sum = 0;
      for (let k = 0; k < index.length; k++) sum += wide[index[k] * toWidth + x] * weight[k];
      out[y * toWidth + x] = sum;
    }
  }
  return out;
}

/**
 * The drawing in a picture, without its broad tone: each pixel less the
 * average of its neighbourhood. A pale sky and a dark foreground match in any
 * two landscapes; this compares what is drawn on them.
 */
export function detail(data, width, height, radius) {
  // Sums over any box, from one running table.
  const table = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += data[y * width + x];
      table[(y + 1) * (width + 1) + x + 1] = table[y * (width + 1) + x + 1] + row;
    }
  }
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width, x + radius + 1);
      const sum = table[y1 * (width + 1) + x1] - table[y0 * (width + 1) + x1] - table[y1 * (width + 1) + x0] + table[y0 * (width + 1) + x0];
      out[y * width + x] = data[y * width + x] - sum / ((x1 - x0) * (y1 - y0));
    }
  }
  return out;
}

/** How alike two pictures of the same size are, whatever their brightness and contrast: 1 the same, 0 unrelated. */
export function correlation(a, b) {
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < a.length; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / a.length;
  const meanB = sumB / a.length;
  let cross = 0;
  let squareA = 0;
  let squareB = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    cross += da * db;
    squareA += da * da;
    squareB += db * db;
  }
  const scale = Math.sqrt(squareA * squareB);
  return scale > 0 ? cross / scale : 0;
}

/**
 * The frame laid over the painting at every size and place asked for, at a
 * working width of `across` pixels; the best fit, as shares of the painting.
 * The frame keeps its own proportions. `near` narrows the places to a few
 * pixels round an earlier answer.
 */
function search(painting, frame, across, shares, near) {
  const pw = Math.min(across, painting.width);
  const ph = Math.max(1, Math.round((painting.height * pw) / painting.width));
  const radius = Math.max(2, Math.round(pw / 100));
  const ground = detail(resize(painting.data, painting.width, painting.height, pw, ph), pw, ph, radius);
  let best = { match: -2, x: 0, y: 0, width: 1, height: 1 };

  for (const share of shares) {
    const tw = Math.round(pw * share);
    const whole = Math.round((tw * frame.height) / frame.width);
    // A pixel of grace: a frame as tall as the painting may round one over.
    if (tw < 8 || whole < 8 || tw > pw || whole > ph + 1) continue;
    const th = Math.min(whole, ph);
    const piece = detail(resize(frame.data, frame.width, frame.height, tw, th), tw, th, radius);
    let mean = 0;
    for (let i = 0; i < piece.length; i++) mean += piece[i];
    mean /= piece.length;
    let square = 0;
    for (let i = 0; i < piece.length; i++) {
      piece[i] -= mean;
      square += piece[i] * piece[i];
    }
    if (square === 0) continue;

    const reach = 4;
    const from = (wanted, room) => (near ? Math.max(0, Math.min(room, Math.round(wanted) - reach)) : 0);
    const to = (wanted, room) => (near ? Math.max(0, Math.min(room, Math.round(wanted) + reach)) : room);
    const xFrom = from(near?.x * pw, pw - tw);
    const xTo = to(near?.x * pw, pw - tw);
    const yFrom = from(near?.y * ph, ph - th);
    const yTo = to(near?.y * ph, ph - th);
    for (let oy = yFrom; oy <= yTo; oy++) {
      for (let ox = xFrom; ox <= xTo; ox++) {
        let cross = 0;
        let sum = 0;
        let squares = 0;
        for (let y = 0; y < th; y++) {
          const row = (oy + y) * pw + ox;
          const line = y * tw;
          for (let x = 0; x < tw; x++) {
            const value = ground[row + x];
            cross += piece[line + x] * value;
            sum += value;
            squares += value * value;
          }
        }
        const spread = squares - (sum * sum) / piece.length;
        if (spread <= 0) continue;
        const match = cross / Math.sqrt(square * spread);
        if (match > best.match) best = { match, x: ox / pw, y: oy / ph, width: tw / pw, height: th / ph };
      }
    }
  }
  return best;
}

/**
 * Where `frame` sits in `painting`: the rectangle of the painting it shows,
 * as shares of the painting's width and height, x from the left and y from
 * the top, and how well it matches there (1 is the same picture; a model's
 * softer first frame scores less; under about 0.5 it is not this painting,
 * or not a part of it).
 *
 * It looks for the frame at its own proportions, from half the painting's
 * width up to all of it: coarsely everywhere, then closely round the best.
 */
export function placeIn(painting, frame, { smallest = 0.5 } = {}) {
  const step = 0.0125;
  const coarse = [];
  for (let share = smallest; share <= 1 + 1e-9; share += step) coarse.push(Math.min(1, share));
  const rough = search(painting, frame, 160, coarse, null);
  if (rough.match <= -2) return { x: 0, y: 0, width: 1, height: 1, match: 0 };

  const close = [];
  for (let share = rough.width - step; share <= rough.width + step + 1e-9; share += step / 4) {
    if (share > 0 && share <= 1 + 1e-9) close.push(Math.min(1, share));
  }
  const fine = search(painting, frame, 640, close, rough);
  const best = fine.match > -2 ? fine : rough;
  const round = (value) => Math.round(value * 10000) / 10000;
  return { x: round(best.x), y: round(best.y), width: round(best.width), height: round(best.height), match: Math.round(best.match * 1000) / 1000 };
}
