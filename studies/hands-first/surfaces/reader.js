/* The Quest panels and the desktop study use the same controls and transitions. */
(() => {
  "use strict";
  const native = document.documentElement.hasAttribute("data-native");
  const surface = role => native
    ? (location.hash === "#" + role ? document.querySelector("#surface") : null)
    : document.getElementById(role);
  const work = surface("work"), controls = surface("controls");
  const annotation = native ? surface("annotation") : document.createElement("aside");
  if (work) work.classList.add("work");
  if (controls) controls.classList.add("controls");
  if (annotation) {
    annotation.classList.add("annotation");
    annotation.setAttribute("aria-label", "Comment at the selected portrait");
  }

  const painting = native ? "plate.jpg" : "../../public/content/plates/hess/plate.jpg";
  const people = {
    maya: { name: "Maya Chen", portrait: 0 },
    leo: { name: "Leo Martin", portrait: 1 },
    nia: { name: "Nia Brooks", portrait: 2 },
    you: { name: "You", portrait: 3 },
  };
  const demoComments = [
    { id: "hess-maya", author: "maya", place: "Lower left", u: .29, v: .69, text: "I kept returning to the people at the edge.", likes: 2 },
    { id: "hess-leo", author: "leo", place: "Centre", u: .52, v: .59, text: "The scale makes the passage feel different.", likes: 1 },
    { id: "hess-nia", author: "nia", place: "Right edge", u: .80, v: .70, text: "I want to look at this again after reading.", likes: 2 },
    { id: "leo-ridge", author: "leo", place: "Upper right", u: .67, v: .40, text: "This caught my eye first.", likes: 0 },
  ];
  const phrases = ["Look here", "This stayed with me"];
  const replyPhrases = ["I noticed that too.", "I read it differently.", "That changes how I see it."];
  const ownLimit = 3;
  const comments = s => [...demoComments, ...s.own];
  const visibleComments = s => comments(s).filter(c => s.preview ? c.id === s.selected : !s.filter || c.author === s.filter);
  const atBook = s => s.step === "book";
  const writing = s => ["point", "phrase", "review"].includes(s.step);
  const selectedComment = s => s.step === "note" && !s.hidden && !s.menu
    ? visibleComments(s).find(c => c.id === s.selected) : null;
  function initial() {
    return { study: "book", step: "book", hidden: false, menu: false, preview: false, filter: null, selected: null,
      liked: [], own: [], replies: {}, replyDrafts: {}, readingReply: false, spot: null, phrase: 0, returnTo: null, milestones: [] };
  }
  let state = initial(), revision = 0, enabled = !native;
  let pendingPress = null;
  let keyboardSelection = false;
  const isSheet = s => !s.hidden && (s.menu || ["phrase", "review"].includes(s.step));
  const hasPlaces = s => !s.hidden && !s.menu && s.step === "friends" && !!s.filter;
  const markStep = (s, step) => { if (!s.milestones.includes(step)) s.milestones.push(step); };

  function enter(s, step) {
    Object.assign(s, { step, hidden: false, menu: false, preview: false, filter: null, selected: null, readingReply: false, spot: null, returnTo: null });
  }

  function openComment(s, comment) {
    s.selected = comment.id;
    s.step = "note";
    s.readingReply = false;
    if (comment.author !== "you") markStep(s, "found");
  }

  function choosePerson(s, author) {
    s.step = "friends";
    s.filter = author;
    s.selected = null;
    const spots = visibleComments(s);
    if (spots.length === 1) openComment(s, spots[0]);
    if (author !== "you") markStep(s, "filtered");
  }

  function startMark(s) {
    if (s.own.length >= ownLimit) {
      choosePerson(s, "you");
      return;
    }
    if (!writing(s)) s.returnTo = { step: s.step, filter: s.filter, selected: s.selected, readingReply: s.readingReply };
    s.step = "point";
    s.spot = null;
    s.phrase = 0;
  }

  function send(s) {
    const ownComment = s.step === "note" && s.own.some(c => c.id === s.selected);
    s.study = atBook(s) ? "book" : (writing(s) || ownComment) ? "pin" : "rail";
    if (native) {
      const comment = selectedComment(s);
      const annotationPose = comment ? AnnotationLayout.beside(comment).pose : null;
      StudyHost.change(revision, JSON.stringify({ ...s, annotationPose }), atBook(s), Boolean(isSheet(s)));
    } else receive(revision + 1, s, true);
  }

  function transition(action, value) {
    if (state.hidden && action !== "show") return;
    if (state.menu && !["resume", "exit"].includes(action)) return;
    if (state.preview && ["place", "filter", "friends", "gallery", "close", "back"].includes(action)) return;
    const s = JSON.parse(JSON.stringify(state));
    const comment = selectedComment(s);
    switch (action) {
      case "menu": if (!atBook(s) || !native) return; s.menu = true; break;
      case "resume": s.menu = false; break;
      case "exit":
        if (native && s.menu) StudyHost.finishStudy(revision);
        return;
      case "open":
        if (!atBook(s)) return;
        enter(s, "gallery"); s.hidden = true; markStep(s, "opened"); break;
      case "back": enter(s, "book"); break;
      case "gallery": enter(s, "gallery"); break;
      case "friends": enter(s, "friends"); markStep(s, "friends"); break;
      case "filter":
        if (!["friends", "note"].includes(s.step) || !Object.hasOwn(people, value)) return;
        if (s.filter === value) enter(s, "friends");
        else choosePerson(s, value);
        break;
      case "comment": {
        if (!["friends", "note"].includes(s.step)) return;
        const hit = visibleComments(s).find(c => c.id === value);
        if (!hit) return;
        openComment(s, hit); break;
      }
      case "preview":
        if (comment?.author !== "you" || s.preview) return;
        s.preview = true; s.readingReply = false; break;
      case "return-to-you":
        if (!s.preview || !comment) return;
        s.preview = false;
        s.readingReply = Object.hasOwn(s.replies, comment.id);
        if (s.readingReply) markStep(s, "returned");
        break;
      case "like": {
        if (!comment || (comment.author === "you" && !s.preview) || Object.hasOwn(s.replyDrafts, comment.id)) return;
        if (s.liked.includes(comment.id)) s.liked = s.liked.filter(id => id !== comment.id);
        else { s.liked.push(comment.id); markStep(s, "liked"); }
        break;
      }
      case "reply":
        if (!comment) return;
        if (Object.hasOwn(s.replies, comment.id) && !s.readingReply) s.readingReply = true;
        else if (comment.author !== "you" || s.preview) s.replyDrafts[comment.id] = null;
        else return;
        break;
      case "reply-choice":
        if (!comment || !Object.hasOwn(s.replyDrafts, comment.id) || !replyPhrases[Number(value)]) return;
        s.replyDrafts[comment.id] = Number(value);
        break;
      case "change-reply":
        if (!comment || !Object.hasOwn(s.replyDrafts, comment.id)) return;
        s.replyDrafts[comment.id] = null;
        break;
      case "post-reply": {
        if (!comment || !Number.isInteger(s.replyDrafts[comment.id])) return;
        s.replies[comment.id] = s.replyDrafts[comment.id];
        delete s.replyDrafts[comment.id];
        s.readingReply = true; markStep(s, "replied"); break;
      }
      case "cancel-reply":
        if (!comment || !Object.hasOwn(s.replyDrafts, comment.id)) return;
        delete s.replyDrafts[comment.id];
        break;
      case "original":
        if (!comment) return;
        s.readingReply = false;
        break;
      case "place": s.menu = false; startMark(s); break;
      case "point":
        if (s.step !== "point" || !value || !Number.isFinite(value.u) || !Number.isFinite(value.v)) return;
        s.spot = { u: Math.max(0, Math.min(1, value.u)), v: Math.max(0, Math.min(1, value.v)) };
        s.step = "phrase"; markStep(s, "pointed"); break;
      case "phrase":
        if (s.step !== "phrase" || !phrases[Number(value)]) return;
        s.phrase = Number(value); s.step = "review"; break;
      case "save": {
        if (s.step !== "review" || !s.spot || s.own.length >= ownLimit) return;
        const number = s.own.length + 1;
        const comment = { id: "you-" + number, author: "you", place: "Spot " + number, ...s.spot, text: phrases[s.phrase] };
        s.own.push(comment);
        enter(s, "friends"); s.filter = "you"; openComment(s, comment); markStep(s, "saved"); break;
      }
      case "close":
        if (writing(s) && s.returnTo) {
          Object.assign(s, s.returnTo); s.returnTo = null; s.spot = null;
        } else if (s.step === "note") {
          s.selected = null; s.step = "friends";
        } else return;
        break;
      case "hide": s.menu = false; s.hidden = true; break;
      case "show": s.hidden = false; break;
      default: return;
    }
    send(s);
  }

  function button(action, label, options = {}) {
    const { value, style = "", pressed, name } = options;
    const attr = value === undefined ? "" : ' data-value="' + value + '"';
    const accessible = name ? ' aria-label="' + name + '"' : "";
    const toggle = pressed === undefined ? "" : ' aria-pressed="' + pressed + '"';
    return '<button type="button" class="target ' + style + '" data-action="' + action + '"' + attr + accessible + toggle + '>' + label + '</button>';
  }
  const face = n => '<span aria-hidden="true" class="face face-' + n + '"></span>';
  const icon = (type) => '<span class="glyph glyph-' + type + '" aria-hidden="true"></span>';
  const hide = () => button("hide", "Hide overlays", { style: "quiet" });
  function tool(action, name, glyph, options = {}) {
    const caption = options.caption || name;
    const count = options.count === undefined ? "" : '<span class="tool-count" aria-hidden="true">' + options.count + '</span>';
    return button(action, '<span class="tool-disc"><i class="tool-glyph g-' + glyph +
      '" aria-hidden="true"></i></span>' + count + '<span class="tool-caption" aria-hidden="true">' + caption + '</span>',
      { ...options, name, style: "icon-target" + (glyph === "tools" ? " resting" : "") });
  }

  function bookView(active) {
    return '<div class="binding"><article class="leaf text-leaf"><small>BOOK TEN &nbsp;·&nbsp; CHAPTER XXX</small>' +
      '<h2>War and <i>Peace</i></h2><div class="rule"></div>' +
      '<p>Mounting the steps to the knoll Pierre looked at the scene before him, spellbound by beauty.</p>' +
      '<footer>Leo Tolstoy</footer></article>' +
      '<button type="button" class="leaf plate-leaf" data-action="open" aria-label="Open the illustrated plate"' + (active ? "" : " disabled") + '>' +
      '<small>THE BORODINO PLATE</small><img src="' + painting + '" alt="Hess’s painting of Borodino">' +
      '<i>The Battle of Borodino</i><span class="imprint">PETER VON HESS &nbsp;·&nbsp; 1843</span>' +
      '<span class="page-cue">Pinch to open ↗</span><span class="fold" aria-hidden="true"></span></button></div>';
  }

  function position(point) {
    return "left:" + (point.u * 100) + "%;top:" + (point.v * 100) + "%";
  }

  function paintingView(s, layout) {
    const open = !s.hidden && !s.menu;
    const gesture = !s.menu && (s.hidden || ["gallery", "friends", "note"].includes(s.step))
      ? button(s.hidden ? "show" : "hide", "", { style: "paint-gesture", name: s.hidden ? "Pinch painting to show controls" : "Pinch painting to hide controls" }) : "";
    let overlay = "";
    if (open && ["friends", "note"].includes(s.step)) {
      overlay = visibleComments(s).map(c => {
        const person = people[c.author], selected = s.selected === c.id;
        const target = button("comment", face(person.portrait), {
          value: c.id, name: person.name + " · " + c.place + " · Read comment", pressed: selected,
        });
        return '<span class="art-pin' + (selected ? " selected" : "") + '" style="' + position(c) + '">' + target + '</span>';
      }).join("");
      if (layout) {
        const c = selectedComment(s);
        overlay = '<span class="note-leader" aria-hidden="true" style="' + position(c) +
          ';width:' + layout.line.width * 100 + '%;transform:rotate(' + layout.line.angle + 'deg)"></span>' + overlay;
      }
    } else if (open && s.step === "point") {
      overlay = '<button class="pick-point" data-action="point" aria-label="Choose a spot on the painting"><span class="placement-help">Pinch a painted detail</span><span class="pointer-ring"></span></button>';
    } else if (open && writing(s) && s.spot) {
      const p = s.spot;
      overlay = '<span aria-hidden="true" class="ink-point draft" data-side="' + (p.u > .7 ? "left" : "right") +
        '" data-low="' + (p.v < .12) + '" style="' + position(p) + '"><span class="spot-label">Draft</span></span>';
    }
    return '<div class="frame"><div class="canvas"><img draggable="false" src="' + painting +
      '" alt="The Battle of Borodino, Peter von Hess, 1843">' + gesture + overlay + '</div></div>';
  }

  function sheet(heading, content, actions, corner = hide()) {
    return '<section class="slip"><header><span>' + heading + '</span>' + corner + '</header>' +
      '<div class="slip-body">' + content + '</div><div class="actions">' + actions + '</div></section>';
  }
  function rail(buttons, label = "Gallery controls") {
    return '<nav class="rail" aria-label="' + label + '">' + buttons.join("") + '</nav>';
  }
  const iconRail = (buttons, name = "Painting tools") => '<nav class="icon-rail" aria-label="' + name + '">' + buttons.join("") + '</nav>';
  const dismiss = () => tool("hide", "Hide overlays", "close", { caption: "Hide controls" });

  function rosterView(s) {
    const all = comments(s);
    const roster = Object.entries(people).map(([author, p]) => {
      const count = all.filter(c => c.author === author).length;
      const label = face(p.portrait) + '<span class="tool-caption" aria-hidden="true">' +
        p.name.split(" ")[0] + " · " + count + (count === 1 ? " comment" : " comments") + '</span>';
      return button("filter", label, { value: author, style: "person", pressed: s.filter === author,
        name: p.name + ", " + count + (count === 1 ? " comment" : " comments") });
    });
    return iconRail([tool("gallery", "Back to tools", "back"), ...roster, dismiss()], "Filter painting comments by reader");
  }

  function friendsView(s) {
    if (!s.filter) return rosterView(s);
    const spots = visibleComments(s);
    const p = people[s.filter];
    let choices;
    if (!spots.length) {
      choices = '<span class="place-status">No comments here</span>' + (s.filter === "you" ? button("place", "Leave a mark") : "");
    } else {
      choices = spots.map(c => button("comment", c.place, { value: c.id, name: "Read comment at " + c.place })).join("");
    }
    return '<nav class="places" aria-label="' + p.name + '’s places">' + choices + '</nav>' + rosterView(s);
  }

  function commentView(s, c) {
    const person = people[c.author], first = person.name.split(" ")[0];
    const close = tool("close", "Close comment", "close", { caption: "Close" });
    const cancel = button("cancel-reply", "Cancel");
    const slip = (title, words, actions) => '<article class="comment-slip"><header>' + title +
      '</header><blockquote>“' + words + '”</blockquote><div class="comment-actions">' + actions + '</div></article>';
    const own = c.author === "you" && !s.preview;
    if (!own && Object.hasOwn(s.replyDrafts, c.id)) {
      const draft = s.replyDrafts[c.id];
      if (draft === null) {
        const choices = replyPhrases.map((p, i) => button("reply-choice", p, { value: i }));
        return '<article class="comment-slip"><header>' + (s.preview ? "Reply as Maya" : "Reply to " + first) + '</header><div class="reply-choices">' +
          '<div>' + choices[0] + choices[1] + '</div><div>' + choices[2] + cancel + '</div></div></article>';
      }
      return slip(s.preview ? "Maya’s draft to You" : "Your draft to " + first, replyPhrases[draft],
        button("post-reply", "Post reply", { style: "primary" }) + button("change-reply", "Edit") + cancel);
    }
    if (s.readingReply && Object.hasOwn(s.replies, c.id)) {
      const original = button("original", "Back", { name: "Back to original comment" });
      const edit = button("reply", "Edit reply");
      const actions = s.preview ? button("return-to-you", "Return to You") + edit
        : own ? button("back", "Back to book") + original : original + edit + close;
      return slip(c.author === "you" ? "Maya Chen · Reply" : "Your reply to " + first, replyPhrases[s.replies[c.id]],
        actions);
    }
    const liked = s.liked.includes(c.id);
    const count = (c.likes || 0) + Number(liked);
    const like = tool("like", (liked ? "Liked " : "Like ") + count, "like", { pressed: liked, count });
    const hasReply = Object.hasOwn(s.replies, c.id);
    const reply = tool("reply", hasReply ? "1 reply" : "Reply", "reply", { count: hasReply ? 1 : undefined });
    if (own) {
      const preview = hasReply ? tool("preview", "Preview as Maya", "persona", { caption: "As Maya" }) : button("preview", "Preview as Maya");
      return slip(liked ? "Your comment · Maya liked" : "Your comment", c.text, preview + (hasReply ? reply : "") + close);
    }
    return slip(s.preview ? "You · Viewing as Maya" : person.name, c.text, like + reply + (s.preview ? "" : close));
  }

  function controlsView(s) {
    if (s.hidden) return iconRail([tool("show", s.step === "gallery" ? "Painting tools" : "Show overlays", "tools")]);
    if (s.menu) {
      return sheet("Finish this study?", "", button("resume", "Keep reading") + button("exit", "Finish study"), "");
    }
    if (s.preview) {
      const posted = s.readingReply && !Object.hasOwn(s.replyDrafts, s.selected);
      return iconRail(posted ? [dismiss()] : [tool("return-to-you", "Return to You", "persona"), dismiss()], "Viewing as Maya");
    }
    switch (s.step) {
      case "book": return rail([button("open", icon("lift") + "Open painting"), ...(native ? [button("menu", "Finish study", { style: "quiet" })] : [])], "Book controls");
      case "gallery": return iconRail([tool("friends", "Friends", "friends"),
        tool("place", s.own.length >= ownLimit ? "Your comments" : "Leave a mark", "add"), tool("back", "Back to book", "menu"), dismiss()]);
      case "friends": return friendsView(s);
      case "note": return rosterView(s);
      case "point": return rail([button("centre", "Use centre"), button("close", "Cancel"), hide()]);
      case "phrase": return sheet("Choose a phrase", '<div class="phrase-choices">' +
        phrases.map((p, i) => button("phrase", p, { value: i })).join("") + '</div>',
        button("place", "Change spot") + button("close", "Cancel"));
      case "review": return sheet("Your draft", '<blockquote>“' + phrases[s.phrase] + '”</blockquote>',
        button("save", "Share with demo friends", { style: "primary" }) + button("place", "Change spot") + button("close", "Cancel"));
    }
  }

  function receive(nextRevision, next, active) {
    if (nextRevision < revision) return;
    const focused = document.activeElement;
    const fromAnnotation = annotation?.contains(focused);
    const previousComment = state.selected;
    const keepFocus = keyboardSelection && focused?.matches("[data-action]") &&
      (fromAnnotation || work?.contains(focused) || controls?.contains(focused)) && focused.matches(":focus-visible");
    revision = nextRevision;
    state = next || initial();
    enabled = active;
    pendingPress = null;
    const s = state;
    const comment = selectedComment(s);
    const layout = comment ? AnnotationLayout.beside(comment) : null;
    if (work) {
      work.dataset.kind = atBook(s) ? "folio" : "plate";
      work.innerHTML = atBook(s) ? bookView(!s.menu) : paintingView(s, layout);
      work.inert = !active || s.menu;
      if (!native && layout) {
        work.style.setProperty("--detail-u", -layout.focus.u * 100 + "%");
        work.style.setProperty("--detail-v", -layout.focus.v * 100 + "%");
        work.append(annotation);
      }
    }
    if (controls) {
      controls.dataset.kind = isSheet(s) ? "sheet" : hasPlaces(s) ? "places" : "rail";
      controls.innerHTML = controlsView(s);
      controls.inert = !active;
    }
    if (annotation) {
      annotation.hidden = !comment;
      annotation.inert = !active || !comment;
      annotation.innerHTML = comment ? commentView(s, comment) : "";
      if (layout) {
        annotation.dataset.edge = layout.side;
        if (!native) {
          annotation.style.left = layout.centre.u * 100 + "%";
          annotation.style.top = layout.centre.v * 100 + "%";
          annotation.style.width = layout.width * 100 + "%";
          annotation.style.setProperty("--note-yaw", -layout.pose.yaw + "deg");
        }
      }
    }
    if (keepFocus) {
      const buttons = [...document.querySelectorAll(".work button, .controls button, .annotation button")].filter(b => !b.disabled && !b.closest("[inert]"));
      const counterpart = buttons.find(b => b.dataset.action === focused.dataset.action && b.dataset.value === focused.dataset.value);
      const nextInThread = fromAnnotation && (annotation.querySelector("button") || buttons.find(b => b.dataset.value === previousComment));
      (counterpart || nextInThread || buttons[0])?.focus({ preventScroll: true });
    }
    if (!native) document.dispatchEvent(new CustomEvent("studychange", { detail: s }));
  }

  // A press belongs to one visible target and one revision. Tracking cancellation,
  // a changed panel, a dragged pointer or a second hand cannot finish that press.
  function bind(root) {
    if (!root) return;
    root.addEventListener("pointerdown", event => {
      const target = event.target.closest("button[data-action]");
      if (enabled && target && (!pendingPress || pendingPress.released) && event.isPrimary && event.button === 0) {
        pendingPress = { target, id: event.pointerId, revision, x: event.clientX, y: event.clientY, released: false };
      }
    });
    root.addEventListener("pointermove", event => {
      const p = pendingPress;
      if (p && event.pointerId === p.id && Math.hypot(event.clientX - p.x, event.clientY - p.y) > 12) pendingPress = null;
      const target = event.target.closest(".pick-point");
      if (target) {
        const r = target.getBoundingClientRect();
        target.style.setProperty("--u", ((event.clientX - r.left) / r.width * 100) + "%");
        target.style.setProperty("--v", ((event.clientY - r.top) / r.height * 100) + "%");
      }
    });
    root.addEventListener("pointerup", event => {
      if (pendingPress?.id === event.pointerId) pendingPress.released = pendingPress.target === event.target.closest("button");
    });
    root.addEventListener("pointercancel", event => { if (pendingPress?.id === event.pointerId) pendingPress = null; });
    root.addEventListener("click", event => {
      const target = event.target.closest("button[data-action]");
      if (!enabled || !target || target.disabled) return;
      const p = pendingPress;
      pendingPress = null;
      if (event.detail !== 0 && !(p?.released && p.target === target && p.revision === revision)) return;
      keyboardSelection = event.detail === 0;
      const action = target.dataset.action;
      if (action === "point" || action === "centre") {
        const r = target.getBoundingClientRect();
        const exact = action === "point" && event.detail !== 0;
        transition("point", exact ? { u: (event.clientX - r.left) / r.width, v: (event.clientY - r.top) / r.height } : { u: .5, v: .5 });
      } else transition(action, target.dataset.value);
    });
    root.addEventListener("keydown", event => { if (event.repeat && ["Enter", " "].includes(event.key)) event.preventDefault(); });
  }
  bind(work); bind(controls);
  if (native) bind(annotation);
  window.addEventListener("blur", () => { pendingPress = null; });
  document.addEventListener("visibilitychange", () => { pendingPress = null; });
  // A release outside a button produces no click there. Free the slot for the next press.
  document.addEventListener("pointerup", event => {
    if (pendingPress?.id === event.pointerId && !pendingPress.released) pendingPress = null;
  });

  if (native) window.receiveStudy = receive;
  else {
    window.ReaderStudy = {
      current: () => state,
      reset: () => send(initial()),
      select: key => {
        if (!["book", "rail", "pin"].includes(key)) return;
        const s = JSON.parse(JSON.stringify(state));
        enter(s, key === "book" ? "book" : key === "rail" ? "friends" : "gallery");
        if (key === "rail") markStep(s, "friends");
        if (key === "pin") startMark(s);
        send(s);
      },
    };
    receive(0, state, true);
  }
})();
