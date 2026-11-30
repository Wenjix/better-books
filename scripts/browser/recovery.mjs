// Additional assertions against a local dev page with real rendering and media.
// Called by like-and-hide.mjs in a disposable browser context.
import assert from "node:assert/strict";

export async function touchVisit(page, origin) {
  await page.goto(origin + "/?mode=desktop");
  await page.waitForFunction(() => !document.querySelector("#enter").disabled);
  assert.equal(await page.textContent("#enter"), "Enter");
  assert.match(await page.locator("#entry-gesture").innerText(), /tap the right page/i);
  await page.locator("#enter").tap();
  await page.waitForFunction(() => window.__plate?.world.camera.zoom < 1 && document.querySelector("#landing").hidden);
  const point = await page.evaluate(() => {
    const { world, experience } = window.__plate;
    const leaf = experience.book.turnTarget.object, v = world.camera.position.clone();
    const vertices = leaf.geometry.getAttribute("position");
    for (let i = 0; i < vertices.count; i++) {
      leaf.localToWorld(v.fromBufferAttribute(vertices, i)).project(world.camera);
      if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1) throw Error("The opening leaf is clipped in portrait");
    }
    leaf.getWorldPosition(v).project(world.camera);
    return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2];
  });
  await page.touchscreen.tap(...point);
  await page.waitForFunction(() => document.documentElement.dataset.state === "page" &&
    localStorage.getItem("better-books-room:english-quay") === "in-use");
}

export async function recovery(page, origin = "https://localhost:8081") {
  await page.route(/\/api\/|marks-snapshot|facebook\.com/, (route) => route.abort());
  await page.goto(
    origin + "/?mode=desktop&state=page&liftSeconds=4&openSeconds=.4&holdSeconds=.4&closeSeconds=.3&fadeSeconds=.2&returnSeconds=.3",
  );
  await page.waitForFunction(() => window.__plate?.experience.relief);
  assert.match(await page.locator("#entry-gesture").innerText(), /click/i);
  assert.equal(await page.evaluate(() => window.__plate.experience.room.library.state), "locked", "debug jump awarded a room");
  await page.click("#enter");
  async function pick(label, targetPage = page) {
    const point = await targetPage.evaluate((label) => {
      const { world, experience: e } = window.__plate;
      const o = e.controls.sheet.root.children.find((o) => o.name === label && o.pointerEvents === "auto");
      if (!o) throw Error("Missing " + label + " among " + e.controls.sheet.root.children.map((o) => o.name));
      const p = o.getWorldPosition(world.camera.position.clone()).project(world.camera);
      return [((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2];
    }, label);
    await targetPage.mouse.click(...point);
    await targetPage.waitForTimeout(80);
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
    (await page.evaluate(() => JSON.parse(localStorage.getItem("better-books-reading-progress")).state)) === "page",
  );
  await page.click("#enter");
  await pick("Continue reading");
  await page.waitForFunction(
    () => window.__plate.experience.machine.state === "page" && window.__plate.experience.relief,
  );
  assert(await page.evaluate(() => window.__plate.experience.room.library.state === "in-use" && !window.__plate.experience.roomJustEarned),
    "returning readers should receive their earned room without replaying the award");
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
  assert.equal(await page.evaluate(() => window.__plate.experience.room.library.state), "in-use");
  const clipURL = origin + "/?mode=desktop&state=inside";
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
  // The first painting toolbar offers both features in the same visit.
  await pick("Painting tools");
  await pick("Friends");
  await pick("Maya Chen");
  await pick("Back to tools");
  await pick("Play world video");
  await page.waitForFunction(() => window.__plate.experience.clip.time > 0.3);
  const pausedAt = await page.evaluate(() => {
    const e = window.__plate.experience;
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
    return { paused: e.clip.video.paused, time: e.clip.time };
  });
  assert(pausedAt.paused, "absence pauses the film");
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction((time) => window.__plate.experience.clip.time > time, pausedAt.time);
  await pick("Return to painting");
  await inside();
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
  // The demo's painting dock has Back to book where the regular reader has Menu: open that same Painting menu directly.
  const paintingMenu = () => page.evaluate(() => {
    const c = window.__plate.experience.controls;
    c.change(() => c.menu("more"));
  });
  await paintingMenu();
  await pick("Learn");
  await pick("The painting");
  assert.equal(await page.evaluate(() => window.__plate.experience.notes.openNote?.id), "the-painting");
  await paintingMenu();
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
    await pick("Painting tools", disabledStorage);
    const availableTools = await disabledStorage.evaluate(() => window.__plate.experience.controls.sheet.root.children
      .filter((o) => o.userData.actionable).map((o) => o.name).sort());
    assert.deepEqual(availableTools, ["Back to book", "Friends", "Hide overlays", "Leave a mark", "Retry world video"]);
    await pick("Friends", disabledStorage);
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
  // An empty painting pinch summons the toolbar. A look-drag only changes the view.
  await page.goto(origin + "/?mode=desktop&state=inside");
  await page.waitForFunction(() => window.__plate?.experience.relief);
  await page.click("#enter");
  await page.waitForFunction(() => {
    const { experience, world } = window.__plate;
    const p = experience.relief.anchor(0.44, 0.25).project(world.camera);
    return experience.controls.sheet.root.getObjectByName("Painting tools") && Math.abs(p.y) < 0.78;
  });
  const bareSpot = () => page.evaluate(() => {
    const { world, experience } = window.__plate;
    const p = experience.relief.anchor(0.44, 0.25).project(world.camera);
    return [(1 + p.x) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
  });
  const [x, y] = await bareSpot();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 56, y + 12, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => {
    const c = window.__plate.world.camera;
    return Math.abs(c.getWorldDirection(c.position.clone()).x) > 0.02;
  });
  assert(await page.evaluate(() => window.__plate.experience.controls.state.hidden));
  const [startX, startY] = await bareSpot();
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 40, startY, { steps: 6 });
  await page.waitForTimeout(90);
  await page.mouse.move(startX, startY, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(90);
  assert(await page.evaluate(() => window.__plate.experience.controls.state.hidden), "out-and-back look drag opened tools");
  for (const hidden of [false, true]) {
    await page.mouse.click(...await bareSpot(), { delay: 90 });
    await page.waitForFunction(hidden => window.__plate.experience.controls.state.hidden === hidden, hidden);
  }
  assert(await page.evaluate(() => {
    const sheet = window.__plate.experience.controls.sheet.root;
    const hint = sheet.getObjectByName("Hint · Click the painting to bring back the tools");
    return hint?.visible && hint.pointerEvents === "none" && sheet.children.length === 1;
  }));
  await page.mouse.click(...await bareSpot(), { delay: 90 });
  await page.waitForFunction(() => !!window.__plate.experience.controls.sheet.root.getObjectByName("Friends"));
  // Load another title with no room milestone. Its opening spread still has
  // access to the reader's collection. A broken panorama can be retried there.
  await page.route("**/content/book.json", async (route) => {
    const book = await (await route.fetch()).json();
    delete book.roomPassage;
    await route.fulfill({ json: { ...book, title: "Another volume", plate: "test" } });
  });
  let offline = true;
  await page.route("**/content/rooms/english-quay.webp", route => offline ? route.abort() : route.continue());
  await page.goto(origin + "/?mode=desktop");
  await page.waitForFunction(() => window.__plate?.experience.room.status === "unavailable");
  await page.click(await page.locator("#start-again").isVisible() ? "#start-again" : "#enter");
  await pick("Menu");
  await pick("Reading rooms");
  assert(await page.evaluate(() => !window.__plate.experience.room.passageRoom && window.__plate.experience.room.library.state === "in-use"));
  offline = false;
  await pick("Retry room");
  await page.waitForFunction(() => window.__plate.experience.room.mesh.visible);
  await pick("Back to reading");
  assert.equal(await page.evaluate(() => window.__plate.experience.machine.state), "book");

  // Reproduce an existing reader's visit, including a slow first video request and a successful retry.
  const oldVisit = await page.context().browser().newContext({ ignoreHTTPSErrors: true });
  let finishFirstRequest;
  const waitForFailure = new Promise(resolve => { finishFirstRequest = resolve; });
  try {
    const returning = await oldVisit.newPage();
    await returning.goto(origin + "/privacy.html");
    await returning.evaluate(() => {
      localStorage.setItem("better-books-room:english-quay", "in-use");
      localStorage.setItem("borodino-plate-progress", JSON.stringify({
        state: "inside", book: "hess", plate: "lejeune", opened: ["hess", "lejeune"],
        narration: 18.5, savedAt: "2026-11-17T22:00:00Z",
      }));
    });
    await returning.route("**/content/plates/hess/walkin.mp4", async route => {
      await waitForFailure;
      await route.abort();
    }, { times: 1 });
    await returning.goto(origin + "/?mode=desktop");
    await returning.getByRole("button", { name: "Continue", exact: true }).click();
    await returning.waitForFunction(() => window.__plate?.experience.machine.state === "inside");
    await pick("Continue reading", returning);
    await pick("Painting tools", returning);
    const tool = name => returning.waitForFunction(name =>
      !!window.__plate.experience.controls.sheet.root.getObjectByName(name), name);
    await tool("Friends");
    await tool("Loading video…");
    assert.equal(await returning.evaluate(() => window.__plate.experience.room.library.state), "in-use");
    finishFirstRequest();
    await tool("Retry world video");
    await pick("Retry world video", returning);
    await tool("Play world video");
    await pick("Play world video", returning);
    await returning.waitForFunction(() => window.__plate.experience.clip.time > 0.25);
  } finally {
    finishFirstRequest();
    await oldVisit.close();
  }
  return {
    transition: during,
    checkpoint: "page",
    startAgain: reset.state,
    clip: "entry return, failed playback and completion race",
    fallback: "storage and portraits unavailable",
    painting: "empty paint opens and closes tools after a look-drag",
    room: "restored secondary-plate bookmark and room, alternate book and successful panorama retry",
    video: "loading indicator, retry and playback from the migrated painting",
  };
}

/** The world video borrows the painting, not the story: a story paused by an open comment stays paused through the film. */
export async function filmHoldsStory(page, origin = "https://localhost:8081") {
  await page.route(/\/api\/|marks-snapshot|facebook\.com/, (route) => route.abort());
  await page.goto(origin + "/?mode=desktop&state=page&liftSeconds=.5&openSeconds=.4&holdSeconds=.4");
  await page.waitForFunction(() => window.__plate?.experience.relief);
  await page.click("#enter");
  const pick = async (label) => {
    const point = await page.evaluate((label) => {
      const { world, experience: e } = window.__plate;
      const o = e.controls.sheet.root.children.find((o) => o.name === label && o.pointerEvents === "auto");
      if (!o) throw Error("Missing " + label + " among " + e.controls.sheet.root.children.map((o) => o.name));
      const p = o.getWorldPosition(world.camera.position.clone()).project(world.camera);
      return [((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2];
    }, label);
    await page.mouse.click(...point);
    await page.waitForTimeout(80);
  };
  const story = () => page.evaluate(() => {
    const e = window.__plate.experience;
    return { narration: e.narration.isPlaying, voice: !!e.voice?.isPlaying, clip: e.clip?.time ?? 0 };
  });
  await page.waitForFunction(() => window.__plate.experience.narration.isPlaying);
  await pick("Open painting");
  await page.waitForFunction(() => {
    const e = window.__plate.experience;
    return e.machine.state === "inside" && !e.machine.isTransitioning && e.clipAvailable;
  });
  if (await page.evaluate(() => window.__plate.experience.controls.state.hidden)) await pick("Painting tools");
  await pick("Friends");
  await pick("Maya Chen");
  await page.waitForTimeout(400);
  const underComment = await story();
  assert(!underComment.narration && !underComment.voice, "an open comment pauses the story " + JSON.stringify(underComment));
  await pick("Play world video");
  await page.waitForFunction(() => window.__plate.experience.clip.time > 1.2);
  const duringFilm = await story();
  assert(!duringFilm.narration && !duringFilm.voice, "the story played over the film " + JSON.stringify(duringFilm));
  await pick("Return to painting");
  await page.waitForFunction(() => {
    const e = window.__plate.experience;
    return e.machine.state === "inside" && !e.machine.isTransitioning;
  });
  await page.waitForTimeout(400);
  const afterFilm = await story();
  assert(!afterFilm.narration && !afterFilm.voice, "the comment still open, the story stays paused " + JSON.stringify(afterFilm));
  return { underComment, duringFilm, afterFilm };
}

/** A reply put away with its comment is not lost by leaving the painting without being asked. */
export async function parkedReply(page, origin = "https://localhost:8081") {
  await page.route(/\/api\/|marks-snapshot|facebook\.com/, (route) => route.abort());
  await page.goto(origin + "/?mode=desktop&state=inside");
  await page.waitForFunction(() => window.__plate?.experience.relief);
  await page.click("#enter");
  const pick = async (label) => {
    const point = await page.evaluate((label) => {
      const { world, experience: e } = window.__plate;
      let o;
      e.controls.sheet.root.traverseVisible((c) => { if (!o && c.name === label && c.pointerEvents === "auto") o = c; });
      if (!o) throw Error("Missing " + label);
      const p = o.getWorldPosition(world.camera.position.clone()).project(world.camera);
      return [((1 + p.x) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2];
    }, label);
    await page.mouse.click(...point);
    await page.waitForTimeout(120);
  };
  const ui = () => page.evaluate(() => {
    const { experience: e } = window.__plate;
    return { task: e.controls.state.task, reply: e.controls.state.reply, menu: e.controls.state.menu, state: e.machine.destination };
  });
  await page.waitForFunction(() => {
    const m = window.__plate.experience.machine;
    return m.state === "inside" && !m.isTransitioning;
  });
  if (await page.evaluate(() => window.__plate.experience.controls.state.hidden)) await pick("Painting tools");
  await pick("Friends");
  await pick("Maya Chen");
  await pick("Reply");
  await pick("I noticed that too.");
  await pick("Back to tools");
  await pick("Back to book");
  const asked = await ui();
  assert.deepEqual(asked, { task: "explore", reply: null, menu: "discard", state: "inside" }, "Back to book left a parked reply without asking");
  await pick("Keep editing");
  await pick("Friends");
  await pick("Maya Chen");
  const kept = await ui();
  assert.deepEqual(kept, { task: "reply", reply: 0, menu: null, state: "inside" }, "the parked reply came back");
  await pick("Back to tools");
  await pick("Back to book");
  await pick("Discard draft and continue");
  await page.waitForFunction(() => window.__plate.experience.machine.destination === "page");
  return { asked, kept };
}
