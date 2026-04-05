// --- Shared Clipboard ---
const clipboardInput = document.getElementById("clipboard-input");
const clipboardShare = document.getElementById("clipboard-share");
const clipboardList = document.getElementById("clipboard-list");
const clipboardClear = document.getElementById("clipboard-clear");

let clipboardWs = null;
let clipboardReconnectTimer = null;

function connectClipboardWs() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  clipboardWs = new WebSocket(`${protocol}//${location.host}/ws/clipboard`);

  clipboardWs.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === "clipboard") {
      if (data.action === "history" && data.items) {
        renderClipboard(data.items);
      } else if (data.action === "new" && data.item) {
        prependClipboardItem(data.item);
      } else if (data.action === "clear") {
        clipboardList.innerHTML = '<div class="message status">Clipboard is empty</div>';
      } else if (data.action === "delete") {
        const el = document.getElementById(`clip-${data.item.id}`);
        if (el) el.remove();
      }
    }
  };

  clipboardWs.onclose = () => {
    clipboardReconnectTimer = setTimeout(connectClipboardWs, 3000);
  };

  clipboardWs.onerror = () => {
    clipboardWs.close();
  };
}

function renderClipboard(items) {
  clipboardList.innerHTML = "";
  if (items.length === 0) {
    clipboardList.innerHTML = '<div class="message status">Clipboard is empty</div>';
    return;
  }
  items.forEach((item) => prependClipboardItem(item, true));
}

function prependClipboardItem(item, append = false) {
  // Remove empty message if present
  const empty = clipboardList.querySelector(".message.status");
  if (empty) empty.remove();

  const div = document.createElement("div");
  div.className = "clipboard-item";
  div.id = `clip-${item.id}`;

  const preview = item.content.length > 200 ? item.content.slice(0, 200) + "..." : item.content;
  const time = new Date(item.timestamp).toLocaleTimeString();

  div.innerHTML = `
    <div class="clip-content">${escapeHtml(preview)}</div>
    <div class="clip-meta">
      <span class="clip-source">${escapeHtml(item.source)}</span>
      <span class="clip-time">${time}</span>
      <button class="clip-copy" data-content="${escapeAttr(item.content)}">Copy</button>
    </div>
  `;

  div.querySelector(".clip-copy").addEventListener("click", async (e) => {
    const content = e.target.dataset.content;
    try {
      await navigator.clipboard.writeText(content);
      e.target.textContent = "Copied!";
      setTimeout(() => { e.target.textContent = "Copy"; }, 1500);
    } catch {
      // Fallback for non-HTTPS
      const textarea = document.createElement("textarea");
      textarea.value = content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      e.target.textContent = "Copied!";
      setTimeout(() => { e.target.textContent = "Copy"; }, 1500);
    }
  });

  if (append) {
    clipboardList.appendChild(div);
  } else {
    clipboardList.prepend(div);
  }
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function escapeAttr(str) {
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

clipboardShare.addEventListener("click", () => {
  const text = clipboardInput.value.trim();
  if (!text) return;
  fetch("/api/clipboard", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content: text, source: "web" }),
  });
  clipboardInput.value = "";
});

clipboardInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    clipboardShare.click();
  }
});

clipboardClear.addEventListener("click", () => {
  fetch("/api/clipboard", { method: "DELETE" });
});

// --- Init ---
connectClipboardWs();
