(function () {
  "use strict";

  const ORDER = ["Math", "Physics", "Chemistry"];
  const RING_C = 2 * Math.PI * 34;

  const SUBJECT_META = {
    Math: {
      symbol: "\u2211",
      logoClass: "logo-math",
      accent: "#4f46e5",
      tagline: "Algebra, functions, and the calculus on-ramp.",
      svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 5H7l6 7-6 7h11"/></svg>'
    },
    Physics: {
      symbol: "\u269b",
      logoClass: "logo-physics",
      accent: "#0d9488",
      tagline: "Motion, forces, and the circuits behind them.",
      svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-30 12 12)"/></svg>'
    },
    Chemistry: {
      symbol: "\u2b21",
      logoClass: "logo-chemistry",
      accent: "#d97706",
      tagline: "Bonding, moles, and reactions, step by step.",
      svg: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 20 7.5 20 16.5 12 21 4 16.5 4 7.5"/><circle cx="12" cy="12" r="3"/></svg>'
    }
  };

  const infoText = {
    about: {
      title: "About STEM Compass",
      body: "Complete the Math, Physics, and Chemistry placement tests to discover your level and custom study plan. Once unlocked, your workspace transforms into a personal Daily Study App with checklists, goals, a study timer, notes, flashcards, and custom backgrounds."
    },
    test: {
      title: "How level tests work",
      body: "Each test has twelve questions graded securely on the server. Once all three subjects are complete, your score, level (HS Base, HS / AP, or College 1), and study plan unlock your Daily Study App."
    }
  };

  // ------------------------------------------------------------------
  // Application State
  // ------------------------------------------------------------------
  const state = {
    authenticated: false,
    user: null,
    tested: { Math: false, Physics: false, Chemistry: false },
    allDone: false,
    scores: null,
    levels: null,
    plan: null,
    flash: "",
    // Study App state
    goalData: null,
    tasks: [],
    notes: "",
    flashcards: [],
    editingTaskId: null
  };

  let authMode = "login";
  let activeSubj = "Math";
  let activeQuestions = [];
  let qIdx = 0;
  let ans = [];
  let notesTimer = null;

  // Timer state
  const timer = {
    totalSeconds: 25 * 60,
    remainingSeconds: 25 * 60,
    modeLabel: "Focus session",
    isFocusMode: true,
    running: false,
    intervalId: null
  };

  const $ = function (id) { return document.getElementById(id); };

  // ------------------------------------------------------------------
  // API Helper with CSRF & Error Handling
  // ------------------------------------------------------------------
  async function api(url, options) {
    const opts = Object.assign({ method: "GET", headers: {} }, options || {});
    opts.credentials = "same-origin";
    opts.headers = Object.assign(
      {
        "Content-Type": "application/json",
        "X-Requested-With": "STEMCompass"
      },
      opts.headers
    );
    const res = await fetch(url, opts);
    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }
    if (!res.ok) {
      const err = new Error(data.error || "Request failed.");
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function applySessionPayload(payload) {
    if (!payload || !payload.user) return;
    state.authenticated = true;
    state.user = payload.user;
    state.tested = payload.tested || { Math: false, Physics: false, Chemistry: false };
    state.allDone = Boolean(payload.allDone);
    state.scores = payload.scores || null;
    state.levels = payload.levels || null;
    state.plan = payload.plan || null;

    syncHeaderUser();
    applyTheme(payload.user.theme || currentTheme(), false);
    applyBackground(payload.user.background || "constellation", false);
    syncProfileControls();
  }

  function syncHeaderUser() {
    const chip = $("header-user-chip");
    const logoutBtn = $("btn-logout");
    const brandSub = $("brand-sub-text");
    if (state.authenticated && state.user) {
      chip.textContent = "@" + state.user.username;
      chip.hidden = false;
      logoutBtn.hidden = false;
      brandSub.textContent = state.user.studyUnlocked ? "Daily Study App" : "Find your starting point";
    } else {
      chip.hidden = true;
      logoutBtn.hidden = true;
      brandSub.textContent = "Find your starting point";
    }
  }

  function syncProfileControls() {
    if (!state.user) return;
    $("student-name").value = state.user.displayName || "";
    $("hours-input").value = String(state.user.hours || 2.0);
    $("ka-toggle").checked = Boolean(state.user.useKhanAcademy);
    syncHoursDisplay();

    document.querySelectorAll(".choice-stack[data-field]").forEach(function (stack) {
      const field = stack.getAttribute("data-field");
      const val = state.user[field];
      stack.querySelectorAll(".choice-card").forEach(function (card) {
        const match = card.getAttribute("data-value") === val;
        card.classList.toggle("selected", match);
        card.setAttribute("aria-checked", match ? "true" : "false");
      });
    });
  }

  // ------------------------------------------------------------------
  // Panel Navigation (Strictly gates placement panels once unlocked)
  // ------------------------------------------------------------------
  function showPanel(id, pct) {
    if (state.user && state.user.studyUnlocked && id !== "step-study-app") {
      id = "step-study-app";
      pct = 100;
    }

    document.querySelectorAll(".flow-panel").forEach(function (panel) {
      panel.classList.remove("active");
    });

    const el = $(id);
    if (!el) return;

    el.querySelectorAll(".anim-item").forEach(function (item) {
      item.style.animation = "none";
      void item.offsetWidth;
      item.style.animation = "";
    });

    el.classList.add("active");
    document.body.classList.toggle("on-dashboard", id === "step-dashboard");
    document.body.classList.toggle("on-study-app", id === "step-study-app");

    const view = id === "step-dashboard" || id === "step-study-app"
      ? "dashboard"
      : id === "step-test"
        ? "focus"
        : id === "step-plan" || id === "step-review"
          ? "plan"
          : "setup";
    document.body.setAttribute("data-view", view);

    const bar = $("progress-bar");
    if (bar) bar.style.width = Math.max(0, Math.min(100, pct)) + "%";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function lockOutPlacementPanels() {
    ["step-intro", "step-auth", "step-1", "step-2", "step-3", "step-4", "step-dashboard", "step-test", "step-review", "step-plan"].forEach(function (id) {
      const el = $(id);
      if (el) el.hidden = true;
    });
    const studyEl = $("step-study-app");
    if (studyEl) studyEl.hidden = false;
  }

  function restorePlacementPanels() {
    ["step-intro", "step-auth", "step-1", "step-2", "step-3", "step-4", "step-dashboard", "step-test", "step-review", "step-plan"].forEach(function (id) {
      const el = $(id);
      if (el) el.hidden = false;
    });
  }

  function burstConfetti() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const colors = ["#4f46e5", "#2563eb", "#0d9488", "#f59e0b", "#e11d48"];
    const layer = document.createElement("div");
    layer.className = "confetti-layer";
    for (let i = 0; i < 30; i += 1) {
      const piece = document.createElement("i");
      piece.style.setProperty("--x", (Math.random() * 100) + "vw");
      piece.style.setProperty("--r", (Math.random() * 540 - 270) + "deg");
      piece.style.setProperty("--d", (1.1 + Math.random() * 0.8) + "s");
      piece.style.setProperty("--delay", (Math.random() * 0.2) + "s");
      piece.style.background = colors[i % colors.length];
      if (i % 3 === 0) piece.style.borderRadius = "50%";
      layer.appendChild(piece);
    }
    document.body.appendChild(layer);
    window.setTimeout(function () { layer.remove(); }, 2300);
  }

  // ------------------------------------------------------------------
  // Theme & Background Preferences
  // ------------------------------------------------------------------
  const themeToggle = $("theme-toggle");

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function syncThemeToggle() {
    const dark = currentTheme() === "dark";
    const label = dark ? "Switch to day mode" : "Switch to night mode";
    themeToggle.setAttribute("aria-label", label);
    themeToggle.setAttribute("title", label);
    themeToggle.setAttribute("aria-pressed", dark ? "true" : "false");
  }

  function applyTheme(next, persistToServer) {
    const valid = next === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", valid);
    try { localStorage.setItem("stem-compass-theme", valid); } catch { /* ignore */ }
    syncThemeToggle();
    if (persistToServer && state.authenticated) {
      api("/api/study/preferences", {
        method: "PUT",
        body: JSON.stringify({ theme: valid })
      }).catch(function () { /* ignore */ });
    }
  }

  function applyBackground(bgName, persistToServer) {
    const valid = ["constellation", "ocean", "forest", "sunset", "midnight", "paper"].includes(bgName)
      ? bgName
      : "constellation";
    document.body.setAttribute("data-bg", valid);
    if (state.user) state.user.background = valid;
    document.querySelectorAll(".bg-option").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-bg-choice") === valid);
    });
    if (persistToServer && state.authenticated) {
      api("/api/study/preferences", {
        method: "PUT",
        body: JSON.stringify({ background: valid })
      }).catch(function () { /* ignore */ });
    }
  }

  themeToggle.addEventListener("click", function () {
    const next = currentTheme() === "dark" ? "light" : "dark";
    applyTheme(next, true);
  });

  syncThemeToggle();

  // ------------------------------------------------------------------
  // Modal
  // ------------------------------------------------------------------
  const modal = $("info-modal");

  function openModal(key) {
    const data = infoText[key] || infoText.about;
    $("modal-title").textContent = data.title;
    $("modal-body").textContent = data.body;
    modal.classList.add("open");
  }

  function closeModal() {
    modal.classList.remove("open");
  }

  $("btn-header-q").addEventListener("click", function () { openModal("about"); });
  document.querySelectorAll("[data-info]").forEach(function (button) {
    button.addEventListener("click", function (event) {
      event.stopPropagation();
      openModal(button.getAttribute("data-info"));
    });
  });
  $("btn-close-modal").addEventListener("click", closeModal);
  modal.addEventListener("click", function (event) {
    if (event.target === modal) closeModal();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && modal.classList.contains("open")) closeModal();
  });

  // ------------------------------------------------------------------
  // Authentication Flow
  // ------------------------------------------------------------------
  function setAuthMode(mode) {
    authMode = mode === "register" ? "register" : "login";
    const isReg = authMode === "register";
    $("tab-login").classList.toggle("active", !isReg);
    $("tab-register").classList.toggle("active", isReg);
    $("tab-login").setAttribute("aria-selected", !isReg ? "true" : "false");
    $("tab-register").setAttribute("aria-selected", isReg ? "true" : "false");
    $("auth-name-group").hidden = !isReg;
    $("auth-password").setAttribute("autocomplete", isReg ? "new-password" : "current-password");
    $("btn-auth-submit").textContent = isReg ? "Create account \u2192" : "Sign in \u2192";
    $("auth-error").classList.remove("visible");
  }

  $("tab-login").addEventListener("click", function () { setAuthMode("login"); });
  $("tab-register").addEventListener("click", function () { setAuthMode("register"); });

  $("btn-intro-start").addEventListener("click", function () {
    if (state.authenticated) {
      routeAuthenticatedUser();
    } else {
      showPanel("step-auth", 15);
      window.setTimeout(function () { $("auth-username").focus(); }, 250);
    }
  });

  $("btn-auth-back").addEventListener("click", function () {
    showPanel("step-intro", 0);
  });

  $("auth-form").addEventListener("submit", async function (event) {
    event.preventDefault();
    const errEl = $("auth-error");
    errEl.classList.remove("visible");

    const username = $("auth-username").value.trim();
    const password = $("auth-password").value;
    const displayName = $("auth-display-name").value.trim();

    if (!username || !password) {
      errEl.textContent = "Enter both username and password.";
      errEl.classList.add("visible");
      return;
    }

    if (authMode === "register" && !displayName) {
      errEl.textContent = "Enter your display name.";
      errEl.classList.add("visible");
      return;
    }

    try {
      const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const body = authMode === "register"
        ? { username, displayName, password }
        : { username, password };
      const payload = await api(endpoint, { method: "POST", body: JSON.stringify(body) });
      $("auth-password").value = "";
      applySessionPayload(payload);
      await routeAuthenticatedUser();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.add("visible");
    }
  });

  $("btn-logout").addEventListener("click", async function () {
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch { /* ignore */ }
    stopTimer();
    state.authenticated = false;
    state.user = null;
    state.tested = { Math: false, Physics: false, Chemistry: false };
    state.allDone = false;
    state.scores = null;
    state.levels = null;
    state.plan = null;
    state.tasks = [];
    state.goalData = null;
    state.flashcards = [];
    restorePlacementPanels();
    syncHeaderUser();
    applyBackground("constellation", false);
    showPanel("step-intro", 0);
  });

  async function routeAuthenticatedUser() {
    if (!state.user) return;
    if (state.user.studyUnlocked) {
      lockOutPlacementPanels();
      await loadAndRenderStudyApp();
      return;
    }
    restorePlacementPanels();
    const doneCount = ORDER.filter(function (s) { return state.tested[s]; }).length;
    if (doneCount > 0) {
      renderDashboard();
    } else {
      showPanel("step-1", 25);
    }
  }

  // ------------------------------------------------------------------
  // Onboarding Steps 1 - 4
  // ------------------------------------------------------------------
  function bindChoiceStack(stack) {
    const field = stack.getAttribute("data-field");
    stack.querySelectorAll(".choice-card").forEach(function (card) {
      function select() {
        stack.querySelectorAll(".choice-card").forEach(function (option) {
          option.classList.remove("selected");
          option.setAttribute("aria-checked", "false");
        });
        card.classList.add("selected");
        card.setAttribute("aria-checked", "true");
        if (field && state.user) {
          state.user[field] = card.getAttribute("data-value");
        }
      }
      card.addEventListener("click", select);
      card.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          select();
        }
      });
    });
  }

  document.querySelectorAll(".choice-stack[data-field]").forEach(bindChoiceStack);

  const nameInput = $("student-name");
  const nameError = $("name-error");

  function goStep2() {
    const value = nameInput.value.trim();
    if (!value) {
      nameError.classList.add("visible");
      nameInput.focus();
      return;
    }
    nameError.classList.remove("visible");
    if (state.user) state.user.displayName = value;
    const heading = $("goal-heading");
    heading.textContent = "";
    heading.appendChild(document.createTextNode(value + ", where are you "));
    const em = document.createElement("em");
    em.textContent = "headed";
    heading.appendChild(em);
    heading.appendChild(document.createTextNode("?"));
    showPanel("step-2", 50);
  }

  $("btn-step1-next").addEventListener("click", goStep2);
  nameInput.addEventListener("input", function () {
    if (nameInput.value.trim()) nameError.classList.remove("visible");
  });
  nameInput.addEventListener("keydown", function (event) {
    if (event.key === "Enter") goStep2();
  });

  document.querySelectorAll("[data-goto]").forEach(function (button) {
    button.addEventListener("click", function () {
      const step = button.getAttribute("data-goto");
      const map = {
        "1": ["step-1", 25],
        "2": ["step-2", 50],
        "3": ["step-3", 75],
        "4": ["step-4", 90]
      };
      if (map[step]) showPanel.apply(null, map[step]);
    });
  });

  const hoursInput = $("hours-input");
  const hoursText = $("hours-text");

  function syncHoursDisplay() {
    const hours = parseFloat(hoursInput.value) || 2.0;
    if (state.user) state.user.hours = hours;
    hoursText.textContent = hours.toFixed(1) + "h";
    const pct = ((hours - 0.5) / (5 - 0.5)) * 100;
    hoursInput.style.setProperty("--fill", pct + "%");
  }

  hoursInput.addEventListener("input", syncHoursDisplay);
  syncHoursDisplay();

  $("ka-toggle").addEventListener("change", function (event) {
    if (state.user) state.user.useKhanAcademy = event.target.checked;
  });

  $("btn-open-dashboard").addEventListener("click", async function () {
    state.flash = "";
    try {
      const payload = await api("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          name: $("student-name").value.trim() || state.user.displayName,
          goal: state.user.goal,
          style: state.user.style,
          hours: parseFloat($("hours-input").value),
          useKhanAcademy: $("ka-toggle").checked
        })
      });
      applySessionPayload(payload);
      renderDashboard();
    } catch (err) {
      alert(err.message);
    }
  });

  // ------------------------------------------------------------------
  // Placement Dashboard (Only before unlock)
  // ------------------------------------------------------------------
  function renderDashboard() {
    if (state.user && state.user.studyUnlocked) {
      loadAndRenderStudyApp();
      return;
    }

    const doneCount = ORDER.filter(function (s) { return state.tested[s]; }).length;
    const perTest = 12;
    const nextSubj = ORDER.find(function (s) { return !state.tested[s]; });

    const greet = $("dash-greeting");
    greet.textContent = "";
    greet.appendChild(document.createTextNode("Hello, "));
    const em = document.createElement("em");
    em.textContent = (state.user && state.user.displayName) || "there";
    greet.appendChild(em);
    greet.appendChild(document.createTextNode("."));

    $("dash-sub").textContent = doneCount === 0
      ? "Start with any subject. 12 questions per test. Your score, level, and study plan unlock after all 3 tests."
      : doneCount < 3
        ? doneCount + " of 3 tests saved. Finish " + (nextSubj || "the remaining test") + " next to unlock your study plan."
        : "All 3 tests complete! Click 'Build my study plan' below to view your score, level, and unlock your Daily Study App.";

    $("stat-tests").textContent = doneCount + "/3";
    $("stat-avg").textContent = state.allDone && state.plan
      ? state.plan.averageScore + "/" + perTest
      : "After all tests";
    $("stat-hours").textContent = (state.user ? state.user.hours : 2.0).toFixed(1) + "h";
    $("ring-count").textContent = doneCount + "/3";

    const ring = document.querySelector(".ring-fg");
    if (ring) ring.style.strokeDashoffset = String(RING_C * (1 - doneCount / 3));

    const flash = $("dash-flash");
    if (state.flash) {
      flash.textContent = state.flash;
      flash.classList.add("show");
    } else {
      flash.textContent = "";
      flash.classList.remove("show");
    }

    const grid = $("test-cards");
    grid.innerHTML = "";

    ORDER.forEach(function (subj) {
      const model = SUBJECT_META[subj];
      const done = state.tested[subj];
      const block = state.plan && state.plan.blocks
        ? state.plan.blocks.find(function (b) { return b.subject === subj; })
        : null;
      const qCount = 12;

      const card = document.createElement("div");
      card.className = "test-card" + (done ? " done" : "");
      card.style.setProperty("--accent", model.accent);
      card.innerHTML =
        '<div>' +
          '<div class="test-head">' +
            '<div class="subj-title">' +
              '<div class="logo-badge ' + model.logoClass + '">' + model.svg + '</div>' +
              '<div>' +
                '<span class="subj-name">' + model.symbol + " " + subj + '</span>' +
                '<span class="subj-meta">' + (done
                  ? (state.allDone && block ? block.score + "/" + qCount + " correct" : "Saved \u00b7 result after all tests")
                  : qCount + " questions \u00b7 ~12 min") + '</span>' +
              '</div>' +
            '</div>' +
            '<span class="status-tag">' + (done ? (state.allDone && block ? block.tier : "Completed") : "Not started") + '</span>' +
          '</div>' +
          '<p class="test-desc">' + model.tagline + '</p>' +
        '</div>' +
        '<div class="test-actions">' +
          '<button type="button" class="' + (done ? "btn btn-outline" : "btn btn-primary") + '" data-test="' + subj + '">' +
            (done ? "Retake test" : "Start test") + ' <span aria-hidden="true">&rarr;</span>' +
          '</button>' +
        '</div>';

      grid.appendChild(card);
    });

    grid.querySelectorAll("[data-test]").forEach(function (button) {
      button.addEventListener("click", function () {
        startLevelTest(button.getAttribute("data-test"));
      });
    });

    showPanel("step-dashboard", 100);
  }

  // ------------------------------------------------------------------
  // Level Test (Server-served questions, server-graded)
  // ------------------------------------------------------------------
  async function startLevelTest(subj) {
    state.flash = "";
    try {
      const data = await api("/api/exam/questions/" + encodeURIComponent(subj));
      activeSubj = subj;
      activeQuestions = data.questions || [];
      qIdx = 0;
      ans = new Array(activeQuestions.length).fill(null);
      renderQ();
      showPanel("step-test", 100);
    } catch (err) {
      alert(err.message);
    }
  }

  function updateQProgress() {
    const total = activeQuestions.length;
    const answered = ans.filter(function (v) { return v !== null; }).length;
    const fill = $("q-progress");
    if (fill) fill.style.width = (total ? (answered / total) * 100 : 0) + "%";
  }

  function renderQ() {
    const model = SUBJECT_META[activeSubj];
    const question = activeQuestions[qIdx];

    $("q-error").classList.remove("visible");
    $("q-tag").firstElementChild.textContent = model.symbol + " " + activeSubj.toUpperCase();
    $("q-heading").textContent = activeSubj + " level test (" + (qIdx + 1) + "/" + activeQuestions.length + ")";
    $("q-prompt").innerHTML = question.prompt;
    updateQProgress();

    const box = $("q-options");
    box.innerHTML = "";
    const letters = ["A", "B", "C", "D", "E"];

    function buildChoice(label, text, idx, extraClass) {
      const card = document.createElement("div");
      card.className = "choice-card q-choice" + (extraClass ? " " + extraClass : "") +
        (ans[qIdx] === idx ? " selected" : "");
      card.setAttribute("role", "radio");
      card.setAttribute("tabindex", "0");
      card.setAttribute("aria-checked", ans[qIdx] === idx ? "true" : "false");
      card.innerHTML =
        '<span class="option-letter" aria-hidden="true">' + label + '</span>' +
        '<strong>' + text + '</strong>' +
        '<span class="radio-ring" aria-hidden="true"></span>';

      function select() { selectAnswer(idx); }
      card.addEventListener("click", select);
      card.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          select();
        }
      });
      box.appendChild(card);
    }

    question.choices.forEach(function (choice, idx) {
      buildChoice(letters[idx] || "\u2022", choice, idx, "");
    });
    buildChoice("?", "I have no idea", question.choices.length, "idk-choice");

    $("btn-q-next").innerHTML = qIdx === activeQuestions.length - 1
      ? 'Finish test <span aria-hidden="true">&rarr;</span>'
      : 'Next <span aria-hidden="true">&rarr;</span>';
  }

  function selectAnswer(idx) {
    ans[qIdx] = idx;
    updateQProgress();
    const box = $("q-options");
    box.querySelectorAll(".choice-card").forEach(function (card, i) {
      const picked = i === idx;
      card.classList.toggle("selected", picked);
      card.setAttribute("aria-checked", picked ? "true" : "false");
    });
    $("q-error").classList.remove("visible");
  }

  $("btn-q-back").addEventListener("click", function () {
    if (qIdx > 0) {
      qIdx -= 1;
      renderQ();
    } else {
      renderDashboard();
    }
  });

  $("btn-q-next").addEventListener("click", async function () {
    if (ans[qIdx] === null) {
      $("q-error").classList.add("visible");
      return;
    }
    if (qIdx < activeQuestions.length - 1) {
      qIdx += 1;
      renderQ();
      return;
    }

    try {
      const result = await api("/api/exam/submit/" + encodeURIComponent(activeSubj), {
        method: "POST",
        body: JSON.stringify({ answers: ans })
      });
      applySessionPayload(result);
      const doneCount = ORDER.filter(function (s) { return state.tested[s]; }).length;
      const nextSubj = ORDER.find(function (s) { return !state.tested[s]; });
      state.flash = doneCount === 3
        ? "\u2713 All 3 tests complete! Open your study plan to unlock your Daily Study App."
        : "\u2713 " + activeSubj + " saved. " + (3 - doneCount) + " test" + ((3 - doneCount) === 1 ? "" : "s") + " left" + (nextSubj ? " \u2014 take " + nextSubj + " next." : ".");

      burstConfetti();
      renderReview(result);
    } catch (err) {
      alert(err.message);
    }
  });

  function renderReview(result) {
    const subj = result.subject;
    const allDone = result.allDone;
    const nextSubj = ORDER.find(function (s) { return !state.tested[s]; });

    const title = $("review-title");
    title.textContent = "";
    title.appendChild(document.createTextNode(subj + " "));
    const em = document.createElement("em");
    em.textContent = "review";
    title.appendChild(em);

    $("review-summary").textContent = allDone
      ? "All tests complete! You scored " + result.score + " of " + result.totalQuestions + " in " + subj + " (" + result.tier + "). View your study plan to unlock your Daily Study App."
      : subj + " saved. Review the explanations below, then finish " + (nextSubj || "the remaining tests") + ".";

    const list = $("review-list");
    list.innerHTML = "";

    (result.reviewItems || []).forEach(function (item) {
      const statusClass = allDone ? (item.isCorrect ? "correct" : (item.noIdea ? "skipped" : "missed")) : "saved";
      const statusText = allDone
        ? (item.isCorrect ? "\u2713 Correct" : (item.noIdea ? "Skipped \u00b7 no idea" : "\u2717 Missed"))
        : "Answer saved";

      const card = document.createElement("div");
      card.className = "review-card " + statusClass;
      card.innerHTML =
        '<span class="review-tag">' + statusText + '</span>' +
        '<div class="review-prompt">' + item.prompt + '</div>' +
        '<div class="review-answers">' +
          '<div class="review-answer">' +
            '<span>Your answer:</span><b>' + item.pickedText + '</b>' +
          '</div>' +
          (allDone && !item.isCorrect && item.correctText
            ? '<div class="review-answer is-correct">' +
                '<span>Correct answer:</span><b>' + item.correctText + '</b>' +
              '</div>'
            : '') +
        '</div>' +
        '<div class="review-explain">' + item.explain + '</div>' +
        '<a class="review-ka" href="' + item.ka.url + '" target="_blank" rel="noopener noreferrer">' +
          'Review on Khan Academy: ' + item.ka.label + ' &nearr;</a>';
      list.appendChild(card);
    });

    showPanel("step-review", 100);
  }

  // ------------------------------------------------------------------
  // Study Plan (Before Unlock)
  // ------------------------------------------------------------------
  function buildPlanCardsInto(container, planObj) {
    const blocks = (planObj && planObj.blocks) || [];
    const showKA = state.user ? state.user.useKhanAcademy : true;
    const html = blocks.map(function (b) {
      const meta = SUBJECT_META[b.subject];
      const kaBox = showKA
        ? '<div class="ka-box">' +
            '<div class="ka-box-head">' +
              '<span class="ka-badge" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 5v14"/><path d="M17 5l-7.5 7L17 19"/></svg></span>' +
              '<strong>Khan Academy path</strong>' +
              '<a href="' + b.start.url + '" target="_blank" rel="noopener noreferrer">Open course &nearr;</a>' +
            '</div>' +
            '<div class="ka-pills">' +
              '<a class="ka-pill" href="' + b.start.url + '" target="_blank" rel="noopener noreferrer">' +
                '<span>Start here</span><strong>' + b.start.name + '</strong>' +
              '</a>' +
              '<span class="ka-arrow" aria-hidden="true">&rarr;</span>' +
              '<a class="ka-pill" href="' + b.next.url + '" target="_blank" rel="noopener noreferrer">' +
                '<span>Then move to</span><strong>' + b.next.name + '</strong>' +
              '</a>' +
            '</div>' +
          '</div>'
        : "";

      return (
        '<div class="plan-card">' +
          '<div class="plan-top">' +
            '<div class="subj-title">' +
              '<div class="logo-badge ' + meta.logoClass + '">' + meta.svg + '</div>' +
              '<div>' +
                '<span class="subj-name">' + meta.symbol + " " + b.subject + '</span>' +
                '<span class="subj-meta">' + b.tier + ' pathway &middot; Score ' + b.score + '/' + b.totalQuestions + '</span>' +
              '</div>' +
            '</div>' +
            '<span class="time-chip">' + b.minutes + 'm / day</span>' +
          '</div>' +
          '<p class="plan-focus"><strong>Focus:</strong> ' + b.focus + '. <span style="opacity:0.75">' + b.percent + '% of your daily block.</span></p>' +
          '<div class="plan-meter" aria-hidden="true"><span style="width:' + b.percent + '%"></span></div>' +
          kaBox +
        '</div>'
      );
    }).join("");

    container.innerHTML = html;
  }

  function renderPlan() {
    const doneCount = ORDER.filter(function (s) { return state.tested[s]; }).length;
    const list = $("plan-list");
    const unlockBtn = $("btn-unlock-study");

    const title = $("report-title");
    title.textContent = "";
    title.appendChild(document.createTextNode((state.user && state.user.displayName ? state.user.displayName + "\u2019s " : "Your ")));
    const em = document.createElement("em");
    em.textContent = "study plan";
    title.appendChild(em);

    if (doneCount < 3 || !state.plan) {
      const remaining = ORDER.filter(function (s) { return !state.tested[s]; });
      $("plan-lede").textContent =
        "Complete " + remaining.join(", ") + " to reveal your final score, level, and study plan, and unlock your Daily Study App.";
      $("plan-summary").innerHTML = "";
      [
        [doneCount + "/3", "tests complete"],
        [String(remaining.length), "left: " + remaining.join(", ")],
        [state.user ? state.user.goal : "High School", "goal"]
      ].forEach(function (pair) {
        const span = document.createElement("span");
        const b = document.createElement("b");
        b.textContent = pair[0];
        span.appendChild(b);
        span.appendChild(document.createTextNode(" " + pair[1]));
        $("plan-summary").appendChild(span);
      });

      list.innerHTML =
        '<div class="plan-card">' +
          '<div class="plan-head">' +
            '<div class="plan-subject">' +
              '<div class="logo-badge logo-math" aria-hidden="true">' + SUBJECT_META.Math.svg + '</div>' +
              '<div><span class="subj-name">Finish your placement first</span>' +
              '<span class="level-pill" style="color:#4f46e5;background:rgba(79,70,229,0.09);border-color:rgba(79,70,229,0.2)">Study App Locked</span></div>' +
            '</div>' +
          '</div>' +
          '<p class="plan-focus">You have finished <strong>' + doneCount + ' of 3</strong> tests. Complete the remaining tests to unlock your Daily Study App.</p>' +
          '<div class="test-actions" style="margin-top:0.85rem">' +
            '<button type="button" class="btn btn-primary" id="btn-plan-next-test">Take ' + remaining[0] + ' test <span aria-hidden="true">&rarr;</span></button>' +
          '</div>' +
        '</div>';
      const nextBtn = $("btn-plan-next-test");
      if (nextBtn) nextBtn.addEventListener("click", function () { startLevelTest(remaining[0]); });
      unlockBtn.hidden = true;
      showPanel("step-plan", 100);
      return;
    }

    $("plan-lede").textContent =
      state.user.goal + " \u00b7 " + state.user.style + " \u00b7 " + state.plan.totalMinutes + " minutes per day. Review your levels below, then unlock your Daily Study App.";

    $("plan-summary").innerHTML = "";
    [
      [state.plan.totalMinutes + "m", "per day"],
      ["3/3", "tests complete"],
      [state.plan.averageScore + "/" + state.plan.perTest, "average score"],
      [state.user.goal, "goal"]
    ].forEach(function (pair) {
      const span = document.createElement("span");
      const b = document.createElement("b");
      b.textContent = pair[0];
      span.appendChild(b);
      span.appendChild(document.createTextNode(" " + pair[1]));
      $("plan-summary").appendChild(span);
    });

    buildPlanCardsInto(list, state.plan);
    unlockBtn.hidden = false;
    showPanel("step-plan", 100);
  }

  $("btn-view-plan").addEventListener("click", renderPlan);
  $("btn-back-dash").addEventListener("click", renderDashboard);
  $("btn-print").addEventListener("click", function () { window.print(); });
  $("btn-review-dash").addEventListener("click", renderDashboard);
  $("btn-review-plan").addEventListener("click", renderPlan);

  $("btn-unlock-study").addEventListener("click", async function () {
    try {
      const payload = await api("/api/study/unlock", { method: "POST" });
      applySessionPayload(payload);
      lockOutPlacementPanels();
      burstConfetti();
      await loadAndRenderStudyApp();
    } catch (err) {
      alert(err.message);
    }
  });

  // ------------------------------------------------------------------
  // DAILY STUDY APP (Active only after exam + plan unlock)
  // ------------------------------------------------------------------
  async function loadAndRenderStudyApp() {
    const data = await api("/api/study/state");
    applySessionPayload(data);
    state.goalData = data.goalData;
    state.tasks = data.tasks || [];
    state.notes = data.notes || "";
    state.flashcards = data.flashcards || [];

    renderStudyAppHero();
    renderStudyGoals();
    renderStudyTasks();
    renderNotes();
    renderFlashcards();
    buildPlanCardsInto($("study-plan-ref"), state.plan);

    showPanel("step-study-app", 100);
  }

  function renderStudyAppHero() {
    const greet = $("study-greeting");
    greet.textContent = "";
    greet.appendChild(document.createTextNode("Welcome back, "));
    const em = document.createElement("em");
    em.textContent = state.user.displayName;
    greet.appendChild(em);
    greet.appendChild(document.createTextNode("."));

    const badges = $("study-badges");
    badges.innerHTML = "";

    const streakBadge = document.createElement("span");
    streakBadge.className = "study-badge streak";
    streakBadge.textContent = "Streak: " + (state.user.streak || 0) + " day" + ((state.user.streak || 0) === 1 ? "" : "s");
    badges.appendChild(streakBadge);

    if (state.plan) {
      const avgBadge = document.createElement("span");
      avgBadge.className = "study-badge score";
      avgBadge.textContent = "Exam Score: " + state.plan.averageScore + "/" + state.plan.perTest;
      badges.appendChild(avgBadge);

      (state.plan.blocks || []).forEach(function (b) {
        const lvl = document.createElement("span");
        lvl.className = "study-badge";
        lvl.textContent = b.subject + ": " + b.tier + " (" + b.score + "/" + b.totalQuestions + ")";
        badges.appendChild(lvl);
      });
    }
  }

  // --- Daily Goals ---
  function renderStudyGoals() {
    if (!state.goalData) return;
    const g = state.goalData;
    $("goal-focus-display").textContent = "Focus: " + g.focusText;

    const minPct = Math.min(100, Math.round((g.loggedMinutes / Math.max(1, g.targetMinutes)) * 100));
    $("goal-minutes-label").textContent = g.loggedMinutes + " / " + g.targetMinutes + " min (" + minPct + "%)";
    $("goal-minutes-fill").style.width = minPct + "%";

    const doneTasks = state.tasks.filter(function (t) { return t.completed; }).length;
    const taskPct = Math.min(100, Math.round((doneTasks / Math.max(1, g.targetTasks)) * 100));
    $("goal-tasks-label").textContent = doneTasks + " / " + g.targetTasks + " tasks (" + taskPct + "%)";
    $("goal-tasks-fill").style.width = taskPct + "%";

    $("input-goal-focus").value = g.focusText;
    $("input-goal-minutes").value = String(g.targetMinutes);
    $("input-goal-tasks").value = String(g.targetTasks);
  }

  $("btn-toggle-goal-edit").addEventListener("click", function () {
    $("goal-edit-form").classList.toggle("open");
  });
  $("btn-cancel-goal").addEventListener("click", function () {
    $("goal-edit-form").classList.remove("open");
  });

  $("goal-edit-form").addEventListener("submit", async function (event) {
    event.preventDefault();
    try {
      const updated = await api("/api/study/goals", {
        method: "PUT",
        body: JSON.stringify({
          focusText: $("input-goal-focus").value.trim(),
          targetMinutes: parseInt($("input-goal-minutes").value, 10),
          targetTasks: parseInt($("input-goal-tasks").value, 10)
        })
      });
      state.goalData = updated;
      $("goal-edit-form").classList.remove("open");
      renderStudyGoals();
    } catch (err) {
      alert(err.message);
    }
  });

  // --- Study Timer ---
  function formatClock(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  }

  function renderTimer() {
    $("timer-clock").textContent = formatClock(timer.remainingSeconds);
    $("timer-mode-label").textContent = timer.modeLabel;
    $("timer-status-badge").textContent = timer.running ? "Running" : "Ready";
    $("btn-timer-toggle").textContent = timer.running ? "Pause" : "Start";
  }

  function playChime() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.66);
    } catch { /* ignore audio blocks */ }
  }

  function stopTimer() {
    if (timer.intervalId) {
      window.clearInterval(timer.intervalId);
      timer.intervalId = null;
    }
    timer.running = false;
    renderTimer();
  }

  async function logStudiedMinutes(mins) {
    try {
      const res = await api("/api/study/timer/log", {
        method: "POST",
        body: JSON.stringify({ minutes: mins })
      });
      if (state.goalData) state.goalData.loggedMinutes = res.loggedMinutes;
      if (state.user) state.user.streak = res.streak;
      renderStudyGoals();
      renderStudyAppHero();
    } catch (err) {
      alert(err.message);
    }
  }

  function setTimerPreset(mins, label) {
    stopTimer();
    timer.totalSeconds = mins * 60;
    timer.remainingSeconds = mins * 60;
    timer.modeLabel = label + " session";
    timer.isFocusMode = !label.toLowerCase().includes("break");
    renderTimer();
  }

  $("timer-presets").querySelectorAll(".preset-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      $("timer-presets").querySelectorAll(".preset-btn").forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      const mins = parseInt(btn.getAttribute("data-mins"), 10);
      const mode = btn.getAttribute("data-mode");
      setTimerPreset(mins, mode);
    });
  });

  $("btn-set-custom-timer").addEventListener("click", function () {
    const val = parseInt($("input-custom-mins").value, 10);
    if (!Number.isInteger(val) || val < 1 || val > 180) {
      alert("Enter custom minutes between 1 and 180.");
      return;
    }
    $("timer-presets").querySelectorAll(".preset-btn").forEach(function (b) { b.classList.remove("active"); });
    setTimerPreset(val, "Custom Focus");
  });

  $("btn-timer-toggle").addEventListener("click", function () {
    if (timer.running) {
      stopTimer();
      return;
    }
    if (timer.remainingSeconds <= 0) {
      timer.remainingSeconds = timer.totalSeconds;
    }
    timer.running = true;
    renderTimer();
    timer.intervalId = window.setInterval(function () {
      timer.remainingSeconds -= 1;
      if (timer.remainingSeconds <= 0) {
        timer.remainingSeconds = 0;
        stopTimer();
        playChime();
        if (timer.isFocusMode) {
          const completedMins = Math.max(1, Math.round(timer.totalSeconds / 60));
          logStudiedMinutes(completedMins);
        }
      } else {
        renderTimer();
      }
    }, 1000);
  });

  $("btn-timer-reset").addEventListener("click", function () {
    stopTimer();
    timer.remainingSeconds = timer.totalSeconds;
    renderTimer();
  });

  $("btn-timer-log").addEventListener("click", function () {
    logStudiedMinutes(5);
  });

  renderTimer();

  // --- Daily Checklist (Full CRUD, XSS-safe DOM construction) ---
  function renderStudyTasks() {
    const list = $("study-task-list");
    list.innerHTML = "";

    if (!state.tasks.length) {
      const empty = document.createElement("div");
      empty.className = "empty-hint";
      empty.textContent = "No tasks yet. Add your first study task above.";
      list.appendChild(empty);
      renderStudyGoals();
      return;
    }

    state.tasks.forEach(function (task) {
      const row = document.createElement("div");
      row.className = "task-item" + (task.completed ? " completed" : "");

      if (state.editingTaskId === task.id) {
        const editWrap = document.createElement("div");
        editWrap.className = "task-edit-row";

        const titleIn = document.createElement("input");
        titleIn.type = "text";
        titleIn.className = "text-input";
        titleIn.value = task.title;
        titleIn.maxLength = 140;

        const subjSel = document.createElement("select");
        subjSel.className = "select-input";
        ["Math", "Physics", "Chemistry", "General"].forEach(function (s) {
          const opt = document.createElement("option");
          opt.value = s;
          opt.textContent = s;
          if (task.subject === s) opt.selected = true;
          subjSel.appendChild(opt);
        });

        const minIn = document.createElement("input");
        minIn.type = "number";
        minIn.className = "text-input";
        minIn.min = "5";
        minIn.max = "240";
        minIn.value = String(task.minutes);

        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn btn-primary btn-sm";
        saveBtn.textContent = "Save";
        saveBtn.addEventListener("click", async function () {
          try {
            const updated = await api("/api/study/tasks/" + task.id, {
              method: "PATCH",
              body: JSON.stringify({
                title: titleIn.value.trim(),
                subject: subjSel.value,
                minutes: parseInt(minIn.value, 10)
              })
            });
            const idx = state.tasks.findIndex(function (t) { return t.id === task.id; });
            if (idx !== -1) state.tasks[idx] = updated;
            state.editingTaskId = null;
            renderStudyTasks();
          } catch (err) {
            alert(err.message);
          }
        });

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn-ghost btn-sm";
        cancelBtn.textContent = "Cancel";
        cancelBtn.addEventListener("click", function () {
          state.editingTaskId = null;
          renderStudyTasks();
        });

        editWrap.appendChild(titleIn);
        editWrap.appendChild(subjSel);
        editWrap.appendChild(minIn);
        editWrap.appendChild(saveBtn);
        editWrap.appendChild(cancelBtn);
        row.appendChild(editWrap);
        list.appendChild(row);
        return;
      }

      const check = document.createElement("input");
      check.type = "checkbox";
      check.className = "task-check";
      check.checked = Boolean(task.completed);
      check.setAttribute("aria-label", "Mark task complete");
      check.addEventListener("change", async function () {
        try {
          const updated = await api("/api/study/tasks/" + task.id, {
            method: "PATCH",
            body: JSON.stringify({ completed: check.checked })
          });
          const idx = state.tasks.findIndex(function (t) { return t.id === task.id; });
          if (idx !== -1) state.tasks[idx] = updated;
          renderStudyTasks();
        } catch (err) {
          check.checked = !check.checked;
          alert(err.message);
        }
      });

      const main = document.createElement("div");
      main.className = "task-main";

      const titleDiv = document.createElement("div");
      titleDiv.className = "task-title";
      titleDiv.textContent = task.title;

      const metaDiv = document.createElement("div");
      metaDiv.className = "task-meta";
      const subjPill = document.createElement("span");
      subjPill.className = "subj-pill";
      subjPill.setAttribute("data-subj", task.subject);
      subjPill.textContent = task.subject;
      const minsSpan = document.createElement("span");
      minsSpan.textContent = task.minutes + " min";
      metaDiv.appendChild(subjPill);
      metaDiv.appendChild(minsSpan);

      main.appendChild(titleDiv);
      main.appendChild(metaDiv);

      const actions = document.createElement("div");
      actions.className = "task-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "icon-btn";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", function () {
        state.editingTaskId = task.id;
        renderStudyTasks();
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn danger";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", async function () {
        try {
          await api("/api/study/tasks/" + task.id, { method: "DELETE" });
          state.tasks = state.tasks.filter(function (t) { return t.id !== task.id; });
          renderStudyTasks();
        } catch (err) {
          alert(err.message);
        }
      });

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      row.appendChild(check);
      row.appendChild(main);
      row.appendChild(actions);
      list.appendChild(row);
    });

    renderStudyGoals();
  }

  $("task-add-form").addEventListener("submit", async function (event) {
    event.preventDefault();
    const title = $("input-task-title").value.trim();
    const subject = $("input-task-subject").value;
    const minutes = parseInt($("input-task-mins").value, 10) || 25;
    if (!title) return;

    try {
      const created = await api("/api/study/tasks", {
        method: "POST",
        body: JSON.stringify({ title, subject, minutes })
      });
      state.tasks.push(created);
      $("input-task-title").value = "";
      renderStudyTasks();
    } catch (err) {
      alert(err.message);
    }
  });

  $("btn-reset-day").addEventListener("click", async function () {
    try {
      const res = await api("/api/study/tasks/reset-day", {
        method: "POST",
        body: JSON.stringify({ mode: "uncheckAll" })
      });
      state.tasks = res.tasks || [];
      renderStudyTasks();
    } catch (err) {
      alert(err.message);
    }
  });

  $("btn-clear-done").addEventListener("click", async function () {
    try {
      const res = await api("/api/study/tasks/reset-day", {
        method: "POST",
        body: JSON.stringify({ mode: "clearCompleted" })
      });
      state.tasks = res.tasks || [];
      renderStudyTasks();
    } catch (err) {
      alert(err.message);
    }
  });

  // --- Study Tools Tabs ---
  document.querySelectorAll(".tool-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      const target = tab.getAttribute("data-tool");
      document.querySelectorAll(".tool-tab").forEach(function (t) {
        const active = t === tab;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", active ? "true" : "false");
      });
      document.querySelectorAll(".tool-pane").forEach(function (pane) {
        pane.classList.toggle("active", pane.id === "pane-" + target);
      });
    });
  });

  // --- Notes Scratchpad ---
  function renderNotes() {
    $("study-notes-input").value = state.notes || "";
  }

  $("study-notes-input").addEventListener("input", function () {
    const content = $("study-notes-input").value;
    state.notes = content;
    $("notes-status").textContent = "Saving...";
    if (notesTimer) window.clearTimeout(notesTimer);
    notesTimer = window.setTimeout(async function () {
      try {
        await api("/api/study/notes", {
          method: "PUT",
          body: JSON.stringify({ content })
        });
        $("notes-status").textContent = "Saved just now.";
      } catch (err) {
        $("notes-status").textContent = "Save failed: " + err.message;
      }
    }, 500);
  });

  // --- Flashcards ---
  function renderFlashcards() {
    const grid = $("flashcard-grid");
    grid.innerHTML = "";
    if (!state.flashcards.length) {
      const empty = document.createElement("div");
      empty.className = "empty-hint";
      empty.textContent = "No flashcards yet. Add key formulas or definitions above.";
      grid.appendChild(empty);
      return;
    }

    state.flashcards.forEach(function (card) {
      const el = document.createElement("div");
      el.className = "flashcard";
      el.setAttribute("tabindex", "0");

      const body = document.createElement("div");
      body.className = "flashcard-body";
      body.textContent = card.front;

      const foot = document.createElement("div");
      foot.className = "flashcard-foot";

      const subj = document.createElement("span");
      subj.className = "subj-pill";
      subj.setAttribute("data-subj", card.subject);
      subj.textContent = card.subject;

      const sideLabel = document.createElement("span");
      sideLabel.textContent = "Tap to flip";

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "icon-btn danger";
      delBtn.textContent = "\u00d7";
      delBtn.setAttribute("aria-label", "Delete flashcard");
      delBtn.addEventListener("click", async function (e) {
        e.stopPropagation();
        try {
          await api("/api/study/flashcards/" + card.id, { method: "DELETE" });
          state.flashcards = state.flashcards.filter(function (c) { return c.id !== card.id; });
          renderFlashcards();
        } catch (err) {
          alert(err.message);
        }
      });

      foot.appendChild(subj);
      foot.appendChild(sideLabel);
      foot.appendChild(delBtn);

      el.appendChild(body);
      el.appendChild(foot);

      function flip() {
        const flipped = el.classList.toggle("flipped");
        body.textContent = flipped ? card.back : card.front;
        sideLabel.textContent = flipped ? "Answer" : "Tap to flip";
      }

      el.addEventListener("click", flip);
      el.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          flip();
        }
      });

      grid.appendChild(el);
    });
  }

  $("flashcard-form").addEventListener("submit", async function (event) {
    event.preventDefault();
    const subject = $("input-fc-subject").value;
    const front = $("input-fc-front").value.trim();
    const back = $("input-fc-back").value.trim();
    if (!front || !back) return;

    try {
      const created = await api("/api/study/flashcards", {
        method: "POST",
        body: JSON.stringify({ subject, front, back })
      });
      state.flashcards.unshift(created);
      $("input-fc-front").value = "";
      $("input-fc-back").value = "";
      renderFlashcards();
    } catch (err) {
      alert(err.message);
    }
  });

  // --- Background Picker ---
  document.querySelectorAll(".bg-option").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const choice = btn.getAttribute("data-bg-choice");
      applyBackground(choice, true);
    });
  });

  // ------------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------------
  async function boot() {
    $("progress-bar").style.width = "0%";
    try {
      const me = await api("/api/auth/me");
      if (me.authenticated && me.user) {
        applySessionPayload(me);
        await routeAuthenticatedUser();
        return;
      }
    } catch { /* fallback to intro */ }
    showPanel("step-intro", 0);
  }

  boot();

  // ------------------------------------------------------------------
  // Particle constellation background
  // ------------------------------------------------------------------
  (function drawBackground() {
    const canvas = $("fx-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let points = [];
    let frameId = null;

    function buildPoints() {
      const count = Math.min(64, Math.max(24, Math.floor((width * height) / 30000)));
      points = [];
      for (let i = 0; i < count; i += 1) {
        points.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.18,
          vy: (Math.random() - 0.5) * 0.18,
          r: Math.random() * 1.5 + 0.6
        });
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildPoints();
      if (reduce) draw();
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);

      const darkMode = document.documentElement.getAttribute("data-theme") === "dark";
      const lineRgb = darkMode ? "45, 212, 191" : "79, 70, 229";
      const dotColor = darkMode ? "rgba(94, 234, 212, 0.5)" : "rgba(37, 99, 235, 0.28)";

      for (let i = 0; i < points.length; i += 1) {
        const a = points[i];
        for (let j = i + 1; j < points.length; j += 1) {
          const b = points[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 128) {
            ctx.strokeStyle = "rgba(" + lineRgb + ", " + ((1 - dist / 128) * (darkMode ? 0.26 : 0.16)) + ")";
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function tick() {
      points.forEach(function (point) {
        point.x += point.vx;
        point.y += point.vy;
        if (point.x < -10) point.x = width + 10;
        if (point.x > width + 10) point.x = -10;
        if (point.y < -10) point.y = height + 10;
        if (point.y > height + 10) point.y = -10;
      });
      draw();
      frameId = window.requestAnimationFrame(tick);
    }

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", function () {
      if (reduce) return;
      if (document.hidden) {
        if (frameId) window.cancelAnimationFrame(frameId);
        frameId = null;
      } else if (!frameId) {
        tick();
      }
    });

    resize();
    if (!reduce) tick();
  })();
})();
