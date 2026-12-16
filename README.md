# STEM Compass

A placement check for Math, Physics, and Chemistry that unlocks a personalized **Daily Study App** once the user completes their placement exams, sees their scores and levels, and generates their study plan.

## Architecture

- `server.js` — Node.js + Express backend with security headers (`helmet` + strict CSP), rate limiting, CSRF custom-header validation, and `HttpOnly` session cookies.
- `db.js` — SQLite persistence (`node:sqlite`, stored in `data/stem-compass.db`) with salted `scrypt` password hashing and SHA-256 hashed session tokens.
- `questions.js` — Server-side question bank, exam grading, and study plan generator.
- `public/index.html` — Semantic HTML for authentication, onboarding, placement exams, study plan, and the unlocked Daily Study App.
- `public/styles.css` — Extracted and organized stylesheet including Daily Study App components and 6 background themes.
- `public/app.js` — Frontend application logic and REST API integration.
- `public/theme-init.js` — Initial light/dark theme loader (no inline scripts).

## Running locally

```bash
npm install
npm start
```

Then open <http://localhost:3000>.

## How the Unlock Flow Works

1. **Sign up / Sign in** to create a protected session.
2. **Complete Onboarding & Placement Exams** (Math, Physics, Chemistry — graded on the server).
3. **View Score, Level & Study Plan** (`HS Base`, `HS / AP`, or `College 1`).
4. **Unlock Daily Study App** — Once unlocked, the placement exams and setup dashboard are hidden and replaced by your personal Daily Study App:
   - **Daily Checklist** (add, edit, complete, delete, reset day)
   - **Daily Goals** (editable target minutes, target tasks, daily focus)
   - **Study Timer** (Pomodoro presets + custom timer that logs minutes & streak)
   - **Notes Scratchpad** (auto-saved)
   - **Flashcards** (create, flip, delete)
   - **Background & Theme Customizer** (6 background presets + Day/Night mode)
