// The hand cases a one-handed walkthrough cannot reach: neither hand in view when the reader comes
// back, one hand resting with its fingers together, and both hands on the painting at once.
// Called by like-and-hide.mjs in a disposable browser context, against npm run dev.
import assert from "node:assert/strict";

export async function hands(page, origin = "https://localhost:8081") {
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.route(/\/api\/|marks-snapshot|facebook\.com/, (route) => route.abort());
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(origin + "/?social=demo&state=inside&hotspotDelaySeconds=.2");
  await page.waitForFunction(() => window.__plate?.experience.demo);
  await page.waitForFunction(() => !document.querySelector("#enter").disabled);
  await page.click("#enter");
  await page.waitForFunction(() => window.__plate.world.session && window.__plate.seat.recentreCount);
  await page.waitForFunction(() => {
    const hands = Array.from(window.__plate.world.session.inputSources, (source) => source.hand && source.handedness);
    const m = window.__plate.experience.machine;
    return hands.includes("left") && hands.includes("right") && m.state === "inside" && !m.isTransitioning;
  });
  await page.evaluate(() => {
    const d = window.IWER_DEVICE,
      e = window.__plate.experience,
      world = window.__plate.world;
    d.devui.inputLayer.syncDeviceTransforms = () => {};
    const rig = world.player;
    const V = world.camera.position.constructor,
      Q = world.camera.quaternion.constructor;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const centre = (obj) => obj.getWorldPosition(new V());
    // Point one hand's ray at a world point, from a low seated origin on its own side.
    const aim = async (side, target) => {
      const input = d.hands[side];
      const origin = new V(side === "left" ? -0.22 : 0.22, 0.95, -0.12);
      rig.updateMatrixWorld(true);
      const rigQ = rig.getWorldQuaternion(new Q()),
        inv = rigQ.clone().invert();
      const o = rig.worldToLocal(origin.clone());
      input.position.set(o.x, o.y, o.z);
      let q = new Q().setFromUnitVectors(new V(0, 0, -1), target.clone().sub(origin).normalize().applyQuaternion(inv));
      const set = () => input.quaternion.set(q.x, q.y, q.z, q.w);
      set();
      for (let i = 0; i < 4; i++) {
        await wait(75);
        const ray = rig.raySpaces[side];
        ray.updateWorldMatrix(true, false);
        const actual = new V(0, 0, -1).transformDirection(ray.matrixWorld);
        const desired = target.clone().sub(centre(ray)).normalize();
        q = inv.clone().multiply(new Q().setFromUnitVectors(actual, desired)).multiply(rigQ).multiply(q);
        set();
      }
      await wait(100);
    };
    const press = async (side) => {
      d.hands[side].updatePinchValue(1);
      await wait(145);
      d.hands[side].updatePinchValue(0);
      await wait(190);
    };
    const choices = () =>
      e.controls.sheet.root.children.filter((o) => o.visible && o.userData.actionable && o.pointerEvents === "auto");
    const pick = async (side, label) => {
      const item = choices().find((o) => o.name === label);
      if (!item) throw Error("Cannot find " + label + "; shown " + choices().map((o) => o.name));
      await aim(side, centre(item));
      await press(side);
    };
    // How far a hand's own cursor is from a point of the picture, as a share of the distance to it.
    // Each hand's ray has its own SDK cursor, drawn where that ray meets the painted surface.
    const cursorNear = (side, u, v) => {
      const ray = world.input.multiPointers[side].ray;
      const hit = ray.pointer.getIntersection();
      if (!ray.visual.cursor.visible || !hit || hit.object.name !== "Choose painting spot") return 1;
      const at = e.relief.anchor(u, v);
      return hit.point.distanceTo(at) / at.distanceTo(new V(0, 1.2, 0));
    };
    window.__both = { e, d, V, wait, aim, press, pick, choices, cursorNear };
  });

  // The headset comes off and goes back on with both hands out of view. The story waits for a hand,
  // and says so: a reader who is only looking at the painting is not left wondering at the silence.
  const returned = await page.evaluate(async () => {
    const { e, d, wait } = window.__both;
    const hint = () => e.controls.sheet.root.children.some((o) => o.visible && o.name === "Bring either hand into view");
    d.updateVisibilityState("visible-blurred");
    await wait(300);
    d.hands.left.connected = d.hands.right.connected = false;
    // Away for longer than the wait itself: time away must not count towards it.
    await wait(2200);
    d.updateVisibilityState("visible");
    await wait(600);
    const atOnce = { held: e.awaitingHand, hint: hint() };
    await wait(1800);
    const waiting = { held: e.awaitingHand, hint: hint() };
    d.hands.left.connected = d.hands.right.connected = true;
    await wait(500);
    return { atOnce, waiting, back: { held: e.awaitingHand, hint: hint() }, task: e.controls.state.task };
  });
  assert.deepEqual(
    returned,
    { atOnce: { held: true, hint: false }, waiting: { held: true, hint: true }, back: { held: false, hint: false }, task: "explore" },
    "the wait for a hand after coming back",
  );

  // The same with the tools hidden, as the painting opens: the line shows there too, and Painting tools is still all that can be chosen.
  const hidden = await page.evaluate(async () => {
    const { e, d, pick, choices, wait } = window.__both;
    const hint = () => e.controls.sheet.root.children.some((o) => o.visible && o.name === "Bring either hand into view");
    const shown = () => choices().map((o) => o.name);
    if (!e.controls.state.hidden) throw Error("The painting opened with its tools showing");
    d.updateVisibilityState("visible-blurred");
    await wait(300);
    d.hands.left.connected = d.hands.right.connected = false;
    await wait(500);
    d.updateVisibilityState("visible");
    await wait(600);
    // Not at once: a hand is given the same second and a half to be seen as anywhere else.
    const atOnce = hint();
    await wait(1800);
    const waiting = { hidden: e.controls.state.hidden, hint: hint(), choices: shown() };
    d.hands.left.connected = d.hands.right.connected = true;
    await wait(500);
    const back = { hint: hint(), choices: shown() };
    await pick("right", "Painting tools");
    return { atOnce, waiting, back, restored: !e.controls.state.hidden };
  });
  assert.deepEqual(
    hidden,
    {
      atOnce: false,
      waiting: { hidden: true, hint: true, choices: ["Painting tools"] },
      back: { hint: false, choices: ["Painting tools"] },
      restored: true,
    },
    "the wait for a hand with overlays hidden",
  );

  // The left hand lies in the lap with thumb on finger the whole time: it is tracked, and it reports a pinch.
  const resting = await page.evaluate(async () => {
    const { e, d, V, aim, pick, press, wait } = window.__both;
    await aim("left", new V(-0.3, 0.2, -0.2));
    d.hands.left.updatePinchValue(1);
    await wait(250);
    await pick("right", "Leave a mark");
    const first = e.controls.state.task;
    // A second and a third choice with the same hand, the other never having opened.
    await aim("right", e.relief.anchor(0.62, 0.42));
    await press("right");
    const second = e.controls.state.task;
    await pick("right", "Cancel");
    const third = e.controls.state.menu ?? e.controls.state.task;
    await pick("right", "Discard draft and continue");
    d.hands.left.updatePinchValue(0);
    await wait(200);
    return { first, second, third, last: e.controls.state.task };
  });
  assert.deepEqual(resting, { first: "spot", second: "phrase", third: "discard", last: "explore" }, "a resting pinched hand held the other back");

  // Placing with the left hand while the right is also tracked: each ray has its own cursor.
  const rings = await page.evaluate(async () => {
    const { e, d, V, aim, pick, press, cursorNear, wait } = window.__both;
    await pick("left", "Leave a mark");
    await aim("right", e.relief.anchor(0.72, 0.4));
    await aim("left", e.relief.anchor(0.3, 0.5));
    await wait(150);
    const at = () => ({ left: cursorNear("left", 0.3, 0.5), right: cursorNear("right", 0.72, 0.4) });
    const both = at();
    // The right hand drops to the lap, its ray off the painting. The left hand's cursor stays where it points.
    await aim("right", new V(0.3, 0.2, -0.2));
    await wait(150);
    const alone = at();
    // Both rays on the painting again, and the left hand pinches: the mark is the left hand's, not the right's.
    await aim("right", e.relief.anchor(0.72, 0.4));
    await aim("left", e.relief.anchor(0.3, 0.5));
    await press("left");
    const placed = { task: e.controls.state.task, spot: e.controls.state.spot };
    // Placing again with both rays on the painting, the right hand is lost to tracking: its cursor goes, the other stays.
    await pick("left", "Choose another spot");
    await aim("right", e.relief.anchor(0.72, 0.4));
    await aim("left", e.relief.anchor(0.3, 0.5));
    await wait(150);
    const tracked = at();
    d.hands.right.connected = false;
    await wait(700);
    const lost = at();
    d.hands.right.connected = true;
    await wait(300);
    return { both, alone, placed, tracked, lost };
  });
  const near = (rings) => rings.left < 0.03 && rings.right < 0.03;
  const leftOnly = (rings) => rings.left < 0.03 && rings.right > 0.03;
  assert(near(rings.both), "each hand shows where it would place " + JSON.stringify(rings));
  assert(leftOnly(rings.alone), "the other hand took the cursor away " + JSON.stringify(rings));
  assert.equal(rings.placed.task, "phrase");
  assert(
    Math.abs(rings.placed.spot.u - 0.3) < 0.025 && Math.abs(rings.placed.spot.v - 0.5) < 0.025,
    "the mark went where the pinching hand pointed " + JSON.stringify(rings.placed),
  );
  assert(near(rings.tracked), "both cursors while both hands are tracked " + JSON.stringify(rings));
  assert(leftOnly(rings.lost), "a lost hand's cursor stayed, or took the other with it " + JSON.stringify(rings));
  assert.deepEqual(errors, []);
  return { returned, hidden, resting, rings };
}
