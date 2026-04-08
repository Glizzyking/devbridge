// --- Tool Launcher ---
const toolList = document.getElementById("tool-list");
const addToolBtn = document.getElementById("add-tool-btn");
const toolNameInput = document.getElementById("tool-name");
const toolCmdInput = document.getElementById("tool-command");
const toolCwdInput = document.getElementById("tool-cwd");
const toolDescInput = document.getElementById("tool-description");
const toolLogPanel = document.getElementById("tool-log-panel");
const toolLogTitle = document.getElementById("tool-log-title");
const toolLogOutput = document.getElementById("tool-log-output");
const toolLogClose = document.getElementById("tool-log-close");

let toolWs = null;
let activeToolId = null;

async function loadTools() {
  try {
    const res = await fetch("/api/tools");
    const tools = await res.json();
    renderTools(tools);
  } catch {
    toolList.innerHTML = '<div class="message status">Failed to load tools</div>';
  }
}

function renderTools(tools) {
  toolList.innerHTML = "";
  if (tools.length === 0) {
    toolList.innerHTML = '<div class="message status">No tools configured</div>';
    return;
  }
  tools.forEach((t) => {
    const item = document.createElement("div");
    item.className = "tool-item";
    item.innerHTML = `
      <div class="tool-info">
        <div class="port-status ${t.running ? "" : "inactive"}"></div>
        <div>
          <div class="tool-name">${t.name}</div>
          <div class="tool-desc">${t.description || t.command}</div>
        </div>
      </div>
      <div class="tool-actions">
        <button class="tool-logs-btn" data-id="${t.id}">Logs</button>
        ${t.running
          ? `<button class="tool-stop-btn" data-id="${t.id}">Stop</button>`
          : `<button class="tool-start-btn" data-id="${t.id}">Start</button>`}
        <button class="tool-remove-btn" data-id="${t.id}">Remove</button>
      </div>
    `;
    toolList.appendChild(item);
  });

  toolList.querySelectorAll(".tool-start-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await fetch(`/api/tools/${btn.dataset.id}/start`, { method: "POST" });
      loadTools();
    });
  });
  toolList.querySelectorAll(".tool-stop-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await fetch(`/api/tools/${btn.dataset.id}/stop`, { method: "POST" });
      loadTools();
    });
  });
  toolList.querySelectorAll(".tool-remove-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await fetch(`/api/tools/${btn.dataset.id}`, { method: "DELETE" });
      loadTools();
    });
  });
  toolList.querySelectorAll(".tool-logs-btn").forEach((btn) => {
    btn.addEventListener("click", () => openToolLogs(btn.dataset.id));
  });
}

async function openToolLogs(toolId) {
  activeToolId = toolId;
  toolLogOutput.textContent = "";
  toolLogPanel.classList.add("active");

  // Load existing logs
  try {
    const res = await fetch(`/api/tools/${toolId}/logs?lines=200`);
    const lines = await res.json();
    toolLogOutput.textContent = lines.join("\n");
  } catch {}

  toolLogTitle.textContent = toolId;

  // Connect WS for live streaming
  if (toolWs) toolWs.close();
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  toolWs = new WebSocket(`${protocol}//${location.host}/ws/tools/${toolId}`);
  toolWs.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.action === "stdout" || msg.action === "stderr") {
      toolLogOutput.textContent += msg.content + "\n";
      toolLogOutput.scrollTop = toolLogOutput.scrollHeight;
    }
  };
}

toolLogClose.addEventListener("click", () => {
  toolLogPanel.classList.remove("active");
  if (toolWs) { toolWs.close(); toolWs = null; }
  activeToolId = null;
});

addToolBtn.addEventListener("click", async () => {
  const name = toolNameInput.value.trim();
  const command = toolCmdInput.value.trim();
  if (!name || !command) return;

  await fetch("/api/tools", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      command,
      cwd: toolCwdInput.value.trim() || ".",
      description: toolDescInput.value.trim() || "",
      autoStart: false,
    }),
  });

  toolNameInput.value = "";
  toolCmdInput.value = "";
  toolCwdInput.value = "";
  toolDescInput.value = "";
  loadTools();
});

// Auto-refresh tool statuses
setInterval(loadTools, 5000);
