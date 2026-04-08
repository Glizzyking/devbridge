// --- Shell Terminal ---
let term = null;
let fitAddon = null;
let shellWs = null;
let shellInitialized = false;

function initShell() {
  if (shellInitialized) return;
  shellInitialized = true;

  const container = document.getElementById("terminal-container");
  if (!container) return;

  term = new Terminal({
    cursorBlink: true,
    fontSize: 13,
    fontFamily: '"Fira Code", "Cascadia Code", "Consolas", monospace',
    theme: getTerminalTheme(),
    allowProposedApi: true,
  });

  fitAddon = new FitAddon.FitAddon();
  term.loadAddon(fitAddon);
  term.open(container);

  // Delay fit to ensure container has dimensions
  setTimeout(() => fitAddon.fit(), 100);

  // Connect WebSocket
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  shellWs = new WebSocket(`${protocol}//${location.host}/ws/shell/default`);

  shellWs.onopen = () => {
    term.writeln("\\x1b[32mConnected to DevBridge Shell\\x1b[0m\r\n");
    // Send initial resize
    setTimeout(() => {
      fitAddon.fit();
      shellWs.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
    }, 200);
  };

  shellWs.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.type === "shell" && msg.action === "output") {
      term.write(msg.data);
    }
  };

  shellWs.onclose = () => {
    term.writeln("\r\n\\x1b[31mDisconnected\\x1b[0m");
  };

  // Send input to PTY
  term.onData((data) => {
    if (shellWs && shellWs.readyState === WebSocket.OPEN) {
      shellWs.send(JSON.stringify({ type: "input", data }));
    }
  });

  // Handle resize
  const resizeObserver = new ResizeObserver(() => {
    if (fitAddon && term) {
      fitAddon.fit();
      if (shellWs && shellWs.readyState === WebSocket.OPEN) {
        shellWs.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
      }
    }
  });
  resizeObserver.observe(container);
}

function getTerminalTheme() {
  const isDark = document.documentElement.getAttribute("data-theme") === "dark";
  return isDark
    ? { background: "#0f0f14", foreground: "#e8e8e8", cursor: "#6366f1", selectionBackground: "#6366f140" }
    : { background: "#1e1e2a", foreground: "#e8e8e8", cursor: "#2563eb", selectionBackground: "#2563eb40" };
}

// Init shell when Dev > Shell sub-tab is clicked
document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-subview='shell']");
  if (btn) {
    setTimeout(initShell, 50);
  }
});

// Update terminal theme when theme toggles
document.getElementById("theme-toggle").addEventListener("click", () => {
  if (term) {
    setTimeout(() => term.options.theme = getTerminalTheme(), 50);
  }
});
