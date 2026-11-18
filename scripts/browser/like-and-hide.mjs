// Run against npm run dev with an installed Playwright and Chromium.
// node scripts/browser/like-and-hide.mjs [path-to-playwright/index.mjs]
import { recovery } from "./recovery.mjs";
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
  await page.goto(
    origin + "/?walkin=1&liftSeconds=.4&openSeconds=.5&holdSeconds=.3&closeSeconds=.4&returnSeconds=.3&fadeSeconds=.2&hotspotDelaySeconds=.2",
  );
  await page.click("#demo-entry");
  await page.waitForFunction(() => window.__plate?.experience.demo);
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
    navigator.xr.requestSession = (...args) => {
      navigator.xr.requestSession = request;
      return Promise.reject(new DOMException("Browser test denial", "NotAllowedError"));
    };
  });
  await page.click("#enter");
  await page.waitForFunction(() => document.querySelector("#enter").textContent === "Retry");
  await page.click("#enter");
  await page.waitForFunction(() => window.__plate.world.session && window.__plate.seat.recentreCount);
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
  const pinchPaint = () => page.evaluate(async () => {
    const { e, side, aim, press } = window.__route;
    await aim(e.relief.anchor(0.44, 0.25));
    const hit = window.__plate.world.input.multiPointers[side].ray.pointer.getIntersection()?.object;
    if (hit !== e.controls.pins.surface.object || hit.name !== "Unmarked painting")
      throw Error("Painting gesture obstructed by " + hit?.name);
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
      { timeout: 12000 },
    );
  await page.evaluate(async () => {
    const { aim, centre, e } = window.__route;
    await aim(centre(e.book.turnTarget.object));
    const target = window.__plate.world.input.multiPointers[window.__route.side].ray.pointer.getIntersection()?.object;
    if (target !== e.book.turnTarget.object) throw Error("Book turn obstructed by " + target?.name);
  });
  // Use the same on-screen control as a reader with this one emulated hand.
  await page.getByRole("button", { name: "Pinch", exact: true }).click();
  await machine("page");
  await page.waitForFunction(() => window.__plate.experience.relief);
  const labels = () => page.evaluate(() => window.__route.choices().map((o) => o.name));
  // A reader can discover the painting before pointing at the print.
  await page.evaluate(async () => {
    const { aim, centre, choices } = window.__route;
    await aim(centre(choices().find((o) => o.name === "Menu")));
  });
  assert.deepEqual((await labels()).sort(), ["Menu", "Open painting"]);
  const summon = await page.evaluate(async () => {
    const { e, d, side, aim, centre, choices, wait } = window.__route;
    const find = (label) => choices().find((o) => o.name === label);
    const icon = find("Menu");
    await aim(centre(e.book.plateTarget.object));
    const atRest = icon.material.map.image.toDataURL();
    await aim(centre(icon));
    const pointed = icon.material.map.image.toDataURL();
    const { width, height } = icon.geometry.parameters;
    const hand = d.hands[side];
    hand.updatePinchValue(1);
    await wait(200);
    await aim(centre(find("Finish")));
    const menu = e.controls.state.menu;
    hand.updatePinchValue(0);
    await wait(180);
    return { hover: atRest !== pointed, width, height, menu };
  });
  assert(summon.hover && summon.width === summon.height && summon.width >= 0.1 && summon.width <= 0.13);
  assert.equal(summon.menu, "session");
  assert(!(await labels()).includes("Back to book"));
  await select("Resume");
  await select("Open painting");
  await machine("inside");
  assert.deepEqual(await labels(), ["Painting tools"]);
  await pinchPaint();
  assert.deepEqual((await labels()).sort(), ["Friends", "Hide overlays", "Leave a mark", "Menu"]);
  await pinchPaint();
  assert.deepEqual(await labels(), ["Painting tools"]);
  await select("Painting tools");
  await select("Menu");
  await select("Demo preview");
  assert(!(await labels()).includes("Reset demo activity"));
  await select("Back");
  await select("Learn");
  await select("The painting");
  await select("Hide overlays");
  assert((await state()).hidden, "note hide");
  await select("Show overlays");
  await select("Close");
  await select("Menu");
  await select("Read & explore");
  assert(!(await labels()).includes("Previous"));
  await select("Next");
  await select("Return to painting");
  await select("Friends");
  assert.deepEqual((await labels()).sort(), ["Hide overlays", "Leo Martin", "Maya Chen", "Menu", "Nia Brooks", "You"]);
  await select("You");
  assert((await labels()).includes("Leave a mark"));
  await select("All friends");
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
  await select("Like 2");
  await select("Liked 3");
  await select("Menu");
  await select("Leave a mark");
  await select("Cancel");
  await select("Discard draft and continue");
  assert.deepEqual([(await state()).filter, (await state()).selected], ["maya", mayaMark]);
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
  await select("Hide overlays");
  assert.deepEqual(await labels(), ["Show overlays"]);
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
  await select("All friends");
  assert.equal((await livePins()).length, 4);
  await choosePortrait(mayaMark);
  assert.equal((await state()).task, "thought");
  assert.equal((await state()).selected, mayaMark);
  await select("Close");
  await select("Menu");
  await select("Hide friends");
  assert.deepEqual(await livePins(), [], "closing the Friends chooser clears its portrait pins");
  await select("Leave a mark");
  // A pinch on the placement instructions must not pass through to the paint.
  await page.evaluate(async () => {
    const { aim, centre, e, press } = window.__route;
    const instruction = e.controls.sheet.root.children.find((o) => o.name.startsWith("Point at a painted detail"));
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
  await select("This stayed with me");
  await select("Skip");
  await select("Hide overlays");
  const hidden = await page.evaluate(() => {
    const live = [];
    window.__plate.experience.stage.stage.traverse((o) => {
      if (o.pointerEvents === "auto") live.push(o.name);
    });
    return live;
  });
  assert.deepEqual(hidden.sort(), ["Show overlays", "Unmarked painting"]);
  await page.evaluate(() => window.IWER_DEVICE.updateVisibilityState("visible-blurred"));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.IWER_DEVICE.updateVisibilityState("visible"));
  await page.waitForTimeout(300);
  await select("Show overlays");
  assert((await state()).task === "review", "lost draft");
  await select("Menu");
  await select("Back to book");
  await select("Keep editing");
  await select("Share with demo friends");
  const mark = await page.evaluate(() => window.__route.e.demo.own("hess")[0]);
  assert(Math.abs(mark.u - 0.73) < 0.025 && Math.abs(mark.v - 0.36) < 0.025, "anchor " + JSON.stringify(mark));
  await select("Menu");
  await select("Demo preview");
  assert((await labels()).includes("Reset demo activity"));
  await select("Preview as Maya");
  await select("Menu");
  await select("Demo preview");
  assert.deepEqual((await labels()).sort(), ["Back", "Hide overlays", "Reset demo activity", "Return to You"]);
  await select("Back");
  await select("Resume");
  await select("You");
  await select("Like 0");
  await select("Reply");
  await select("I noticed that too.");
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
  await select("1 reply");
  const reply = await page.evaluate(() => window.__route.surfaces().map((o) => o.name).join(" "));
  assert(reply.includes("Maya Chen") && reply.includes("That changes how I see it."), "missing response " + reply);
  await select("Back");
  await select("Close");
  await select("All friends");
  await select("Menu");
  await select("Hide friends");
  await select("Menu");
  await select("World preview · 10 seconds");
  await machine("walkin");
  await select("Menu");
  const held = await page.evaluate(() => {
    const r = window.__route,
      e = r.e;
    const a = e.clip.video.paused;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    return a && e.clip.video.paused;
  });
  assert(held, "menu/absence hold");
  await select("Resume");
  await select("Return to painting");
  await machine("inside");
  if ((await labels()).includes("Painting tools")) await pinchPaint();
  await select("Menu");
  await select("Back to book");
  await machine("page");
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
  await select("Menu");
  await select("Back to book");
  await machine("page");
  await select("Menu");
  await select("Help");
  await select("Back");
  await select("Centre view");
  await select("Centre view");
  await page.evaluate(() => window.__plate.world.exitXR());
  await page.waitForFunction(() => !document.querySelector("#landing").hidden);
  await page.reload();
  await page.waitForFunction(() => window.__plate?.experience.demo);
  const result = await page.evaluate(() => ({
    persona: window.__plate.experience.demo.persona,
    mark: window.__plate.experience.demo.own("hess")[0],
    publicProgress: localStorage.getItem("borodino-plate-progress"),
    publicMarks: localStorage.getItem("borodino-plate"),
  }));
  assert(result.persona === "you" && result.mark.replies.maya === 2 && result.mark.likes.join() === "maya", "reload");
  assert(result.publicMarks === sentinel && result.publicProgress === "public progress", "public storage changed");
  for (const label of ["Credits", "Privacy"]) {
    await page.getByRole("link", { name: label, exact: true }).click();
    assert.equal(new URL(page.url()).searchParams.get("social"), "demo");
    await page.getByRole("link", { name: "Back to the book" }).click();
    await page.waitForFunction(() => window.__plate?.experience.demo);
    assert.equal(await page.textContent("#enter"), "Continue");
  }
  assert.deepEqual(errors, []);
  assert(requests.length === 0, requests.join("\n"));
  return { mark: result.mark, requests, held, finished: true };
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
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 900 } });
  try {
    console.log("Recovery", await recovery(await context.newPage(), origin));
  } finally {
    await context.close();
  }
} finally {
  await browser.close();
}
