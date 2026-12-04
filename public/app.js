const messagesEl = document.getElementById("messages");
const composer = document.getElementById("composer");
const input = document.getElementById("input");
const resetBtn = document.getElementById("resetBtn");
const logoutBtn = document.getElementById("logoutBtn");
const volunteerNameEl = document.getElementById("volunteerName");
const timerEl = document.getElementById("shiftTimer");

let shiftStart = Date.now();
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

async function init() {
  try {
    const res = await fetch("/api/me");
    if (!res.ok) {
      window.location.href = "/login.html";
      return;
    }
    const data = await res.json();
    volunteerNameEl.textContent = data.volunteerName;
    addBubble("system", "Shift started.");
    addBubble("assistant", "Welcome to the hotline. Would you like to get started?");
  } catch (err) {
    window.location.href = "/login.html";
  }
}
init();

composer.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = "";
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
      addBubble("assistant", data.reply);
    }
  } catch (err) {
    thinking.remove();
    addBubble("system", "Could not reach the server.");
  } finally {
    sendBtn.disabled = false;
    input.focus();
  }
});

resetBtn.addEventListener("click", async () => {
  await fetch("/api/reset", { method: "POST" });
  messagesEl.innerHTML = "";
  addBubble("system", "New conversation started.");
  addBubble("assistant", "Welcome to the hotline. Would you like to get started?");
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
