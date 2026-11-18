(() => {
  "use strict";
  const studies = {
    book: {
      name: "Tipped-in plate",
      title: "Open the illustration",
      idea: "Pinch the illustrated page to open the painting. Pinch an empty spot on the canvas or the small three dots below it to reveal the tools.",
      steps: [["opened", "Open the Borodino plate."], ["friends", "Reveal the tools and choose the two-person icon."]],
      distance: "Book at 0.60 m · painting at 2.00 m. Open painting also works from the forward rail.",
      transferTitle: "Let the object teach the action",
      transfer: "Pocket Lands puts a small world within reach and shows a pair of pinch silhouettes. We borrowed the change of scale and made the first target the reader’s own illustrated page. Either hand can open it from a resting position.",
      risk: "Does the fold invite someone to pull the corner? Count attempts to drag it before the first pinch. Compare page selection with the labelled Open painting control.",
      refs: [
        ["table", "4", "Pocket Lands", "Miniature world and handheld sun"],
        ["lesson", "7", "Pocket Lands", "Paired pinch silhouettes in passthrough"],
      ],
      comparison: "Pinch the illustrated page, then an empty patch of paint. The two-person icon opens Friends.",
      shortcut: "Open the book",
      capture: "folio-study",
      picture: "A tilted open book with the Borodino plate on the right page.",
    },
    rail: {
      name: "Friends on the painting",
      title: "Find a friend’s comment",
      idea: "Pinch Maya’s portrait. Her words open beside the people she noticed on the lower left. Like her comment or choose Reply on that card. Leo stays on the rail when you want to see his two spots.",
      steps: [["found", "Open a comment beside its portrait."], ["liked", "Like the comment on the painting."], ["replied", "Choose a response and post it."]],
      distance: "Friends rail at 1.40 m · comment at 1.88 m · painting at 2.00 m. The comment turns 12° at the selected spot.",
      transferTitle: "Keep the words with the detail",
      transfer: "Pocket Lands gathers tools beside the miniature. The music app shows a short row of round buttons over the desk. Here the people icon opens four faces, and pointing reveals a name. The heart and reply arrow sit beside the comment they act on.",
      risk: "Ask the reader to point out the people Maya described while her card is open. Then ask them to reply and switch to Leo. Watch whether either action draws their attention away from the painting.",
      refs: [
        ["palette", "3", "Pocket Lands", "Hand selecting a tool beside the miniature"],
        ["music-tools", "13", "Tabletop music", "Round tool icons above the score"],
      ],
      comparison: "Maya’s words open at her portrait. Like or reply beside the painted detail, or choose Leo on the rail to see his two spots.",
      shortcut: "Show friends",
      capture: "rail-study",
      picture: "An angled card with Maya’s words, Like and Reply beside her portrait. The friends rail sits below the painting.",
    },
    pin: {
      name: "Your comment",
      title: "Leave your comment",
      idea: "Choose Add comment and pinch a detail. A dashed ring holds your place while you choose a phrase. Save comment puts your portrait there. All friends shows it alongside everyone else’s.",
      steps: [["pointed", "Choose a spot on the painting."], ["phrased", "Pick a phrase for your mark."], ["saved", "Review the draft and save it."]],
      distance: "Point at the painting from 2.00 m. Choose a phrase and save on the sheet at 1.40 m.",
      transferTitle: "Preview the spot before saving",
      transfer: "The music reference shows a ring at the fingertip and a row of tools above the desk. Pocket Lands puts its tools beside the miniature. Our ring stays on the selected detail while the phrase choices move to the rail, so the hand can drop between decisions.",
      risk: "After saving, ask the reader to find their comment again from All friends. Can they recognize their own face and point out the detail they chose? Try cancelling a second draft and returning to the first.",
      refs: [
        ["ring", "14", "Tabletop music", "Ring at the fingertip over the desk"],
        ["palette", "3", "Pocket Lands", "Tool palette beside the miniature"],
      ],
      comparison: "Choose a detail and a phrase. Saving replaces the draft ring with your portrait. Pinch your face there to read your words again.",
      shortcut: "Add comment",
      capture: "pin-study",
      picture: "The reader’s portrait on their chosen detail, with their saved words on a small card beside it.",
    },
  };

  const get = id => document.getElementById(id);
  const section = get("scene");
  const dialog = get("comparison");
  const buttons = [...document.querySelectorAll("button[data-study]")];
  let displayed;

  function figureFor([file, number, work, description]) {
    const figure = document.createElement("figure");
    const link = document.createElement("a");
    link.href = "media/ref-" + file + ".webp";
    link.target = "_blank";
    link.rel = "noopener";
    const img = document.createElement("img");
    img.src = link.href;
    img.alt = description;
    link.setAttribute("aria-label", "View reference " + number + ". " + description);
    link.append(img);
    const caption = document.createElement("figcaption");
    caption.textContent = "Fig. " + number + " · " + work;
    figure.append(link, caption);
    return figure;
  }

  // Side elevation of the surfaces, in metres from the seat.
  function drawDepth() {
    const canvas = get("diagram");
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const origin = 17, scale = (w - 43) / 2;
    const eye = h * .37, base = h - 9;
    const ink = "#365242", light = "#c2c6b8";
    function line(points, color, width = 1) {
      ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = width;
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
    }
    ctx.lineCap = "round";
    line([[3, base - 1], [w - 4, base - 1]], light);
    ctx.beginPath(); ctx.fillStyle = ink;
    ctx.arc(origin - 4, eye + 1, 5, 0, Math.PI * 2); ctx.fill();
    line([[origin - 6,eye + 10],[origin - 8,base - 8],[origin + 6,base - 8],[origin + 9,base]], ink, 3);
    line([[origin - 5,eye + 12],[origin + 1,eye + 17],[origin + 8,eye + 15]], ink, 2);
    const book = displayed === "book";
    const marks = book ? [[.6, eye + 9], [1.4, eye + 6], [2, eye - 4]] : [[1.4, eye + 6], [1.88, eye - 2], [2, eye - 4]];
    for (const [metres, y] of marks) {
      const x = origin + scale * metres;
      ctx.setLineDash([2,4]); line([[origin + 3,eye],[x,y]], "#abb6a9"); ctx.setLineDash([]);
      ctx.strokeStyle = ink; ctx.fillStyle = ink;
      if (metres === .6) line([[x-7,y+3],[x+5,y-3]], ink, 3);
      else if (metres === 1.88) line([[x-2,y-5],[x+2,y+5]], ink, 3);
      else line([[x,y-8],[x,y+8]], metres === 2 ? "#807247" : ink, 3);
      ctx.font = "12px system-ui"; ctx.textAlign = "center";
      if (metres === 1.88) ctx.fillText("1.88", x - 9, base - 5);
      else ctx.fillText(metres.toFixed(1), x, base + 8);
    }
  }

  function update(state) {
    const key = state.study, study = studies[key];
    section.dataset.study = key;
    section.dataset.mode = state.step === "book" ? "folio" : "plate";
    if (Object.hasOwn(studies, location.hash.slice(1)) && location.hash !== "#" + key) {
      history.replaceState(null, "", "#" + key);
    }
    if (displayed !== key) {
      displayed = key;
      for (const button of buttons) button.setAttribute("aria-pressed", String(button.dataset.study === key));
      const content = {
        "task-title": study.title, idea: study.idea,
        distance: study.distance, "transfer-title": study.transferTitle, transfer: study.transfer, risk: study.risk,
      };
      for (const [id, text] of Object.entries(content)) get(id).textContent = text;
      get("reference-pair").replaceChildren(...study.refs.map(figureFor));
      get("steps").replaceChildren(...study.steps.map(([milestone, label]) => {
        const item = document.createElement("li");
        item.dataset.milestone = milestone;
        item.textContent = label;
        return item;
      }));
      drawDepth();
    }
    for (const item of get("steps").children) {
      const complete = state.milestones.includes(item.dataset.milestone);
      item.classList.toggle("done", complete);
      item.setAttribute("aria-label", (complete ? "Complete. " : "To try. ") + item.textContent);
    }
  }

  function select(key) {
    if (!Object.hasOwn(studies, key)) return;
    window.ReaderStudy.select(key);
    if (location.hash !== "#" + displayed) history.replaceState(null, "", "#" + displayed);
  }
  buttons.forEach(b => b.addEventListener("click", () => select(b.dataset.study)));
  get("reset").addEventListener("click", () => window.ReaderStudy.reset());
  document.addEventListener("studychange", e => update(e.detail));
  window.addEventListener("hashchange", () => {
    const key = location.hash.slice(1);
    if (Object.hasOwn(studies, key) && key !== displayed) window.ReaderStudy.select(key);
  });

  get("compare").addEventListener("click", () => {
    if (!get("compare-grid").childElementCount) {
      for (const [key, study] of Object.entries(studies)) {
        const card = document.createElement("article");
        const image = document.createElement("img");
        image.src = "media/" + study.capture + ".webp"; image.alt = study.picture;
        const title = document.createElement("h3"); title.textContent = study.name;
        const copy = document.createElement("p"); copy.textContent = study.comparison;
        const tryStudy = document.createElement("button"); tryStudy.type = "button";
        tryStudy.className = "text-button"; tryStudy.textContent = study.shortcut + " ↗";
        tryStudy.addEventListener("click", () => {
          dialog.close(); select(key); buttons.find(b => b.dataset.study === key).focus();
        });
        card.append(image, title, copy, tryStudy); get("compare-grid").append(card);
      }
    }
    dialog.showModal();
  });
  get("close-comparison").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  const start = location.hash.slice(1);
  if (Object.hasOwn(studies, start)) window.ReaderStudy.select(start);
  else update(window.ReaderStudy.current());
  new ResizeObserver(drawDepth).observe(get("diagram"));
})();
