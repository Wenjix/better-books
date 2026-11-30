import assert from "node:assert/strict";

// IWER supplies the real emulated head, wrists and pinch buttons. Add only the optional eye source.
export async function gazeVisit(page, origin) {
  const errors = [];
  page.on("pageerror", error => errors.push(String(error)));
  await page.goto(origin + "/");
  await page.waitForFunction(() => window.__plate?.experience.demo);
  await page.evaluate(() => {
    const request = navigator.xr.requestSession.bind(navigator.xr);
    navigator.xr.requestSession = (mode, init) => {
      window.__eyeFeatures = init.optionalFeatures;
      return request(mode, init);
    };
  });
  await page.click("#enter");
  await page.waitForFunction(() => window.__plate.seat.recentreCount && window.__plate.world.input.gamepads.right);
  assert(await page.evaluate(() => ["hand-tracking", "gaze-tracking", "eye-tracking"].every(f => window.__eyeFeatures.includes(f))));
  await page.evaluate(async () => {
    const { world, experience: e } = window.__plate;
    const session = world.session, device = window.IWER_DEVICE;
    device.devui.inputLayer.syncDeviceTransforms = () => {};
    const rig = world.player, v = rig.position.clone(), p = v.clone(), q = rig.quaternion.clone();
    const forward = v.clone().set(0, 0, -1), scale = v.clone().setScalar(1), matrix = rig.matrix.clone();
    const space = {}, source = { targetRaySpace: space, handedness: "none", targetRayMode: "gaze", profiles: ["generic-eye-tracker"] };
    const baseFeatures = Array.from(session.enabledFeatures ?? []);
    const baseSources = Array.from(session.trackedSources ?? []);
    const state = { available: true, granted: false, pose: "head", point: e.book.turnTarget.object.getWorldPosition(v.clone()), hit: "" };
    Object.defineProperties(session, {
      enabledFeatures: { get: () => state.granted ? [...baseFeatures, "gaze-tracking"] : baseFeatures.filter(f => !/gaze|eye/.test(f)) },
      trackedSources: { get: () => state.available ? [...baseSources, source] : baseSources },
    });
    const frames = await new Promise(resolve => session.requestAnimationFrame((_, frame) => resolve(Object.getPrototypeOf(frame))));
    const original = frames.getPose;
    frames.getPose = function (requested, ref) {
      if (requested !== space) return original.call(this, requested, ref);
      if (state.pose === "blink") {
        state.pose = "eyes";
        queueMicrotask(() => { state.blinkCleared = e.book.aimingWithEyes && !world.scene.getObjectByName("Eye aim").visible; });
        return null;
      }
      if (state.pose === "lost") return null;
      const head = this.getViewerPose(ref);
      if (state.pose === "head") return head;
      const { x, y, z } = head.transform.position;
      p.set(x, y, z);
      v.copy(state.point);
      rig.worldToLocal(v).sub(p).normalize();
      q.setFromUnitVectors(forward, v);
      return { transform: { matrix: matrix.compose(p, q, scale).elements } };
    };
    world.scene.addEventListener("pointermove", event => {
      if (event.pointerState?.source === "gaze") state.hit = event.target.name;
    });
    const find = name => e.controls.sheet.root.getObjectByName(name) ?? e.controls.pins.root.getObjectByName(name);
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const pinch = async (side, hold = false) => {
      const hands = side === "both" ? [device.hands.left, device.hands.right] : [device.hands[side]];
      hands.forEach(h => h.updatePinchValue(1));
      await wait(180);
      if (hold) return;
      hands.forEach(h => h.updatePinchValue(0));
      await wait(180);
    };
    window.__eyes = { e, world, state, device, find, wait, pinch };
  });
  const mode = () => page.evaluate(() => window.__eyes.e.book.aimingWithEyes);
  const state = changes => page.evaluate(changes => { Object.assign(window.__eyes.state, changes); }, changes);
  const aim = async name => {
    await page.waitForFunction(name => !!window.__eyes.find(name), name);
    await page.evaluate(name => {
      const { state, find } = window.__eyes;
      state.hit = "";
      find(name).getWorldPosition(state.point);
    }, name);
    await page.waitForFunction(name => window.__eyes.state.hit === name, name);
    await page.waitForTimeout(100);
  };
  const pinch = (side, hold = false) => page.evaluate(([s, h]) => window.__eyes.pinch(s, h), [side, hold]);
  const select = async (name, side) => { await aim(name); await pinch(side); };
  const machine = name => page.waitForFunction(name => {
    const m = window.__eyes.e.machine;
    return m.state === name && !m.isTransitioning;
  }, name, { timeout: 60000 });

  // Permission denial and an unrelated head-directed gaze cursor must keep normal hand aiming.
  await state({ pose: "eyes" });
  await page.waitForTimeout(240);
  assert.equal(await mode(), false);
  await state({ granted: true, pose: "head" });
  await page.waitForTimeout(240);
  assert.equal(await mode(), false);
  await state({ pose: "eyes" });
  await page.waitForFunction(() => window.__eyes.state.hit === "turn-target" && window.__eyes.e.book.hovered);
  await page.waitForTimeout(260);
  await machine("book");
  assert(await mode());
  assert(await page.evaluate(() => {
    const { world } = window.__eyes;
    return ["left", "right"].every(side => !world.input.multiPointers[side].ray.visual.cursor.visible);
  }));
  await page.evaluate(() => { window.__eyes.device.hands.left.connected = false; });
  await page.waitForFunction(() => !window.__eyes.world.input.gamepads.left);
  await pinch("right");
  await machine("page");
  await page.evaluate(() => {
    window.__eyes.device.hands.left.connected = true;
    window.__eyes.device.hands.right.connected = false;
  });
  await page.waitForFunction(() => window.__eyes.world.input.gamepads.left && !window.__eyes.world.input.gamepads.right);
  await select("Open painting", "left");
  await machine("inside");
  await page.evaluate(() => { window.__eyes.device.hands.right.connected = true; });
  await page.waitForFunction(() => !!window.__eyes.world.input.gamepads.right);
  await select("Painting tools", "left");
  await page.evaluate(() => {
    const { state, find } = window.__eyes;
    const a = find("Friends"), b = find("Leave a mark");
    a.getWorldPosition(state.point).lerp(b.getWorldPosition(state.point.clone()), 0.5);
  });
  await page.waitForFunction(() => window.__eyes.state.hit === "Control spacing");
  assert.equal(await page.evaluate(() => window.__eyes.world.scene.getObjectByName("Eye aim").visible), false);
  await pinch("right");
  assert(await page.evaluate(() => !!window.__eyes.find("Friends") && !window.__eyes.e.controls.state.hidden));
  await select("Friends", "right");
  await select("Maya Chen", "left");
  await select("Leo Martin", "right");
  await select("Upper right", "left");
  assert.equal(await page.evaluate(() => window.__eyes.e.controls.state.selected), "leo-ridge");
  // A hand resting with thumb on finger holds nothing back: the other hand chooses by eye twice in a row.
  // The resting hand closes while the eyes are on empty sky, so its own pinch chooses nothing.
  await page.evaluate(() => {
    const { state, world } = window.__eyes;
    state.point.copy(world.camera.getWorldPosition(state.point.clone())).y += 20;
  });
  await page.waitForFunction(() => !window.__eyes.world.scene.getObjectByName("Eye aim").visible);
  await pinch("right", true);
  // The friend whose comments are showing.
  const persona = () => page.evaluate(() => window.__eyes.e.controls.state.filter);
  await select("Maya Chen", "left");
  assert.equal(await persona(), "maya");
  await select("Leo Martin", "left");
  assert.equal(await persona(), "leo", "a resting pinch kept the eye pointer down");
  await page.evaluate(() => window.__eyes.device.hands.right.updatePinchValue(0));
  await page.waitForTimeout(180);
  // The hand that chose is lost to tracking with its pinch still closed: the eye pointer goes up with it.
  await aim("Maya Chen");
  await pinch("left", true);
  assert.equal(await persona(), "maya");
  await page.evaluate(() => { window.__eyes.device.hands.left.connected = false; });
  await page.waitForFunction(() => !window.__eyes.world.input.gamepads.left);
  await select("Leo Martin", "right");
  assert.equal(await persona(), "leo", "a lost hand kept the eye pointer down");
  await page.evaluate(() => {
    const { device } = window.__eyes;
    device.hands.left.updatePinchValue(0);
    device.hands.left.connected = true;
  });
  await page.waitForFunction(() => !!window.__eyes.world.input.gamepads.left);
  await select("Maya Chen", "right");
  await aim("Like 2");
  // Point the right hand away from the heart. Only the eyes should choose its target.
  assert(await page.evaluate(() => {
    const { world, state } = window.__eyes, ray = world.player.raySpaces.right;
    const towards = state.point.clone().sub(ray.getWorldPosition(ray.position.clone())).normalize();
    return towards.angleTo(ray.position.clone().set(0, 0, -1).transformDirection(ray.matrixWorld)) > 0.07;
  }));
  await pinch("both", true);
  await page.waitForFunction(() => !!window.__eyes.find("Liked 3"));
  await state({ pose: "blink" });
  await page.waitForFunction(() => window.__eyes.state.blinkCleared);
  await aim("Play world video");
  await machine("inside");
  // On loss the reticle clears. The held pinch must not open anything in either direction of handoff.
  await state({ pose: "lost" });
  await page.waitForFunction(() => !window.__eyes.world.scene.getObjectByName("Eye aim").visible);
  await page.waitForFunction(() => !window.__eyes.e.book.aimingWithEyes);
  await state({ pose: "eyes" });
  await aim("Play world video");
  await page.waitForTimeout(180);
  await machine("inside");
  await page.evaluate(() => { for (const hand of Object.values(window.__eyes.device.hands)) hand.updatePinchValue(0); });
  await page.waitForTimeout(180);
  await select("Play world video", "right");
  await machine("walkin");
  await page.waitForFunction(() => window.__eyes.e.clip.time > 0.3);
  await select("Return to painting", "left");
  await machine("inside");
  assert(await page.evaluate(() => window.__eyes.e.controls.state.filter === "maya" && !!window.__eyes.find("Liked 3")));
  await state({ available: false });
  await page.waitForFunction(() => !window.__eyes.e.book.aimingWithEyes);
  // Touch nothing and observe the real hand ray return, then pinch its current target.
  await page.waitForFunction(() => {
    const hit = window.__eyes.world.input.multiPointers.right.ray.pointer.getIntersection();
    return hit?.object?.name === "Unmarked painting";
  });
  await pinch("right");
  await page.waitForFunction(() => window.__eyes.e.controls.state.hidden);
  assert.deepEqual(errors, []);
}
