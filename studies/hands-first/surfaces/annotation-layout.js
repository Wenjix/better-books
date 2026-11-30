/* Metres in the seated frame. The desktop projection and the Quest hit plane use the same pose. */
const AnnotationLayout = (() => {
  const plate = { width: 1.5, height: .84375, y: .255, z: 2, rim: .0108 };
  const width = .54, height = .392, depth = 1.88;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const radians = degrees => degrees * Math.PI / 180;

  function project(x, y, z) {
    return { u: .5 + x * plate.z / z / plate.width, v: .5 - (y * plate.z / z - plate.y) / plate.height };
  }

  function beside(comment) {
    const imageWidth = plate.width - 2 * plate.rim, imageHeight = plate.height - 2 * plate.rim;
    const px = (comment.u - .5) * imageWidth;
    const py = plate.y + (.5 - comment.v) * imageHeight;
    const ax = px * depth / plate.z, ay = py * depth / plate.z;
    const side = ax <= 0 ? 1 : -1;
    const yaw = side * 12, angle = radians(yaw);
    const halfX = width / 2 * Math.cos(angle), halfZ = width / 2 * Math.abs(Math.sin(angle));
    const radius = (depth - halfZ) * Math.tan(radians(20));
    // Keep the entire card inside the seated viewing cone and above the forward rail.
    const upperY = x => Math.sqrt(Math.max(0, radius ** 2 - (Math.abs(x) + halfX) ** 2)) - height / 2;
    const floorY = .028;
    const maxX = Math.sqrt(radius ** 2 - (height / 2 + floorY) ** 2) - halfX;
    let x = clamp(ax + side * (halfX + .094), -maxX, maxX);
    let y = clamp(ay, floorY, Math.max(floorY, upperY(x)));
    // A high central portrait has more room directly below it.
    const below = ay - y > height / 2 && Math.abs(ax) < .24 && ay >= floorY + height / 2 + .088;
    if (below) {
      x = ax;
      y = clamp(ay - height / 2 - .088, floorY, upperY(x));
    }

    const dockX = below ? 0 : -side * width / 2;
    const dockZ = depth - dockX * Math.sin(angle);
    const dockY = below ? y + height / 2 : clamp(py * dockZ / plate.z, y - height / 2 + .018, y + height / 2 - .018);
    const end = project(x + dockX * Math.cos(angle), dockY, dockZ);
    const start = project(px, py, plate.z);
    const dx = (end.u - start.u) * plate.width, dy = (end.v - start.v) * plate.height;
    const centre = project(x, y, depth);
    const w = width * plate.z / depth / plate.width, h = height * plate.z / depth / plate.height;
    return {
      pose: { x, y, z: depth, yaw },
      centre, width: w, side: below ? 'top' : side > 0 ? 'left' : 'right',
      line: { width: Math.hypot(dx, dy) / imageWidth, angle: Math.atan2(dy, dx) * 180 / Math.PI },
      focus: {
        u: (Math.min(start.u - .045, centre.u - w / 2) + Math.max(start.u + .045, centre.u + w / 2)) / 2,
        v: (Math.min(start.v - .08, centre.v - h / 2) + Math.max(start.v + .08, centre.v + h / 2)) / 2,
      },
    };
  }
  return { beside };
})();
