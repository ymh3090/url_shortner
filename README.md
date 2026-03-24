# URL Shortener

A minimal URL shortener built with **Express.js** (Node.js web framework), **SQLite** (via sql.js), and a plain HTML frontend.

---

## Project structure

```
url-shortener/
├── server.js          ← all backend logic (Express + SQLite)
├── public/
│   └── index.html     ← the frontend (no CSS, just HTML + JS)
├── urls.db            ← SQLite database file (auto-created on first run)
├── package.json       ← project metadata + dependency list
└── node_modules/      ← installed packages (never touch this manually)
```

---

## Installation

> **Prerequisites:** Node.js 18 or later installed.  
> Check with: `node -v`

```bash
# 1. Clone or copy this folder, then enter it
cd url-shortener

# 2. Install all dependencies listed in package.json
npm install

# 3. Start the server
node server.js
```

Open your browser at **http://localhost:3000**

---

## How to use

1. Paste any long URL into the text box (must start with `http://` or `https://`).
2. Click **Shorten**.
3. A short link like `http://localhost:3000/V1StGX` appears — click it to be redirected.
4. All previously shortened URLs are shown in the table below.

---

## Quick API reference

| Method | Path            | What it does                        |
|--------|-----------------|-------------------------------------|
| POST   | `/api/shorten`  | Accept a long URL, return short URL |
| GET    | `/api/urls`     | Return all stored URL pairs         |
| GET    | `/:code`        | Redirect to the original long URL   |

See [API_GUIDE.md](./API_GUIDE.md) for a deep-dive with code comments.  
See [SQLITE_GUIDE.md](./SQLITE_GUIDE.md) for a SQLite + sql.js explainer.

---

## Stopping the server

Press `Ctrl + C` in the terminal.

---

## Dependencies

| Package   | Why it's used                                     |
|-----------|---------------------------------------------------|
| `express` | Web framework — handles routes, request, response |
| `sql.js`  | SQLite compiled to JavaScript — no C compiler needed |
| `nanoid`  | Generates short random IDs like `"V1StGX"`        |
