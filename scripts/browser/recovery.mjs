// Additional assertions against a local dev page with real rendering and media.
// Called by like-and-hide.mjs in a disposable browser context.
import assert from "node:assert/strict";

export async function recovery(page) {
  await page.route(/\/api\/|marks-snapshot|facebook\.com/, (route) => route.abort());
  await page.goto(
    "https://localhost:8081/?social=demo&mode=desktop&state=page&walkin=1&liftSeconds=4&openSeconds=.4&holdSeconds=.4&closeSeconds=.3&fadeSeconds=.2&returnSeconds=.3",
  );
  await page.waitForFunction(() => window.__plate?.experience.relief);
  await page.click("#enter");
  // The page forgets this helper each time it is loaded afresh.
  const install = () =>
    page.evaluate(() => {
      window.__testClickPoint = (label) => {
        const { world, experience: e } = window.__plate;
        const o = e.controls.sheet.root.children.find((o) => o.name === label && o.pointerEvents === "auto");
        if (!o) throw Error("Missing " + label + " among " + e.controls.sheet.root.children.map((o) => o.name));
        const p = o.getWorldPosition(world.camera.position.clone()).project(world.camera);
        return [((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2];
      };
    });
  await install();
  async function pick(label) {
    await page.mouse.click(...(await page.evaluate((label) => window.__testClickPoint(label), label)));
    await page.waitForTimeout(80);
  }
  await pick("Open painting");
  await pick("Menu");
  const during = await page.evaluate(async () => {
    const e = window.__plate.experience;
    const before = e.relief.lift;
    await new Promise((r) => setTimeout(r, 250));
    const underMenu = e.relief.lift;
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
    const paused = !e.narration.isPlaying;
    await new Promise((r) => setTimeout(r, 300));
    const absent = e.relief.lift;
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
    return { before, underMenu, absent, held: paused && !e.narration.isPlaying };
  });
  assert(during.underMenu > during.before && during.absent === during.underMenu && during.held, JSON.stringify(during));
  await pick("Back to book");
  await page.waitForFunction(() => {
    const m = window.__plate.experience.machine;
    return m.state === "page" && !m.isTransitioning;
  });
  // Finish a second lift before its boundary. Continue must restore the page checkpoint.
  await page.evaluate(() => window.__plate.experience.liftPlate());
  await pick("Menu");
  await pick("Finish");
  await pick("Finish");
  assert(
    (await page.evaluate(() => JSON.parse(localStorage.getItem("borodino-social-demo-progress")).state)) === "page",
  );
  await page.click("#enter");
  await pick("Continue reading");
  await page.waitForFunction(
    () => window.__plate.experience.machine.state === "page" && window.__plate.experience.relief,
  );
  // Start again returns to the real title spread and keeps committed social activity in memory.
  await page.evaluate(() => window.__plate.experience.finish());
  const kept = await page.evaluate(() => {
    const demo = window.__plate.experience.demo;
    return demo.share({ id: "retained", plate: "hess", u: 0.5, v: 0.4, phrase: 2, observation: null }).id;
  });
  await page.click("#start-again");
  const reset = await page.evaluate(() => {
    const e = window.__plate.experience;
    return { state: e.machine.state, saved: e.progress(), mark: e.demo.own("hess")[0]?.id };
  });
  assert.deepEqual(reset, { state: "book", saved: null, mark: kept });
  const clipURL = "https://localhost:8081/?social=demo&mode=desktop&state=inside&walkin=1";
  await page.goto(clipURL);
  await page.waitForFunction(() => window.__plate?.experience.clipAvailable);
  await page.click("#enter");
  const inside = () =>
    page.waitForFunction(() => {
      const e = window.__plate.experience;
      return (
        e.machine.state === "inside" &&
        !e.machine.isTransitioning &&
        e.relief.clipShare === 0 &&
        e.relief.growth === 1 &&
        e.relief.smooth === 0
      );
    });
  // Request return on the same task that starts entry.
  await page.evaluate(() => {
    const e = window.__plate.experience;
    e.stepIn();
    e.navigate("painting");
  });
  await inside();
  await page.evaluate(() => {
    const e = window.__plate.experience;
    e.clip.video.play = () => Promise.reject(new DOMException("Test playback failure", "NotSupportedError"));
    e.stepIn();
  });
  await page.waitForFunction(() => window.__plate.experience.clip.failed);
  await inside();
  // A return racing the clip's normal ending converges on the same restoration.
  await page.evaluate(() => {
    const e = window.__plate.experience;
    delete e.clip.video.play;
    e.stepIn();
  });
  await page.waitForFunction(() => window.__plate.experience.machine.state === "walkin");
  await page.evaluate(() => {
    const e = window.__plate.experience;
    e.clip.video.currentTime = e.clip.walkin.seconds - 0.01;
    e.navigate("painting");
  });
  await inside();
  // A note left open at Finish is closed when the reader continues: the ribbon and the other rings are not left put away.
  await install();
  await pick("Menu");
  await pick("Learn");
  await pick("The painting");
  assert.equal(await page.evaluate(() => window.__plate.experience.notes.openNote?.id), "the-painting");
  await pick("Menu");
  await pick("Session");
  await pick("Finish");
  await pick("Finish");
  await page.click("#enter");
  await pick("Continue reading");
  const continued = await page.evaluate(() => {
    const e = window.__plate.experience;
    return { note: e.notes.openNote, task: e.controls.state.task, state: e.machine.state };
  });
  assert.deepEqual(continued, { note: null, task: "explore", state: "inside" });
  const disabledStorage = await page.context().newPage();
  try {
    await disabledStorage.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("Test storage denial", "SecurityError");
      };
    });
    await disabledStorage.route("**/content/demo/profiles.webp", (r) => r.abort());
    await disabledStorage.goto(clipURL + "&fail=walkin");
    await disabledStorage.waitForFunction(() => window.__plate?.experience.machine.state === "inside");
    await disabledStorage.click("#enter");
    const fallback = await disabledStorage.evaluate(() => {
      const e = window.__plate.experience;
      const mark = e.demo.share({ id: "memory-only", plate: "hess", u: 0.43, v: 0.55, phrase: 0, observation: null });
      e.controls.refresh();
      return {
        mark: mark?.id,
        status: e.demo.status,
        portraits: e.controls.sheet.portraits.naturalWidth,
        clip: e.clipAvailable,
      };
    });
    assert.deepEqual(fallback, { mark: "memory-only", status: "Saved for this visit.", portraits: 0, clip: false });
  } finally {
    await disabledStorage.close();
  }
  return {
    transition: during,
    checkpoint: "page",
    startAgain: reset.state,
    clip: "entry return, failed playback and completion race",
    fallback: "storage and portraits unavailable",
  };
}
