const messagesEl = document.getElementById("messages");
const composer = document.getElementById("composer");
const input = document.getElementById("input");
const resetBtn = document.getElementById("resetBtn");
const logoutBtn = document.getElementById("logoutBtn");
const volunteerNameEl = document.getElementById("volunteerName");
const timerEl = document.getElementById("shiftTimer");

let shiftStart = Date.now();
let volunteerName = "";

function openingLine() {
  const name = volunteerName || "there";
  return (
    `Hi, ${name}. I am an assistant to help answer questions or look up people in Airtable.\n` +
    `OPTIONS: Look up a referral|I'm on a call now|No calls right now -- does anyone need a callback?`
  );
}
setInterval(() => {
  const secs = Math.floor((Date.now() - shiftStart) / 1000);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  timerEl.textContent = `${mm}:${ss}`;
}, 1000);

function addBubble(role, text) {
  const div = document.createElement("div");
  div.className = `bubble ${role}`;
  div.textContent = text;
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return div;
}

// Pulls a trailing "OPTIONS: A|B|C" line off an assistant reply (see lib/claude.js),
// returning the cleaned text plus the list of button labels (empty if none/invalid).
function extractOptions(text) {
  const match = text.match(/\n?OPTIONS:\s*(.+)\s*$/i);
  if (!match) return { text, options: [] };
  const options = match[1]
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
  if (options.length < 2 || options.length > 4) return { text, options: [] };
  return { text: text.slice(0, match.index).trimEnd(), options };
}

function addAssistantBubble(rawText) {
  const { text, options } = extractOptions(rawText);
  addBubble("assistant", text);
  if (options.length) addQuickReplies(options);
}

function addQuickReplies(options) {
  const wrap = document.createElement("div");
  wrap.className = "quick-replies";
  options.forEach((label) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "quick-reply";
    btn.textContent = label;
    btn.addEventListener("click", () => {
      // Once any option is picked, the whole group is spent -- remove the buttons
      // so an operator can't double-submit or pick a second, stale option later.
      wrap.remove();
      sendMessage(label);
    });
    wrap.appendChild(btn);
  });
  messagesEl.appendChild(wrap);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function sendMessage(text) {
  text = text.trim();
  if (!text) return;
  addBubble("user", text);

  const sendBtn = composer.querySelector("button");
  sendBtn.disabled = true;
  const thinking = addBubble("system", "Thinking…");

  try {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text }),
    });
    thinking.remove();
    const data = await res.json();
    if (!res.ok) {
      addBubble("system", data.error || "Something went wrong.");
    } else {
      addAssistantBubble(data.reply);
    }
  } catch (err) {
    thinking.remove();
    addBubble("system", "Could not reach the server.");
  } finally {
    sendBtn.disabled = false;
    input.focus();
  }
}

async function init() {
  try {
    const res = await fetch("/api/me");
    if (!res.ok) {
      window.location.href = "/login.html";
      return;
    }
    const data = await res.json();
    volunteerName = data.volunteerName;
    volunteerNameEl.textContent = data.volunteerName;
    addBubble("system", "Shift started.");
    addBubble("assistant", openingLine());
  } catch (err) {
    window.location.href = "/login.html";
  }
}
init();

composer.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = input.value;
  input.value = "";
  sendMessage(text);
});

resetBtn.addEventListener("click", async () => {
  await fetch("/api/reset", { method: "POST" });
  messagesEl.innerHTML = "";
  addBubble("system", "New conversation started.");
  addBubble("assistant", openingLine());
});

logoutBtn.addEventListener("click", async () => {
  await fetch("/api/logout", { method: "POST" });
  window.location.href = "/login.html";
});

input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    composer.requestSubmit();
  }
});
