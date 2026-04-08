// --- Session History (Sidebar) ---
const sidebarProjects = document.getElementById("sidebar-projects");

async function loadSessionProjects() {
  try {
    const res = await fetch("/api/sessions/projects");
    const projects = await res.json();
    renderProjectList(projects);
  } catch {
    sidebarProjects.innerHTML = '<div style="padding:8px 12px;color:var(--text-muted);font-size:13px;">Failed to load</div>';
  }
}

function renderProjectList(projects) {
  sidebarProjects.innerHTML = "";
  if (projects.length === 0) {
    sidebarProjects.innerHTML = '<div style="padding:8px 12px;color:var(--text-muted);font-size:13px;">No projects found</div>';
    return;
  }

  projects.forEach((encoded) => {
    // Decode: C--Users-gsdan-Desktop-myapp → myapp
    const parts = encoded.split("-").filter(Boolean);
    const name = parts[parts.length - 1] || encoded;

    const item = document.createElement("div");
    item.className = "sidebar-item";
    item.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg> <span>${name}</span>`;
    item.addEventListener("click", () => loadProjectSessions(encoded, name));
    sidebarProjects.appendChild(item);
  });
}

async function loadProjectSessions(encodedProject, projectName) {
  try {
    const res = await fetch(`/api/sessions/history/${encodedProject}`);
    const sessions = await res.json();
    renderSessionList(sessions, encodedProject, projectName);
  } catch {}
}

function renderSessionList(sessions, encodedProject, projectName) {
  sidebarProjects.innerHTML = "";

  // Back button
  const back = document.createElement("div");
  back.className = "sidebar-item";
  back.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 18 9 12 15 6"/></svg> <span>Back to projects</span>';
  back.addEventListener("click", loadSessionProjects);
  sidebarProjects.appendChild(back);

  const title = document.createElement("div");
  title.className = "sidebar-section-title";
  title.textContent = projectName;
  title.style.marginTop = "8px";
  sidebarProjects.appendChild(title);

  if (sessions.length === 0) {
    const empty = document.createElement("div");
    empty.style.cssText = "padding:8px 12px;color:var(--text-muted);font-size:13px;";
    empty.textContent = "No sessions found";
    sidebarProjects.appendChild(empty);
    return;
  }

  sessions.forEach((s) => {
    const item = document.createElement("div");
    item.className = "sidebar-item";
    item.style.flexDirection = "column";
    item.style.alignItems = "flex-start";
    item.style.gap = "2px";

    const preview = s.firstMessage.length > 60 ? s.firstMessage.slice(0, 60) + "..." : s.firstMessage;
    const date = new Date(s.modified).toLocaleDateString();
    item.innerHTML = `
      <span style="font-size:12px;font-weight:500;">${preview}</span>
      <span style="font-size:11px;color:var(--text-muted);">${date} · ${s.messageCount} msgs</span>
    `;
    item.addEventListener("click", () => viewSessionTranscript(encodedProject, s.sessionId));
    sidebarProjects.appendChild(item);
  });
}

async function viewSessionTranscript(encodedProject, sessionId) {
  try {
    const res = await fetch(`/api/sessions/transcript/${encodedProject}/${sessionId}`);
    const messages = await res.json();

    // Switch to Chat view and display transcript
    document.dispatchEvent(new CustomEvent("viewchange", { detail: { view: "claude" } }));

    // Activate chat view manually
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    document.getElementById("view-claude").classList.add("active");
    document.querySelectorAll("[data-view]").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll('[data-view="claude"]').forEach((t) => t.classList.add("active"));

    const chatMessages = document.getElementById("chat-messages");
    chatMessages.innerHTML = '<div class="message status">Viewing past session transcript</div>';

    messages.forEach((msg) => {
      const div = document.createElement("div");
      if (msg.type === "user") {
        div.className = "message user";
        div.textContent = msg.content;
      } else if (msg.type === "assistant") {
        div.className = "message assistant";
        div.innerHTML = typeof marked !== "undefined" ? marked.parse(msg.content) : msg.content;
      } else if (msg.type === "tool_use") {
        div.className = "message tool-block";
        div.innerHTML = `<div class="tool-header"><span class="tool-icon">⚡</span><span class="tool-label">${msg.toolName || "Tool"}</span></div><pre class="tool-input">${msg.content}</pre>`;
      } else {
        return;
      }
      chatMessages.appendChild(div);
    });

    chatMessages.scrollTop = chatMessages.scrollHeight;

    // Close sidebar
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebar-overlay").classList.remove("visible");
  } catch {}
}

// Load on sidebar open
document.getElementById("hamburger-btn").addEventListener("click", () => {
  loadSessionProjects();
});
