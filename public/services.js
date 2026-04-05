// --- Services Dashboard ---
const portList = document.getElementById("port-list");
const refreshBtn = document.getElementById("refresh-ports");
const addPortInput = document.getElementById("add-port-input");
const addPortBtn = document.getElementById("add-port-btn");

async function loadPorts() {
  try {
    const res = await fetch("/api/ports");
    const ports = await res.json();
    renderPorts(ports);
  } catch {
    portList.innerHTML = '<div class="message status">Failed to load ports</div>';
  }
}

function renderPorts(ports) {
  portList.innerHTML = "";

  if (ports.length === 0) {
    portList.innerHTML = '<div class="message status">No services detected</div>';
    return;
  }

  ports.forEach((p) => {
    const item = document.createElement("div");
    item.className = "port-item";
    item.innerHTML = `
      <div class="port-info">
        <div class="port-status ${p.active ? "" : "inactive"}"></div>
        <span class="port-number">:${p.port}</span>
        <span class="port-name">${p.name || (p.active ? "Active" : "Inactive")}</span>
      </div>
      ${p.active ? `<a href="/proxy/${p.port}/" target="_blank">Open</a>` : ""}
    `;
    portList.appendChild(item);
  });
}

refreshBtn.addEventListener("click", async () => {
  refreshBtn.textContent = "Scanning...";
  try {
    const res = await fetch("/api/ports/scan", { method: "POST" });
    const ports = await res.json();
    renderPorts(ports);
  } finally {
    refreshBtn.textContent = "Refresh";
  }
});

addPortBtn.addEventListener("click", () => {
  const port = parseInt(addPortInput.value, 10);
  if (port > 0 && port <= 65535) {
    window.open(`/proxy/${port}/`, "_blank");
    addPortInput.value = "";
  }
});

// --- Init ---
loadPorts();
setInterval(loadPorts, 10000);
