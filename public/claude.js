// --- Claude Chat (Live Terminal) ---
const chatMessages = document.getElementById("chat-messages");
const chatInput = document.getElementById("chat-input");
const chatSend = document.getElementById("chat-send");

let ws = null;
let reconnectTimer = null;
let currentAssistantBlock = null;
let currentThinkingBlock = null;
let currentToolBlock = null;

function connectWebSocket() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${location.host}/claude`);

  ws.onopen = () => {
    addStatusMessage("Connected to DevBridge");
    clearTimeout(reconnectTimer);
  };

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);

    switch (data.type) {
      case "assistant":
        removeThinking();
        closeThinkingBlock();
        closeToolBlock();
        appendToAssistantBlock(data.content);
        break;

      case "thinking":
        removeThinking();
        closeAssistantBlock();
        closeToolBlock();
        appendToThinkingBlock(data.content);
        break;

      case "tool_use":
        removeThinking();
        closeAssistantBlock();
        closeThinkingBlock();
        closeToolBlock();
        openToolBlock(data.toolName, data.content || data.toolInput);
        break;

      case "tool_result":
        appendToolResult(data.content);
        break;

      case "status":
        closeAssistantBlock();
        closeThinkingBlock();
        closeToolBlock();
        if (data.content === "thinking") {
          showThinking();
        } else if (data.content === "done") {
          closeAllBlocks();
          addStatusMessage("Done");
        } else {
          addStatusMessage(data.content);
        }
        break;

      case "error":
        addStatusMessage("Error: " + data.content);
        break;

      case "raw":
        // Partial JSON from streaming, append to tool block if open
        if (currentToolBlock) {
          const inputEl = currentToolBlock.querySelector(".tool-input");
          if (inputEl) inputEl.textContent += data.content;
          chatMessages.scrollTop = chatMessages.scrollHeight;
        }
        break;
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

  closeAllBlocks();
  addUserMessage(text);
  ws.send(JSON.stringify({ type: "message", content: text }));
  chatInput.value = "";
  chatInput.style.height = "auto";
}

// --- User message ---
function addUserMessage(content) {
  const div = document.createElement("div");
  div.className = "message user";
  div.textContent = content;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// --- Assistant streaming block ---
function appendToAssistantBlock(content) {
  if (!currentAssistantBlock) {
    currentAssistantBlock = document.createElement("div");
    currentAssistantBlock.className = "message assistant";
    currentAssistantBlock._rawContent = "";
    chatMessages.appendChild(currentAssistantBlock);
  }
  currentAssistantBlock._rawContent += content;
  currentAssistantBlock.innerHTML = marked.parse(currentAssistantBlock._rawContent);
  currentAssistantBlock.querySelectorAll("pre code").forEach((block) => {
    if (!block.dataset.highlighted) {
      hljs.highlightElement(block);
      block.dataset.highlighted = "true";
    }
  });
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function closeAssistantBlock() {
  currentAssistantBlock = null;
}

// --- Thinking block ---
function appendToThinkingBlock(content) {
  if (!content) return;
  if (!currentThinkingBlock) {
    currentThinkingBlock = document.createElement("div");
    currentThinkingBlock.className = "message thinking-block";
    const label = document.createElement("div");
    label.className = "block-label";
    label.textContent = "Thinking...";
    currentThinkingBlock.appendChild(label);
    const pre = document.createElement("pre");
    pre.className = "thinking-content";
    currentThinkingBlock.appendChild(pre);
    chatMessages.appendChild(currentThinkingBlock);
  }
  const pre = currentThinkingBlock.querySelector(".thinking-content");
  pre.textContent += content;
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function closeThinkingBlock() {
  if (currentThinkingBlock) {
    const label = currentThinkingBlock.querySelector(".block-label");
    if (label) label.textContent = "Thought";
  }
  currentThinkingBlock = null;
}

// --- Tool use block ---
function openToolBlock(toolName, input) {
  currentToolBlock = document.createElement("div");
  currentToolBlock.className = "message tool-block";

  const header = document.createElement("div");
  header.className = "tool-header";
  header.innerHTML = `<span class="tool-icon">⚡</span> <span class="tool-label">${toolName || "Tool"}</span>`;
  currentToolBlock.appendChild(header);

  if (input) {
    const inputPre = document.createElement("pre");
    inputPre.className = "tool-input";
    inputPre.textContent = input;
    currentToolBlock.appendChild(inputPre);
  } else {
    const inputPre = document.createElement("pre");
    inputPre.className = "tool-input";
    inputPre.textContent = "";
    currentToolBlock.appendChild(inputPre);
  }

  chatMessages.appendChild(currentToolBlock);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function appendToolResult(content) {
  if (currentToolBlock) {
    const resultDiv = document.createElement("div");
    resultDiv.className = "tool-result";
    const label = document.createElement("div");
    label.className = "block-label";
    label.textContent = "Result";
    resultDiv.appendChild(label);
    const pre = document.createElement("pre");
    pre.className = "tool-result-content";
    pre.textContent = content;
    resultDiv.appendChild(pre);
    currentToolBlock.appendChild(resultDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  } else {
    // Orphan tool result, just show it
    const div = document.createElement("div");
    div.className = "message tool-block";
    div.innerHTML = `<div class="block-label">Tool Result</div><pre class="tool-result-content">${escapeHtml(content)}</pre>`;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
}

function closeToolBlock() {
  currentToolBlock = null;
}

function closeAllBlocks() {
  closeAssistantBlock();
  closeThinkingBlock();
  closeToolBlock();
}

// --- Status / thinking indicator ---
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

function escapeHtml(text) {
  const d = document.createElement("div");
  d.textContent = text;
  return d.innerHTML;
}

// --- Input handlers ---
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
