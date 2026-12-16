"use strict";

require("dotenv").config();
const path = require("node:path");
const express = require("express");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");

const db = require("./db");
const {
  ORDER,
  SUBJECTS,
  tierIndex,
  getClientQuestions,
  buildPlanData
} = require("./questions");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = "stem_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const VALID_GOALS = new Set(["High School", "AP / Honors", "Intro College"]);
const VALID_STYLES = new Set(["Concept-First", "Practice Drills", "Visual / Video"]);
const VALID_THEMES = new Set(["light", "dark"]);
const VALID_BACKGROUNDS = new Set([
  "constellation",
  "ocean",
  "forest",
  "sunset",
  "midnight",
  "paper"
]);
const VALID_TASK_SUBJECTS = new Set(["Math", "Physics", "Chemistry", "General"]);

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"]
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

app.use(express.json({ limit: "32kb" }));
app.use(cookieParser());

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests. Please slow down and try again shortly." }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Please wait a few minutes." }
});

app.use("/api", apiLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);

app.use("/api", (req, res, next) => {
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    if (req.get("X-Requested-With") !== "STEMCompass") {
      return res.status(403).json({ error: "Missing required security header." });
    }
  }
  next();
});

function setSessionCookie(res, token, expiresAt) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt)
  });
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/"
  });
}

function asyncHandler(fn) {
  return function (req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.cookies[SESSION_COOKIE];
  const user = await db.getUserBySessionToken(token);
  if (!user) {
    return res.status(401).json({ error: "Authentication required." });
  }
  req.user = user;
  next();
});

function requirePlacementMode(req, res, next) {
  if (req.user.study_unlocked === 1) {
    return res.status(403).json({
      error: "Placement exam is already completed and locked. Your Daily Study App is active."
    });
  }
  next();
}

function requireUnlockedStudy(req, res, next) {
  if (req.user.study_unlocked !== 1) {
    return res.status(403).json({
      error: "Complete all placement tests and generate your study plan to unlock the Daily Study App."
    });
  }
  next();
}

async function buildPublicSessionPayload(user) {
  const examMap = await db.getUserExamResults(user.id);
  const tested = {
    Math: Boolean(examMap.Math),
    Physics: Boolean(examMap.Physics),
    Chemistry: Boolean(examMap.Chemistry)
  };
  const allDone = ORDER.every((s) => tested[s]);

  const scores = { Math: 0, Physics: 0, Chemistry: 0 };
  const levels = { Math: 0, Physics: 0, Chemistry: 0 };
  if (allDone) {
    for (const s of ORDER) {
      scores[s] = examMap[s].score;
      levels[s] = examMap[s].levelIndex;
    }
  }

  const profile = {
    name: user.display_name,
    goal: user.goal,
    style: user.style,
    hours: user.hours,
    useKhanAcademy: Boolean(user.use_khan_academy)
  };

  return {
    user: {
      id: user.id,
      username: user.username,
      displayName: user.display_name,
      goal: user.goal,
      style: user.style,
      hours: user.hours,
      useKhanAcademy: Boolean(user.use_khan_academy),
      studyUnlocked: Boolean(user.study_unlocked),
      theme: user.theme,
      background: user.background,
      streak: user.streak
    },
    tested,
    allDone,
    scores: allDone ? scores : null,
    levels: allDone ? levels : null,
    plan: allDone ? buildPlanData(profile, examMap) : null
  };
}

setInterval(() => {
  db.pruneExpiredSessions().catch(() => {});
}, 60 * 60 * 1000).unref();

// ------------------------------------------------------------------
// Auth API
// ------------------------------------------------------------------
app.post("/api/auth/register", asyncHandler(async (req, res) => {
  const username = typeof req.body.username === "string" ? req.body.username.trim().toLowerCase() : "";
  const displayName = typeof req.body.displayName === "string" ? req.body.displayName.trim() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
    return res.status(400).json({
      error: "Username must be 3\u201330 characters (letters, numbers, ., _, or -)."
    });
  }
  if (displayName.length < 1 || displayName.length > 50) {
    return res.status(400).json({ error: "Display name must be 1\u201350 characters." });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({ error: "Password must be 8\u2013128 characters." });
  }

  const existing = await db.getUserByUsername(username);
  if (existing) {
    return res.status(409).json({ error: "That username is already taken." });
  }

  const passwordHash = db.hashPassword(password);
  const user = await db.createUser(username, displayName, passwordHash);
  const session = await db.createSession(user.id, SESSION_TTL_MS);
  setSessionCookie(res, session.rawToken, session.expiresAt);

  res.status(201).json(await buildPublicSessionPayload(user));
}));

app.post("/api/auth/login", asyncHandler(async (req, res) => {
  const username = typeof req.body.username === "string" ? req.body.username.trim().toLowerCase() : "";
  const password = typeof req.body.password === "string" ? req.body.password : "";

  if (!username || !password || password.length > 128) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  const user = await db.getUserByUsername(username);
  if (!user || !db.verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: "Invalid username or password." });
  }

  const session = await db.createSession(user.id, SESSION_TTL_MS);
  setSessionCookie(res, session.rawToken, session.expiresAt);

  res.json(await buildPublicSessionPayload(user));
}));

app.post("/api/auth/logout", asyncHandler(async (req, res) => {
  const token = req.cookies[SESSION_COOKIE];
  if (token) await db.deleteSession(token);
  clearSessionCookie(res);
  res.json({ ok: true });
}));

app.get("/api/auth/me", asyncHandler(async (req, res) => {
  const token = req.cookies[SESSION_COOKIE];
  const user = await db.getUserBySessionToken(token);
  if (!user) {
    return res.json({ authenticated: false });
  }
  res.json({ authenticated: true, ...(await buildPublicSessionPayload(user)) });
}));

// ------------------------------------------------------------------
// Onboarding & Placement Exam API (Locked out once studyUnlocked=1)
// ------------------------------------------------------------------
app.put("/api/profile", requireAuth, requirePlacementMode, asyncHandler(async (req, res) => {
  const displayName = typeof req.body.name === "string" ? req.body.name.trim() : req.user.display_name;
  const goal = typeof req.body.goal === "string" ? req.body.goal : req.user.goal;
  const style = typeof req.body.style === "string" ? req.body.style : req.user.style;
  const hours = Number(req.body.hours);
  const useKhanAcademy = typeof req.body.useKhanAcademy === "boolean"
    ? req.body.useKhanAcademy
    : Boolean(req.user.use_khan_academy);

  if (displayName.length < 1 || displayName.length > 50) {
    return res.status(400).json({ error: "Name must be 1\u201350 characters." });
  }
  if (!VALID_GOALS.has(goal)) {
    return res.status(400).json({ error: "Invalid goal selection." });
  }
  if (!VALID_STYLES.has(style)) {
    return res.status(400).json({ error: "Invalid study style selection." });
  }
  if (!Number.isFinite(hours) || hours < 0.5 || hours > 5.0) {
    return res.status(400).json({ error: "Daily hours must be between 0.5 and 5.0." });
  }

  const updated = await db.updateUserProfile(req.user.id, displayName, goal, style, hours, useKhanAcademy);
  res.json(await buildPublicSessionPayload(updated));
}));

app.get("/api/exam/questions/:subject", requireAuth, requirePlacementMode, (req, res) => {
  const subj = req.params.subject;
  if (!ORDER.includes(subj)) {
    return res.status(404).json({ error: "Unknown subject." });
  }
  res.json({
    subject: subj,
    symbol: SUBJECTS[subj].symbol,
    tagline: SUBJECTS[subj].tagline,
    questions: getClientQuestions(subj)
  });
});

app.post("/api/exam/submit/:subject", requireAuth, requirePlacementMode, asyncHandler(async (req, res) => {
  const subj = req.params.subject;
  if (!ORDER.includes(subj)) {
    return res.status(404).json({ error: "Unknown subject." });
  }

  const model = SUBJECTS[subj];
  const answers = req.body.answers;
  if (!Array.isArray(answers) || answers.length !== model.questions.length) {
    return res.status(400).json({ error: "All questions must be answered before submitting." });
  }

  for (let i = 0; i < answers.length; i += 1) {
    const val = answers[i];
    const maxChoice = model.questions[i].choices.length;
    if (!Number.isInteger(val) || val < 0 || val > maxChoice) {
      return res.status(400).json({ error: "Invalid answer selection detected." });
    }
  }

  const score = model.questions.reduce((acc, q, idx) => acc + (answers[idx] === q.correct ? 1 : 0), 0);
  const levelIndex = tierIndex(score, model.questions.length);

  await db.upsertExamResult(req.user.id, subj, score, levelIndex, answers);

  const sessionPayload = await buildPublicSessionPayload(req.user);
  const allDone = sessionPayload.allDone;

  const reviewItems = model.questions.map((q, idx) => {
    const picked = answers[idx];
    const noIdea = picked === q.choices.length;
    const isCorrect = picked === q.correct;
    return {
      prompt: q.prompt,
      pickedText: noIdea ? "I have no idea" : q.choices[picked],
      correctText: allDone ? q.choices[q.correct] : null,
      isCorrect: allDone ? isCorrect : null,
      noIdea,
      explain: q.explain,
      ka: q.ka
    };
  });

  res.json({
    subject: subj,
    tier: allDone ? model.tracks[levelIndex].tier : null,
    score: allDone ? score : null,
    totalQuestions: model.questions.length,
    reviewItems,
    ...sessionPayload
  });
}));

app.get("/api/exam/plan", requireAuth, asyncHandler(async (req, res) => {
  const payload = await buildPublicSessionPayload(req.user);
  if (!payload.allDone) {
    return res.status(403).json({ error: "Complete all three placement tests to view your study plan." });
  }
  res.json(payload);
}));

app.post("/api/study/unlock", requireAuth, asyncHandler(async (req, res) => {
  const examMap = await db.getUserExamResults(req.user.id);
  const allDone = ORDER.every((s) => Boolean(examMap[s]));
  if (!allDone) {
    return res.status(403).json({
      error: "You must complete all 3 placement exams and view your study plan before unlocking the Daily Study App."
    });
  }

  if (req.user.study_unlocked !== 1) {
    await db.markStudyUnlocked(req.user.id);

    const profile = {
      name: req.user.display_name,
      goal: req.user.goal,
      style: req.user.style,
      hours: req.user.hours,
      useKhanAcademy: Boolean(req.user.use_khan_academy)
    };
    const plan = buildPlanData(profile, examMap);

    await db.ensureDailyGoalRow(req.user.id, plan.totalMinutes);

    const taskCount = await db.getTaskCount(req.user.id);
    if (taskCount === 0) {
      for (const block of plan.blocks) {
        await db.createTask(
          req.user.id,
          `${block.tier}: ${block.start.name} (${block.focus})`,
          block.subject,
          block.minutes
        );
      }
      await db.createTask(
        req.user.id,
        "Review missed concepts & write 3 key takeaways in notes",
        "General",
        15
      );
    }

    const existingNote = await db.getNotes(req.user.id);
    if (!existingNote) {
      await db.saveNotes(
        req.user.id,
        `Study Plan Summary (${req.user.goal} · ${req.user.style})\n` +
          plan.blocks
            .map((b) => `- ${b.subject}: ${b.tier} (${b.minutes}m/day) -> ${b.start.name}`)
            .join("\n")
      );
    }

    const cardCount = await db.getFlashcardCount(req.user.id);
    if (cardCount === 0) {
      await db.createFlashcard(req.user.id, "Math", "Derivative of f(x) = x^n", "f'(x) = n * x^(n-1) (Power Rule)");
      await db.createFlashcard(req.user.id, "Physics", "Newton's Second Law", "F_net = m * a (Force = mass × acceleration)");
      await db.createFlashcard(req.user.id, "Chemistry", "Molarity formula (M)", "M = moles of solute / liters of solution");
    }
  }

  const updated = await db.getUserById(req.user.id);
  res.json(await buildPublicSessionPayload(updated));
}));

// ------------------------------------------------------------------
// Daily Study App API (Strictly protected by requireUnlockedStudy)
// ------------------------------------------------------------------
app.get("/api/study/state", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const payload = await buildPublicSessionPayload(req.user);
  const defaultMinutes = payload.plan ? payload.plan.totalMinutes : Math.round(req.user.hours * 60);
  const goalRow = await db.ensureDailyGoalRow(req.user.id, defaultMinutes);
  const tasks = await db.getTasks(req.user.id);
  const notes = await db.getNotes(req.user.id);
  const flashcards = await db.getFlashcards(req.user.id);

  res.json({
    ...payload,
    goalData: {
      targetMinutes: goalRow.target_minutes,
      loggedMinutes: goalRow.logged_minutes,
      targetTasks: goalRow.target_tasks,
      focusText: goalRow.focus_text,
      goalDate: goalRow.goal_date
    },
    tasks,
    notes,
    flashcards
  });
}));

app.post("/api/study/tasks", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const subject = typeof req.body.subject === "string" ? req.body.subject : "General";
  const minutes = Number(req.body.minutes ?? 25);

  if (title.length < 1 || title.length > 140) {
    return res.status(400).json({ error: "Task title must be 1\u2013140 characters." });
  }
  if (!VALID_TASK_SUBJECTS.has(subject)) {
    return res.status(400).json({ error: "Invalid task subject." });
  }
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 240) {
    return res.status(400).json({ error: "Task minutes must be an integer between 5 and 240." });
  }

  const count = await db.getTaskCount(req.user.id);
  if (count >= 60) {
    return res.status(400).json({ error: "Task limit reached (60). Remove completed tasks first." });
  }

  const task = await db.createTask(req.user.id, title, subject, minutes);
  res.status(201).json(task);
}));

app.patch("/api/study/tasks/:id", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return res.status(400).json({ error: "Invalid task ID." });
  }

  const existing = await db.getTaskById(taskId, req.user.id);
  if (!existing) {
    return res.status(404).json({ error: "Task not found." });
  }

  const title = typeof req.body.title === "string" ? req.body.title.trim() : existing.title;
  const subject = typeof req.body.subject === "string" ? req.body.subject : existing.subject;
  const minutes = req.body.minutes !== undefined ? Number(req.body.minutes) : existing.minutes;
  const completed = req.body.completed !== undefined ? Boolean(req.body.completed) : Boolean(existing.completed);

  if (title.length < 1 || title.length > 140) {
    return res.status(400).json({ error: "Task title must be 1\u2013140 characters." });
  }
  if (!VALID_TASK_SUBJECTS.has(subject)) {
    return res.status(400).json({ error: "Invalid task subject." });
  }
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 240) {
    return res.status(400).json({ error: "Task minutes must be 5\u2013240." });
  }

  res.json(await db.updateTask(taskId, req.user.id, title, subject, minutes, completed));
}));

app.delete("/api/study/tasks/:id", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const taskId = Number(req.params.id);
  if (!Number.isInteger(taskId) || taskId <= 0) {
    return res.status(400).json({ error: "Invalid task ID." });
  }
  const deleted = await db.deleteTask(taskId, req.user.id);
  if (!deleted) {
    return res.status(404).json({ error: "Task not found." });
  }
  res.json({ ok: true });
}));

app.post("/api/study/tasks/reset-day", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const mode = req.body.mode === "clearCompleted" ? "clearCompleted" : "uncheckAll";
  const tasks = await db.resetDayTasks(req.user.id, mode);
  res.json({ tasks });
}));

app.put("/api/study/goals", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const goalRow = await db.ensureDailyGoalRow(req.user.id, Math.round(req.user.hours * 60));

  const targetMinutes = req.body.targetMinutes !== undefined
    ? Number(req.body.targetMinutes)
    : goalRow.target_minutes;
  const targetTasks = req.body.targetTasks !== undefined
    ? Number(req.body.targetTasks)
    : goalRow.target_tasks;
  const focusText = typeof req.body.focusText === "string"
    ? req.body.focusText.trim()
    : goalRow.focus_text;

  if (!Number.isInteger(targetMinutes) || targetMinutes < 10 || targetMinutes > 600) {
    return res.status(400).json({ error: "Target minutes must be between 10 and 600." });
  }
  if (!Number.isInteger(targetTasks) || targetTasks < 1 || targetTasks > 30) {
    return res.status(400).json({ error: "Target tasks must be between 1 and 30." });
  }
  if (focusText.length < 1 || focusText.length > 160) {
    return res.status(400).json({ error: "Daily focus goal must be 1\u2013160 characters." });
  }

  await db.updateDailyGoal(req.user.id, targetMinutes, targetTasks, focusText);

  res.json({
    targetMinutes,
    loggedMinutes: goalRow.logged_minutes,
    targetTasks,
    focusText,
    goalDate: goalRow.goal_date
  });
}));

app.post("/api/study/timer/log", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const minutes = Number(req.body.minutes);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
    return res.status(400).json({ error: "Logged timer minutes must be an integer between 1 and 180." });
  }

  const goalRow = await db.ensureDailyGoalRow(req.user.id, Math.round(req.user.hours * 60));
  const newLogged = Math.min(1440, goalRow.logged_minutes + minutes);

  const today = db.todayISO();
  let newStreak = req.user.streak || 0;
  const streakChanged = req.user.last_study_date !== today;
  if (streakChanged) {
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    newStreak = req.user.last_study_date === yesterday ? newStreak + 1 : 1;
  }

  await db.updateStudyMinutesAndStreak(req.user.id, newLogged, newStreak, today, streakChanged);

  res.json({
    loggedMinutes: newLogged,
    targetMinutes: goalRow.target_minutes,
    streak: newStreak
  });
}));

app.put("/api/study/notes", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const content = typeof req.body.content === "string" ? req.body.content : "";
  if (content.length > 10000) {
    return res.status(400).json({ error: "Notes cannot exceed 10,000 characters." });
  }
  await db.saveNotes(req.user.id, content);
  res.json({ ok: true, length: content.length });
}));

app.post("/api/study/flashcards", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const subject = typeof req.body.subject === "string" ? req.body.subject : "General";
  const front = typeof req.body.front === "string" ? req.body.front.trim() : "";
  const back = typeof req.body.back === "string" ? req.body.back.trim() : "";

  if (!VALID_TASK_SUBJECTS.has(subject)) {
    return res.status(400).json({ error: "Invalid subject." });
  }
  if (front.length < 1 || front.length > 200 || back.length < 1 || back.length > 400) {
    return res.status(400).json({ error: "Flashcard prompt (1\u2013200) and answer (1\u2013400) are required." });
  }

  const count = await db.getFlashcardCount(req.user.id);
  if (count >= 100) {
    return res.status(400).json({ error: "Flashcard limit reached (100)." });
  }

  const card = await db.createFlashcard(req.user.id, subject, front, back);
  res.status(201).json(card);
}));

app.delete("/api/study/flashcards/:id", requireAuth, requireUnlockedStudy, asyncHandler(async (req, res) => {
  const cardId = Number(req.params.id);
  if (!Number.isInteger(cardId) || cardId <= 0) {
    return res.status(400).json({ error: "Invalid flashcard ID." });
  }
  const deleted = await db.deleteFlashcard(cardId, req.user.id);
  if (!deleted) {
    return res.status(404).json({ error: "Flashcard not found." });
  }
  res.json({ ok: true });
}));

app.put("/api/study/preferences", requireAuth, asyncHandler(async (req, res) => {
  const theme = typeof req.body.theme === "string" ? req.body.theme : req.user.theme;
  const background = typeof req.body.background === "string" ? req.body.background : req.user.background;

  if (!VALID_THEMES.has(theme)) {
    return res.status(400).json({ error: "Invalid theme." });
  }
  if (!VALID_BACKGROUNDS.has(background)) {
    return res.status(400).json({ error: "Invalid background preset." });
  }

  await db.updatePreferences(req.user.id, theme, background);
  res.json({ theme, background });
}));

app.use(express.static(path.join(__dirname, "public")));

app.use("/api", (req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

app.use((err, req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error." });
});

async function startServer() {
  await db.initDb();
  return app.listen(PORT, () => {
    console.log(
      `STEM Compass server running at http://localhost:${PORT} (${db.usePostgres ? "PostgreSQL" : "SQLite"})`
    );
  });
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
