// --- Claude Chat ---
const chatMessages = document.getElementById("chat-messages");
const chatInput = document.getElementById("chat-input");
const chatSend = document.getElementById("chat-send");

let ws = null;
let reconnectTimer = null;

function connectWebSocket() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${location.host}/claude`);

  ws.onopen = () => {
    addStatusMessage("Connected to DevBridge");
    clearTimeout(reconnectTimer);
  };

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);

    if (data.type === "assistant") {
      removeThinking();
      addMessage("assistant", data.content);
    } else if (data.type === "status") {
      if (data.content === "thinking") {
        showThinking();
      } else {
        addStatusMessage(data.content);
      }
    } else if (data.type === "error") {
      addStatusMessage(`Error: ${data.content}`);
    }
  };

  ws.onclose = () => {
    addStatusMessage("Disconnected. Reconnecting...");
    reconnectTimer = setTimeout(connectWebSocket, 3000);
  };

  ws.onerror = () => {
    ws.close();
  };
}

function sendMessage() {
  const text = chatInput.value.trim();
  if (!text || !ws || ws.readyState !== WebSocket.OPEN) return;

  addMessage("user", text);
  ws.send(JSON.stringify({ type: "message", content: text }));
  chatInput.value = "";
  chatInput.style.height = "auto";
}

function addMessage(role, content) {
  const div = document.createElement("div");
  div.className = `message ${role}`;

  if (role === "assistant") {
    div.innerHTML = marked.parse(content);
    div.querySelectorAll("pre code").forEach((block) => {
      hljs.highlightElement(block);
    });
  } else {
    div.textContent = content;
  }

  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addStatusMessage(text) {
  const div = document.createElement("div");
  div.className = "message status";
  div.textContent = text;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function showThinking() {
  removeThinking();
  const div = document.createElement("div");
  div.className = "thinking";
  div.id = "thinking-indicator";
  div.innerHTML = "<span></span><span></span><span></span>";
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function removeThinking() {
  const el = document.getElementById("thinking-indicator");
  if (el) el.remove();
}

chatSend.addEventListener("click", sendMessage);
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

chatInput.addEventListener("input", () => {
  chatInput.style.height = "auto";
  chatInput.style.height = Math.min(chatInput.scrollHeight, 120) + "px";
});

// --- Init ---
connectWebSocket();
