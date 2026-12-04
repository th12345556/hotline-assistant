require("dotenv").config();
const path = require("path");
const express = require("express");
const cookieSession = require("cookie-session");
const { runTurn } = require("./lib/claude");

const app = express();
app.use(express.json({ limit: "1mb" }));

const SESSION_SECRET = process.env.SESSION_SECRET || "change-me-in-production";
app.use(
  cookieSession({
    name: "hotline_session",
    secret: SESSION_SECRET,
    maxAge: 12 * 60 * 60 * 1000, // 12 hours, covers a long shift
  })
);

// In-memory conversation store, keyed by session id. Fine for a small number of
// concurrent volunteers on one server process; if you outgrow that, move this to
// a real store (e.g. Redis) -- the shape is simple (an array of Anthropic
// message objects per session).
const conversations = new Map();

function requireLogin(req, res, next) {
  if (req.session && req.session.loggedIn) return next();
  if (req.path.startsWith("/api/")) {
    return res.status(401).json({ error: "Not logged in." });
  }
  return res.redirect("/login.html");
}

app.post("/api/login", (req, res) => {
  const passcode = process.env.VOLUNTEER_PASSCODE;
  if (!passcode) {
    return res.status(500).json({ error: "Server is missing VOLUNTEER_PASSCODE." });
  }
  if (req.body.passcode === passcode) {
    req.session.loggedIn = true;
    req.session.volunteerName = (req.body.name || "").trim().slice(0, 60) || "Volunteer";
    return res.json({ ok: true });
  }
  return res.status(401).json({ error: "Wrong passcode." });
});

app.post("/api/logout", (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

app.get("/api/me", requireLogin, (req, res) => {
  res.json({ volunteerName: req.session.volunteerName });
});

app.post("/api/chat", requireLogin, async (req, res) => {
  const message = (req.body.message || "").toString().slice(0, 4000);
  if (!message.trim()) return res.status(400).json({ error: "Empty message." });

  const sessionId = req.session._sid || (req.session._sid = Math.random().toString(36).slice(2));
  const history = conversations.get(sessionId) || [];
  history.push({ role: "user", content: message });

  try {
    const { history: updated, reply } = await runTurn(history);
    conversations.set(sessionId, updated);
    res.json({ reply });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: String(err.message || err) });
  }
});

app.post("/api/reset", requireLogin, (req, res) => {
  const sessionId = req.session._sid;
  if (sessionId) conversations.delete(sessionId);
  res.json({ ok: true });
});

// Static files (login page is public; everything else requires login).
app.use("/login.html", express.static(path.join(__dirname, "public", "login.html")));
app.use(express.static(path.join(__dirname, "public"), { index: false }));
app.get("/", requireLogin, (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Hotline Shift Assistant listening on port ${PORT}`);
});
