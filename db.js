"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const usePostgres = Boolean(process.env.DATABASE_URL);
let pgPool = null;
let sqliteDb = null;

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash).split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function toPgSql(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

async function queryAll(sql, params = []) {
  if (usePostgres) {
    const res = await pgPool.query(toPgSql(sql), params);
    return res.rows;
  }
  return sqliteDb.prepare(sql).all(...params);
}

async function queryGet(sql, params = []) {
  if (usePostgres) {
    const res = await pgPool.query(toPgSql(sql), params);
    return res.rows[0] || null;
  }
  return sqliteDb.prepare(sql).get(...params) || null;
}

async function queryRun(sql, params = []) {
  if (usePostgres) {
    const res = await pgPool.query(toPgSql(sql), params);
    return { changes: res.rowCount || 0 };
  }
  const info = sqliteDb.prepare(sql).run(...params);
  return { changes: info.changes || 0, lastInsertRowid: info.lastInsertRowid };
}

async function initDb() {
  if (usePostgres) {
    const { Pool } = require("pg");
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_SSL === "false" ? false : { rejectUnauthorized: false }
    });

    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        goal TEXT NOT NULL DEFAULT 'High School',
        style TEXT NOT NULL DEFAULT 'Concept-First',
        hours DOUBLE PRECISION NOT NULL DEFAULT 2.0,
        use_khan_academy INTEGER NOT NULL DEFAULT 1,
        study_unlocked INTEGER NOT NULL DEFAULT 0,
        theme TEXT NOT NULL DEFAULT 'light',
        background TEXT NOT NULL DEFAULT 'constellation',
        streak INTEGER NOT NULL DEFAULT 0,
        last_study_date TEXT DEFAULT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at BIGINT NOT NULL,
        created_at BIGINT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS exam_results (
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        subject TEXT NOT NULL,
        score INTEGER NOT NULL,
        level_index INTEGER NOT NULL,
        answers_json TEXT NOT NULL,
        completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (user_id, subject)
      );

      CREATE TABLE IF NOT EXISTS study_goals (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        target_minutes INTEGER NOT NULL DEFAULT 120,
        logged_minutes INTEGER NOT NULL DEFAULT 0,
        target_tasks INTEGER NOT NULL DEFAULT 3,
        focus_text TEXT NOT NULL DEFAULT 'Complete today''s core STEM study blocks',
        goal_date TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS study_tasks (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        subject TEXT NOT NULL DEFAULT 'General',
        minutes INTEGER NOT NULL DEFAULT 25,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS study_notes (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        content TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS study_flashcards (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        subject TEXT NOT NULL DEFAULT 'General',
        front TEXT NOT NULL,
        back TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
    return;
  }

  const { DatabaseSync } = require("node:sqlite");
  const DATA_DIR = path.join(__dirname, "data");
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  sqliteDb = new DatabaseSync(path.join(DATA_DIR, "stem-compass.db"));
  sqliteDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      goal TEXT NOT NULL DEFAULT 'High School',
      style TEXT NOT NULL DEFAULT 'Concept-First',
      hours REAL NOT NULL DEFAULT 2.0,
      use_khan_academy INTEGER NOT NULL DEFAULT 1,
      study_unlocked INTEGER NOT NULL DEFAULT 0,
      theme TEXT NOT NULL DEFAULT 'light',
      background TEXT NOT NULL DEFAULT 'constellation',
      streak INTEGER NOT NULL DEFAULT 0,
      last_study_date TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exam_results (
      user_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      score INTEGER NOT NULL,
      level_index INTEGER NOT NULL,
      answers_json TEXT NOT NULL,
      completed_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, subject),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_goals (
      user_id INTEGER PRIMARY KEY,
      target_minutes INTEGER NOT NULL DEFAULT 120,
      logged_minutes INTEGER NOT NULL DEFAULT 0,
      target_tasks INTEGER NOT NULL DEFAULT 3,
      focus_text TEXT NOT NULL DEFAULT 'Complete today''s core STEM study blocks',
      goal_date TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      subject TEXT NOT NULL DEFAULT 'General',
      minutes INTEGER NOT NULL DEFAULT 25,
      completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_notes (
      user_id INTEGER PRIMARY KEY,
      content TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS study_flashcards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      subject TEXT NOT NULL DEFAULT 'General',
      front TEXT NOT NULL,
      back TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

async function getUserByUsername(username) {
  return queryGet("SELECT * FROM users WHERE username = ?", [username]);
}

async function getUserById(id) {
  return queryGet("SELECT * FROM users WHERE id = ?", [id]);
}

async function createUser(username, displayName, passwordHash) {
  if (usePostgres) {
    const res = await pgPool.query(
      "INSERT INTO users (username, display_name, password_hash) VALUES ($1, $2, $3) RETURNING *",
      [username, displayName, passwordHash]
    );
    return res.rows[0];
  }
  const info = sqliteDb
    .prepare("INSERT INTO users (username, display_name, password_hash) VALUES (?, ?, ?)")
    .run(username, displayName, passwordHash);
  return getUserById(info.lastInsertRowid);
}

async function deleteUserByUsername(username) {
  return queryRun("DELETE FROM users WHERE username = ?", [username]);
}

async function updateUserProfile(userId, displayName, goal, style, hours, useKhanAcademy) {
  await queryRun(
    "UPDATE users SET display_name = ?, goal = ?, style = ?, hours = ?, use_khan_academy = ? WHERE id = ?",
    [displayName, goal, style, hours, useKhanAcademy ? 1 : 0, userId]
  );
  return getUserById(userId);
}

async function createSession(userId, ttlMs) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const expiresAt = now + ttlMs;
  await queryRun(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
    [tokenHash, userId, expiresAt, now]
  );
  return { rawToken, expiresAt };
}

async function getUserBySessionToken(rawToken) {
  if (!rawToken || typeof rawToken !== "string") return null;
  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  return queryGet(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?`,
    [tokenHash, now]
  );
}

async function deleteSession(rawToken) {
  if (!rawToken || typeof rawToken !== "string") return;
  await queryRun("DELETE FROM sessions WHERE token_hash = ?", [hashToken(rawToken)]);
}

async function pruneExpiredSessions() {
  await queryRun("DELETE FROM sessions WHERE expires_at <= ?", [Date.now()]);
}

async function getUserExamResults(userId) {
  const rows = await queryAll(
    "SELECT subject, score, level_index, answers_json, completed_at FROM exam_results WHERE user_id = ?",
    [userId]
  );
  const map = {};
  for (const row of rows) {
    let answers = [];
    try {
      answers = JSON.parse(row.answers_json);
    } catch {
      answers = [];
    }
    map[row.subject] = {
      score: row.score,
      levelIndex: row.level_index,
      answers,
      completedAt: row.completed_at
    };
  }
  return map;
}

async function upsertExamResult(userId, subject, score, levelIndex, answers) {
  const answersJson = JSON.stringify(answers);
  await queryRun(
    `INSERT INTO exam_results (user_id, subject, score, level_index, answers_json)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, subject) DO UPDATE SET
       score = excluded.score,
       level_index = excluded.level_index,
       answers_json = excluded.answers_json,
       completed_at = CURRENT_TIMESTAMP`,
    [userId, subject, score, levelIndex, answersJson]
  );
}

async function markStudyUnlocked(userId) {
  await queryRun("UPDATE users SET study_unlocked = 1 WHERE id = ?", [userId]);
}

async function ensureDailyGoalRow(userId, defaultMinutes) {
  const today = todayISO();
  let goal = await queryGet("SELECT * FROM study_goals WHERE user_id = ?", [userId]);
  if (!goal) {
    await queryRun(
      `INSERT INTO study_goals (user_id, target_minutes, logged_minutes, target_tasks, focus_text, goal_date)
       VALUES (?, ?, 0, 3, 'Complete today''s core STEM study blocks', ?)`,
      [userId, defaultMinutes, today]
    );
    goal = await queryGet("SELECT * FROM study_goals WHERE user_id = ?", [userId]);
  } else if (goal.goal_date !== today) {
    await queryRun("UPDATE study_goals SET logged_minutes = 0, goal_date = ? WHERE user_id = ?", [
      today,
      userId
    ]);
    goal.logged_minutes = 0;
    goal.goal_date = today;
  }
  return goal;
}

async function updateDailyGoal(userId, targetMinutes, targetTasks, focusText) {
  await queryRun(
    "UPDATE study_goals SET target_minutes = ?, target_tasks = ?, focus_text = ? WHERE user_id = ?",
    [targetMinutes, targetTasks, focusText, userId]
  );
}

async function updateStudyMinutesAndStreak(userId, newLogged, newStreak, today, streakChanged) {
  await queryRun("UPDATE study_goals SET logged_minutes = ? WHERE user_id = ?", [newLogged, userId]);
  if (streakChanged) {
    await queryRun("UPDATE users SET streak = ?, last_study_date = ? WHERE id = ?", [
      newStreak,
      today,
      userId
    ]);
  }
}

async function getTasks(userId) {
  const rows = await queryAll(
    "SELECT id, title, subject, minutes, completed FROM study_tasks WHERE user_id = ? ORDER BY id ASC",
    [userId]
  );
  return rows.map((t) => ({
    id: t.id,
    title: t.title,
    subject: t.subject,
    minutes: t.minutes,
    completed: Boolean(t.completed)
  }));
}

async function getTaskCount(userId) {
  const row = await queryGet("SELECT COUNT(*) AS cnt FROM study_tasks WHERE user_id = ?", [userId]);
  return Number(row ? row.cnt : 0);
}

async function createTask(userId, title, subject, minutes) {
  if (usePostgres) {
    const res = await pgPool.query(
      "INSERT INTO study_tasks (user_id, title, subject, minutes, completed) VALUES ($1, $2, $3, $4, 0) RETURNING id, title, subject, minutes, completed",
      [userId, title, subject, minutes]
    );
    const t = res.rows[0];
    return { id: t.id, title: t.title, subject: t.subject, minutes: t.minutes, completed: Boolean(t.completed) };
  }
  const info = sqliteDb
    .prepare("INSERT INTO study_tasks (user_id, title, subject, minutes, completed) VALUES (?, ?, ?, ?, 0)")
    .run(userId, title, subject, minutes);
  const t = sqliteDb
    .prepare("SELECT id, title, subject, minutes, completed FROM study_tasks WHERE id = ? AND user_id = ?")
    .get(info.lastInsertRowid, userId);
  return { id: t.id, title: t.title, subject: t.subject, minutes: t.minutes, completed: Boolean(t.completed) };
}

async function getTaskById(taskId, userId) {
  return queryGet("SELECT * FROM study_tasks WHERE id = ? AND user_id = ?", [taskId, userId]);
}

async function updateTask(taskId, userId, title, subject, minutes, completed) {
  await queryRun(
    "UPDATE study_tasks SET title = ?, subject = ?, minutes = ?, completed = ? WHERE id = ? AND user_id = ?",
    [title, subject, minutes, completed ? 1 : 0, taskId, userId]
  );
  return { id: taskId, title, subject, minutes, completed: Boolean(completed) };
}

async function deleteTask(taskId, userId) {
  const res = await queryRun("DELETE FROM study_tasks WHERE id = ? AND user_id = ?", [taskId, userId]);
  return res.changes > 0;
}

async function resetDayTasks(userId, mode) {
  if (mode === "clearCompleted") {
    await queryRun("DELETE FROM study_tasks WHERE user_id = ? AND completed = 1", [userId]);
  } else {
    await queryRun("UPDATE study_tasks SET completed = 0 WHERE user_id = ?", [userId]);
  }
  return getTasks(userId);
}

async function getNotes(userId) {
  const row = await queryGet("SELECT content FROM study_notes WHERE user_id = ?", [userId]);
  return row ? row.content : "";
}

async function saveNotes(userId, content) {
  await queryRun(
    `INSERT INTO study_notes (user_id, content, updated_at)
     VALUES (?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id) DO UPDATE SET
       content = excluded.content,
       updated_at = CURRENT_TIMESTAMP`,
    [userId, content]
  );
}

async function getFlashcards(userId) {
  return queryAll(
    "SELECT id, subject, front, back FROM study_flashcards WHERE user_id = ? ORDER BY id DESC",
    [userId]
  );
}

async function getFlashcardCount(userId) {
  const row = await queryGet("SELECT COUNT(*) AS cnt FROM study_flashcards WHERE user_id = ?", [userId]);
  return Number(row ? row.cnt : 0);
}

async function createFlashcard(userId, subject, front, back) {
  if (usePostgres) {
    const res = await pgPool.query(
      "INSERT INTO study_flashcards (user_id, subject, front, back) VALUES ($1, $2, $3, $4) RETURNING id, subject, front, back",
      [userId, subject, front, back]
    );
    return res.rows[0];
  }
  const info = sqliteDb
    .prepare("INSERT INTO study_flashcards (user_id, subject, front, back) VALUES (?, ?, ?, ?)")
    .run(userId, subject, front, back);
  return { id: info.lastInsertRowid, subject, front, back };
}

async function deleteFlashcard(cardId, userId) {
  const res = await queryRun("DELETE FROM study_flashcards WHERE id = ? AND user_id = ?", [cardId, userId]);
  return res.changes > 0;
}

async function updatePreferences(userId, theme, background) {
  await queryRun("UPDATE users SET theme = ?, background = ? WHERE id = ?", [theme, background, userId]);
}

module.exports = {
  usePostgres,
  initDb,
  todayISO,
  hashPassword,
  verifyPassword,
  getUserByUsername,
  getUserById,
  createUser,
  deleteUserByUsername,
  updateUserProfile,
  createSession,
  getUserBySessionToken,
  deleteSession,
  pruneExpiredSessions,
  getUserExamResults,
  upsertExamResult,
  markStudyUnlocked,
  ensureDailyGoalRow,
  updateDailyGoal,
  updateStudyMinutesAndStreak,
  getTasks,
  getTaskCount,
  createTask,
  getTaskById,
  updateTask,
  deleteTask,
  resetDayTasks,
  getNotes,
  saveNotes,
  getFlashcards,
  getFlashcardCount,
  createFlashcard,
  deleteFlashcard,
  updatePreferences
};
