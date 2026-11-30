// Run against npm run dev with an installed Playwright and Chromium.
// node scripts/browser/like-and-hide.mjs [path-to-playwright/index.mjs]
import { hands } from "./hands.mjs";
import { filmHoldsStory, parkedReply, recovery, touchVisit } from "./recovery.mjs";
import { gazeVisit } from "./gaze.mjs";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const origin = process.env.READER_ORIGIN || "https://localhost:8081";

async function visit(page, side) {
  const requests = [];
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.route(/\/api\/|marks-snapshot|facebook\.com/, (r) => r.abort());
  page.on("request", (r) => {
    if (/\/api\/|marks-snapshot|facebook\.com/.test(r.url())) requests.push(r.method() + " " + r.url());
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(origin + "/privacy.html");
  const sentinel = JSON.stringify({
    device: "original-device",
    bookplate: { emblem: 1, colour: 2 },
    pending: [{ localId: "test-pending", plate: "test", tried: false }],
    own: {},
    liked: [],
    lastSeen: {},
  });
  await page.evaluate((v) => {
    localStorage.setItem("borodino-plate", v);
    localStorage.setItem("borodino-plate-progress", "public progress");
  }, sentinel);
  // Exercise the ordinary first visit and a bookmark from before the two entries were unified.
  await page.goto(side === "left" ? origin + "/" : origin + "/?social=demo");
  await page.waitForFunction(() => window.__plate?.experience.demo);
  assert.equal(await page.title(), "Genii Ex Libris");
  assert.match(await page.locator("#entry-gesture").innerText(), /pinch.*page lifts/i);
  assert.equal(await page.textContent("#enter"), "Enter VR");
  assert(await page.getByRole("heading", { level: 1, name: "Genii Ex Libris" }).isVisible());
  assert.equal(await page.locator("#demo-entry").count(), 0);
  assert.equal(await page.locator("#demo-reset").isVisible(), false);
  assert.equal(await page.evaluate(() => window.IWER_DEVICE.primaryInputMode), "hand", "fresh emulator input mode");
  await page.evaluate((side) => {
    const d = window.IWER_DEVICE,
      e = window.__plate.experience,
      world = window.__plate.world;
    d.devui.inputLayer.syncDeviceTransforms = () => {};
    const input = d.hands[side],
      rig = world.player;
    const V = world.camera.position.constructor,
      Q = world.camera.quaternion.constructor;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const centre = (obj) => obj.getWorldPosition(new V());
    const aim = async (target) => {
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
    const press = async () => {
      input.updatePinchValue(1);
      await wait(145);
      input.updatePinchValue(0);
      await wait(190);
    };
    const surfaces = () => {
      const meshes = [];
      e.controls.sheet.root.traverseVisible((o) => { if (o.isMesh) meshes.push(o); });
      return meshes;
    };
    const choices = () => surfaces().filter((o) => o.userData.actionable && o.pointerEvents === "auto");
    const checkBounds = () => {
      const eye = new V(0, 1.2, 0);
      const actions = choices().map((o) => o.name);
      if (new Set(actions).size !== actions.length) throw Error("Duplicate visible action: " + actions.join(", "));
      for (const o of surfaces()) {
        const points = o.geometry.getAttribute("position");
        const p = new V();
        for (let i = 0; i < points.count; i++) {
          o.localToWorld(p.fromBufferAttribute(points, i)).sub(eye);
          if (Math.atan2(Math.hypot(p.x, p.y), -p.z) > (20 * Math.PI) / 180) throw Error("Outside cone: " + o.name);
        }
      }
    };
    const pick = async (label) => {
      checkBounds();
      let item = choices().find((o) => o.name === label);
      for (let i = 0; !item && i < 4; i++) {
        const next = choices().find((o) => o.name === "Next");
        if (!next) break;
        await aim(centre(next));
        await press();
        item = choices().find((o) => o.name === label);
      }
      if (!item) throw Error("Cannot find " + label + "; shown " + choices().map((o) => o.name));
      await aim(centre(item));
      const hit = world.input.multiPointers[side].ray.pointer.getIntersection()?.object;
      if (hit !== choices().find((o) => o.name === label)) throw Error(label + " obstructed by " + hit?.name);
      await press();
    };
    window.__route = { e, d, side, press, pick, aim, centre, wait, choices, surfaces };
  }, side);
  await page.evaluate(() => {
    const request = navigator.xr.requestSession.bind(navigator.xr);
    navigator.xr.requestSession = () => {
      navigator.xr.requestSession = request;
      return new Promise((_, reject) => {
        window.rejectTestSession = () => reject(new DOMException("Browser test denial", "NotAllowedError"));
      });
    };
  });
  await page.click("#enter");
  assert.equal(await page.textContent("#landing-status"), "Starting VR…");
  await page.evaluate(() => window.rejectTestSession());
  await page.waitForFunction(() => document.querySelector("#enter").textContent === "Retry");
  assert.match(await page.textContent("#landing-status"), /did not open/i);
  await page.click("#enter");
  await page.waitForFunction(() => window.__plate.world.session && window.__plate.seat.recentreCount);
  assert.equal(await page.textContent("#landing-status"), "");
  await page.getByText("Hand [L]", { exact: true }).waitFor();
  await page.getByText("Hand [R]", { exact: true }).waitFor();
  await page.waitForFunction(() => {
    const hands = Array.from(window.__plate.world.session.inputSources, source => source.hand && source.handedness);
    return hands.includes("left") && hands.includes("right");
  });
  const other = side === "left" ? "right" : "left";
  await page.getByTitle(`Click to disconnect ${other} controller`, { exact: true }).click();
  await page.waitForFunction((side) => {
    const sources = Array.from(window.__plate.world.session.inputSources);
    return sources.length === 1 && sources[0].handedness === side && sources[0].hand;
  }, side);
  const select = (name) => page.evaluate((name) => window.__route.pick(name), name);
  const missBetween = (a, b) => page.evaluate(async ([a, b]) => {
    const { aim, centre, choices, side, press, e } = window.__route;
    const point = (name) => centre(choices().find(o => o.name === name));
    await aim(point(a).lerp(point(b), 0.5));
    const hit = window.__plate.world.input.multiPointers[side].ray.pointer.getIntersection()?.object;
    if (hit?.name !== "Control spacing") throw Error("Gap between " + a + " and " + b + " hit " + hit?.name);
    const before = [e.controls.state.hidden, e.controls.state.task, e.controls.state.selected].join("/");
    await press();
    const after = [e.controls.state.hidden, e.controls.state.task, e.controls.state.selected].join("/");
    if (before !== after) throw Error("A missed pinch changed the open controls");
  }, [a, b]);
  const pinchPaint = () => page.evaluate(async () => {
    const { e, side, aim, press } = window.__route;
    await aim(e.relief.anchor(0.44, 0.25));
    const hit = window.__plate.world.input.multiPointers[side].ray.pointer.getIntersection();
    if (hit?.object !== e.controls.pins.surface.object || hit.object.name !== "Unmarked painting")
      throw Error("Painting gesture obstructed by " + hit?.object.name);
    if (!hit.uv || hit.point.distanceTo(e.relief.anchor(hit.uv.x, 1 - hit.uv.y)) > 0.002)
      throw Error("The hand cursor missed the depth of the visible paint");
    await press();
  });
  const state = () => page.evaluate(() => window.__route.e.controls.state);
  const machine = (name) =>
    page.waitForFunction(
      (name) => {
        const m = window.__route.e.machine;
        return m.state === name && !m.isTransitioning;
      },
      name,
      { timeout: 60000 },
    );
  await page.evaluate(async () => {
    const { aim, centre, e } = window.__route;
    await aim(centre(e.book.turnTarget.object));
    const target = window.__plate.world.input.multiPointers[window.__route.side].ray.pointer.getIntersection()?.object;
    if (target !== e.book.turnTarget.object) throw Error("Book turn obstructed by " + target?.name);
    if (e.controls.lesson.mesh.visible || e.controls.sheet.root.children.some(o => o.name.includes("Pinch the page")))
      throw Error("The opening gesture should be taught on the leaf");
    if (!e.book.hovered || e.book.lift <= 0) throw Error("The leaf did not lift under the pointing hand");
  });
  // Use the same on-screen control as a reader with this one emulated hand.
  assert.equal(await page.evaluate(() => window.__route.e.room.library.state), "locked");
  assert.equal(await page.evaluate(() => performance.getEntriesByType("resource").some(r => r.name.endsWith("/rooms/studies.webp"))), false);
  await page.getByRole("button", { name: "Pinch", exact: true }).click();
  await machine("page");
  await page.waitForFunction(() => window.__plate.experience.relief);
  const labels = () => page.evaluate(() => window.__route.choices().map((o) => o.name));
  // A reader can discover the painting before pointing at the print.
  await page.evaluate(async () => {
    const { aim, centre, choices } = window.__route;
    await aim(centre(choices().find((o) => o.name === "Menu")));
  });
  assert.deepEqual((await labels()).sort(), ["Menu", "Open painting", "Reading rooms"]);
  await page.waitForFunction(() => window.__route.e.room.mesh.visible && window.__route.e.roomJustEarned);
  assert.equal(await page.evaluate(() => localStorage.getItem("better-books-room:english-quay")), "in-use");
  await select("Reading rooms");
  await page.waitForFunction(() => window.__route.e.controls.roomStudies.naturalWidth > 0);
  assert.deepEqual((await labels()).sort(), ["Back to reading", "Use lamplight"]);
  assert.equal(await page.evaluate(() => window.__route.e.narration.isPlaying), false);
  await select("Use lamplight");
  await page.waitForFunction(() => !window.__route.e.room.mesh.visible);
  await select("Use ballroom");
  await page.waitForFunction(() => window.__route.e.room.mesh.visible);
  await select("Back to reading");
  const summon = await page.evaluate(async () => {
    const { e, d, side, aim, centre, choices, wait } = window.__route;
    const find = (label) => choices().find((o) => o.name === label);
    const icon = find("Menu");
    await aim(centre(e.book.plateTarget.object));
    const atRest = icon.material.map.image.toDataURL();
    await aim(centre(icon));
    const pointed = icon.material.map.image.toDataURL();
    const diameter = icon.geometry.parameters.radius * 2;
    const hand = d.hands[side];
    hand.updatePinchValue(1);
    await wait(200);
    await aim(centre(find("Finish")));
    const menu = e.controls.state.menu;
    hand.updatePinchValue(0);
    await wait(180);
    return { hover: atRest !== pointed, diameter, menu };
  });
  assert(summon.hover && summon.diameter >= 0.12 && summon.diameter <= 0.13);
  assert.equal(summon.menu, "session");
  // At the book the panel sits above the open pages: Resume is not drawn across the passage.
  const resume = await page.evaluate(() => {
    const { e, choices } = window.__route;
    const V = window.__plate.world.camera.position.constructor,
      eye = new V(0, 1.2, 0);
    const elevation = (p) => {
      const d = p.sub(eye);
      return Math.atan2(d.y, Math.hypot(d.x, d.z));
    };
    const tile = choices().find((o) => o.name === "Resume");
    const { width, height } = tile.geometry.parameters;
    const foot = Math.min(...[-1, 1].map((sx) => elevation(tile.localToWorld(new V((sx * width) / 2, -height / 2, 0)))));
    let top = -Infinity;
    for (const name of ["left-page", "right-page"]) {
      const sheet = e.book.root.getObjectByName(name);
      const { width: w, height: h } = sheet.geometry.parameters;
      for (const sx of [-1, 1]) top = Math.max(top, elevation(sheet.localToWorld(new V((sx * w) / 2, h / 2, 0))));
    }
    return { foot, top };
  });
  assert(resume.foot > resume.top, "Resume lies across the open page " + JSON.stringify(resume));
  assert.deepEqual((await labels()).sort(), ["Centre view", "Finish", "Reading rooms", "Resume"]);
  await select("Resume");
  await select("Open painting");
  await machine("inside");
  assert.equal(await page.evaluate(() => window.__route.e.room.mesh.visible), false);
  assert.deepEqual(await labels(), ["Painting tools"]);
  const controlPosition = (name) => page.evaluate((name) => window.__route.choices()
    .find((o) => o.name === name).position.toArray(), name);
  const skyPosition = await controlPosition("Painting tools");
  assert.deepEqual(skyPosition, [-0.24, 0.145, 0]);
  assert(await page.evaluate(() => window.__route.surfaces().some(
    (o) => o.name === "Hint · Painting tools" && o.pointerEvents === "none",
  )));
  await select("Painting tools");
  await page.waitForFunction(() => window.__route.choices().some((o) => o.name === "Play world video"));
  assert.deepEqual((await labels()).sort(), ["Back to book", "Friends", "Hide overlays", "Leave a mark", "Play world video"]);
  await missBetween("Friends", "Leave a mark");
  // Four off-centre rays per icon from this hand at seated elbow height.
  await page.evaluate(async () => {
    const { choices, aim, centre, side, d, wait, e } = window.__route;
    const actual = () => window.__plate.world.input.multiPointers[side].ray.pointer.getIntersection()?.object;
    for (const icon of choices()) {
      for (const [dx, dy] of [[-0.035, 0], [0.035, 0], [0, 0.035], [0, -0.035]]) {
        const at = centre(icon);
        await aim(at.set(at.x + dx, at.y + dy, at.z));
        if (actual() !== icon) throw Error("Off-centre " + icon.name + " hit " + actual()?.name);
      }
    }
    const q = d.quaternion;
    const orientation = [q.x, q.y, q.z, q.w];
    const aimed = actual();
    q.set(0, Math.sin(0.16), 0, Math.cos(0.16));
    await wait(450);
    const moved = actual() !== aimed || e.controls.state.task !== "explore" || e.controls.state.hidden;
    q.set(...orientation);
    await wait(130);
    if (moved) throw Error("Looking around changed the hand target or activated it");
  });
  assert(await page.evaluate(() => {
    const e = window.__route.e;
    return !e.plaque.root.visible && !e.ribbon.root.visible && e.clip.time === 0;
  }));
  // Rehearse the presentation order through real targets before the longer social checks.
  await select("Friends");
  await missBetween("Back to tools", "Maya Chen");
  await missBetween("Maya Chen", "Leo Martin");
  await missBetween("Play world video", "Hide overlays");
  await select("Maya Chen");
  await select("Like 2");
  const commentBeforeFilm = (await state()).selected;
  await select("Play world video");
  await machine("walkin");
  assert.deepEqual(await labels(), ["Return to painting"]);
  assert.deepEqual(await controlPosition("Return to painting"), skyPosition);
  await page.waitForFunction(() => {
    const e = window.__route.e;
    return e.clip.time > 0.3 && e.relief.clipShare === 1 && e.plaque.captionShown;
  });
  if (side === "left") await select("Return to painting");
  else await page.waitForFunction(() => window.__route.e.clip.time > 9);
  await machine("inside");
  assert(await page.evaluate(() => {
    const e = window.__route.e;
    return e.relief.clipShare === 0 && e.relief.growth === 1 && e.relief.smooth === 0 && !e.plaque.root.visible;
  }));
  const afterFilm = await state();
  assert.deepEqual([afterFilm.task, afterFilm.filter, afterFilm.selected], ["thought", "maya", commentBeforeFilm]);
  assert((await labels()).includes("Liked 3"));
  await select("Back to tools");
  await select("Hide overlays");
  assert.deepEqual(await labels(), []);
  const restoreHint = "Hint · Pinch the painting to bring back the tools";
  const visibleSurfaces = () => page.evaluate(() => window.__route.surfaces().map((o) => o.name));
  assert.deepEqual(await visibleSurfaces(), [restoreHint]);
  await page.waitForFunction((name) => !window.__route.surfaces().some((o) => o.name === name), restoreHint);
  assert.deepEqual(await visibleSurfaces(), []);
  await pinchPaint();
  await select("Friends");
  assert.deepEqual((await labels()).sort(), ["Back to tools", "Hide overlays", "Leo Martin", "Maya Chen", "Nia Brooks", "Play world video", "You"]);
  await select("You");
  await select("Leave a mark");
  await select("Cancel");
  await select("Discard draft and continue");
  assert.deepEqual([(await state()).filter, (await state()).selected], ["you", ""]);
  await select("You");
  await select("Maya Chen");
  const mayaMark = (await state()).selected;
  const livePins = () => page.evaluate(() => window.__route.e.controls.pins.root.children
    .filter((o) => o.name.startsWith("Mark · ") && o.visible && o.pointerEvents === "auto")
    .map((o) => o.name).sort());
  const choosePortrait = (id) => page.evaluate(async (id) => {
    const { aim, centre, e, side, press } = window.__route;
    const pin = e.controls.root.getObjectByName("Mark · " + id);
    await aim(centre(pin));
    const hit = window.__plate.world.input.multiPointers[side].ray.pointer.getIntersection()?.object;
    if (hit !== pin) throw Error(pin.name + " obstructed by " + hit?.name);
    await press();
  }, id);
  assert.deepEqual(await livePins(), ["Mark · " + mayaMark]);
  await select("Liked 3");
  assert(!(await labels()).includes("Preview as Maya"));
  await select("Leo Martin");
  assert.equal((await state()).task, "friends");
  assert.deepEqual(await livePins(), ["Mark · hess-leo", "Mark · leo-ridge"]);
  await choosePortrait("hess-leo");
  assert.equal((await state()).selected, "hess-leo");
  await select("Close");
  await choosePortrait("leo-ridge");
  assert.equal((await state()).selected, "leo-ridge");
  await select("Reply");
  await select("I read it differently.");
  if (side === "left") {
    await select("Play world video");
    await machine("walkin");
    await select("Return to painting");
    await machine("inside");
    const draft = await state();
    assert.deepEqual([draft.task, draft.selected, draft.reply], ["reply", "leo-ridge", 1]);
  }
  await select("Hide overlays");
  assert.deepEqual(await visibleSurfaces(), []);
  assert.deepEqual(await livePins(), []);
  await pinchPaint();
  assert.deepEqual([(await state()).selected, (await state()).reply], ["leo-ridge", 1]);
  await select("Maya Chen");
  assert.equal((await state()).selected, mayaMark);
  await select("Leo Martin");
  await select("Upper right");
  assert.deepEqual([(await state()).reply, (await state()).task], [1, "reply"]);
  await select("Cancel");
  await select("Discard draft and continue");
  await select("Close");
  await select("Leo Martin");
  assert.equal((await livePins()).length, 4);
  await choosePortrait(mayaMark);
  assert.equal((await state()).task, "thought");
  assert.equal((await state()).selected, mayaMark);
  await select("Close");
  await select("Back to tools");
  assert.deepEqual(await livePins(), [], "closing the Friends chooser clears its portrait pins");
  await select("Leave a mark");
  // A pinch on the placement instructions must not pass through to the paint.
  await page.evaluate(async () => {
    const { aim, centre, e, press } = window.__route;
    const instruction = e.controls.sheet.root.children.find((o) => o.name.startsWith("Choose a painted detail"));
    await aim(centre(instruction));
    await press();
  });
  assert((await state()).task === "spot", "pinch through instructions");
  await page.evaluate(async () => {
    const { e, aim, press } = window.__route;
    await aim(e.relief.anchor(0.73, 0.36));
    await press();
  });
  assert((await state()).task === "phrase", "no placement");
  assert(!(await labels()).includes("Beautiful"));
  await select("This stayed with me");
  assert.equal((await state()).task, "review");
  await select("Hide overlays");
  const hidden = await page.evaluate(() => {
    const live = [];
    window.__plate.experience.stage.stage.traverse((o) => {
      if (o.pointerEvents === "auto") live.push(o.name);
    });
    return live;
  });
  assert.deepEqual(hidden, ["Unmarked painting"]);
  await page.evaluate(() => window.IWER_DEVICE.updateVisibilityState("visible-blurred"));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.IWER_DEVICE.updateVisibilityState("visible"));
  await page.waitForTimeout(300);
  await pinchPaint();
  assert((await state()).task === "review", "lost draft");
  await select("Back to book");
  await select("Keep editing");
  // A returning presenter may already have left another mark on this plate.
  if (side === "right") await page.evaluate(() => window.__route.e.demo.share({
    id: "earlier-mark", plate: "hess", u: 0.28, v: 0.68, phrase: 4, observation: 1,
  }));
  await select("Share with demo friends");
  const mark = await page.evaluate(() => {
    const e = window.__route.e;
    return e.demo.own("hess").find((m) => m.id === e.controls.state.selected);
  });
  assert(Math.abs(mark.u - 0.73) < 0.025 && Math.abs(mark.v - 0.36) < 0.025, "anchor " + JSON.stringify(mark));
  assert(!(await labels()).some((label) => /Like \d|^Reply$|Reset/.test(label)));
  await select("Preview as Maya");
  assert.deepEqual((await labels()).sort(), ["Hide overlays", "Like 0", "Reply", "Return to You"]);
  assert.deepEqual(await livePins(), ["Mark · " + mark.id]);
  await select("Like 0");
  await select("Reply");
  await select("I noticed that too.");
  if (side === "right") {
    await select("Return to You");
    assert.equal((await state()).task, "thought");
    await select("Preview as Maya");
    assert.deepEqual([(await state()).selected, (await state()).reply], [mark.id, 0]);
  }
  const recovered = await page.evaluate(async (side) => {
    const { e, d, wait } = window.__route,
      hand = d.hands[side];
    hand.connected = false;
    await wait(250);
    hand.updatePinchValue(1);
    hand.connected = true;
    await wait(300);
    const task = e.controls.state.task;
    hand.updatePinchValue(0);
    await wait(200);
    return { task, choice: e.controls.state.reply };
  }, side);
  assert.deepEqual(recovered, { task: "reply", choice: 0 });
  await select("Post reply");
  await select("Edit reply");
  await select("That changes how I see it.");
  await select("Post reply");
  await select("Return to You");
  assert.deepEqual([(await state()).selected, (await state()).task], [mark.id, "thread"]);
  assert(!(await labels()).includes("Edit reply"));
  const reply = await page.evaluate(() => window.__route.surfaces().map((o) => o.name).join(" "));
  assert(reply.includes("Maya Chen") && reply.includes("That changes how I see it."), "missing response " + reply);
  await select("Back");
  await select("1 reply");
  await select("Back to book");
  await machine("page");
  assert(await page.evaluate(() => window.__route.e.room.mesh.visible && !window.__route.e.roomJustEarned));
  await select("Menu");
  await select("Finish");
  await select("Finish");
  await page.waitForFunction(() => !document.querySelector("#landing").hidden);
  assert((await page.textContent("#enter")) === "Continue", "finish progress");
  await page.click("#enter");
  await page.waitForFunction(() => window.__route.choices().some((o) => o.name === "Continue reading"));
  assert(!(await labels()).includes("Open painting"));
  const paused = await page.evaluate(() => !window.__route.e.narration.isPlaying);
  assert(paused, "Return resumed before Continue reading");
  await select("Continue reading");
  assert((await labels()).includes("Open painting"));
  await page.evaluate(async () => {
    const { aim, centre, e, press } = window.__route;
    await aim(centre(e.book.plateTarget.object));
    await press();
  });
  await machine("inside");
  await pinchPaint();
  await select("Back to book");
  await machine("page");
  await select("Menu");
  await select("Centre view");
  await select("Centre view");
  await page.evaluate(() => window.__plate.world.exitXR());
  await page.waitForFunction(() => !document.querySelector("#landing").hidden);
  await page.reload();
  await page.waitForFunction(() => window.__plate?.experience.demo);
  const result = await page.evaluate((id) => ({
    persona: window.__plate.experience.demo.persona,
    mark: window.__plate.experience.demo.own("hess").find((m) => m.id === id),
    publicProgress: localStorage.getItem("borodino-plate-progress"),
    publicMarks: localStorage.getItem("borodino-plate"),
  }), mark.id);
  assert(result.persona === "you" && result.mark.replies.maya === 2 && result.mark.likes.join() === "maya", "reload");
  assert(result.publicMarks === sentinel && result.publicProgress === "public progress", "public storage changed");
  for (const label of ["Credits", "Privacy"]) {
    await page.getByRole("link", { name: label, exact: true }).click();
    assert.equal(new URL(page.url()).search, "");
    if (label === "Credits") await page.getByText(/Generated with LingBot World 2 on Reactor/).waitFor();
    await page.getByRole("link", { name: "Back to the book" }).click();
    assert.equal(new URL(page.url()).href, origin + "/");
    await page.waitForFunction(() => window.__plate?.experience.demo);
    assert.equal(await page.textContent("#enter"), "Continue");
  }
  await page.locator("#demo-reset summary").click();
  assert(await page.evaluate(() => window.__plate.experience.demo.canReset));
  await page.click("#confirm-demo-reset");
  assert.equal(await page.locator("#demo-reset").isVisible(), false);
  assert.equal(await page.textContent("#enter"), "Continue");
  assert.equal(await page.evaluate(() => window.__plate.experience.demo.own("hess").length), 0);
  assert.equal(await page.evaluate(() => window.__plate.experience.room.library.state), "in-use");
  assert.equal(await page.evaluate(() => localStorage.getItem("borodino-plate")), sentinel);
  assert.deepEqual(errors, []);
  assert(requests.length === 0, requests.join("\n"));
  return { mark: result.mark, requests, finished: true };
}

// The study board and the Quest panels share these surfaces and transitions.
async function study(page) {
  await page.goto(origin + "/studies/hands-first/index.html");
  const scene = page.locator("#scene");
  const card = scene.locator(".annotation");
  const press = (name, area = scene) => area.getByRole("button", { name, exact: true }).click();
  await press("Open the illustrated plate");
  await press("Painting tools");
  await press("Friends");
  await press("Maya Chen, 1 comment");
  assert.match(await card.innerText(), /people at the edge/);
  await press("Back to tools");
  await press("Leave a mark");
  await press("Use centre");
  await press("This stayed with me");
  await press("Share with demo friends");
  await press("Preview as Maya", card);
  await press("Like 0", card);
  await press("Reply", card);
  await press("I noticed that too.", card);
  await press("Post reply", card);
  await press("Return to You", card);
  assert.match(await card.innerText(), /Maya Chen · Reply/);
  assert.match(await card.innerText(), /I noticed that too/);
  assert.equal(await card.getByRole("button", { name: "Edit reply" }).count(), 0);
  await press("Back to book", card);
  assert(await scene.getByRole("button", { name: "Open the illustrated plate" }).isVisible());
}

const playwright = await import(process.argv[2] ? pathToFileURL(resolve(process.argv[2])).href : "playwright");
const browser = await playwright.chromium.launch({
  channel: "chrome",
  args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
  for (const side of ["left", "right"]) {
    const context = await browser.newContext({ ignoreHTTPSErrors: true });
    try {
      const result = await visit(await context.newPage(), side);
      console.log(side, result);
    } finally {
      await context.close();
    }
  }
  const pair = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    console.log("Hands", await hands(await pair.newPage(), origin));
  } finally {
    await pair.close();
  }
  const gaze = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 } });
  try {
    await gazeVisit(await gaze.newPage(), origin);
    console.log("Eye aiming ran from the opening leaf through Friends, the film and hand recovery.");
  } finally {
    await gaze.close();
  }
  const phone = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
  try {
    await touchVisit(await phone.newPage(), origin);
    console.log("The portrait touch reader framed the leaf and earned the room on tap.");
  } finally {
    await phone.close();
  }
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 } });
  try {
    console.log("Recovery", await recovery(await context.newPage(), origin));
    console.log("Film", await filmHoldsStory(await context.newPage(), origin));
    console.log("Parked reply", await parkedReply(await context.newPage(), origin));
    await study(await context.newPage());
    console.log("Study completed through Maya’s reply and the return to the book.");
  } finally {
    await context.close();
  }
} finally {
  await browser.close();
}
