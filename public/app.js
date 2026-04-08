// === Theme Management ===
const savedTheme = localStorage.getItem("devbridge-theme") || "light";
document.documentElement.setAttribute("data-theme", savedTheme);
updateThemeIcon(savedTheme);

document.getElementById("theme-toggle").addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme");
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  localStorage.setItem("devbridge-theme", next);
  updateThemeIcon(next);
  updateHljsTheme(next);
});

function updateThemeIcon(theme) {
  const sun = document.getElementById("theme-icon-sun");
  const moon = document.getElementById("theme-icon-moon");
  if (theme === "dark") {
    sun.style.display = "none";
    moon.style.display = "block";
  } else {
    sun.style.display = "block";
    moon.style.display = "none";
  }
}

function updateHljsTheme(theme) {
  document.getElementById("hljs-light").disabled = theme === "dark";
  document.getElementById("hljs-dark").disabled = theme !== "dark";
}

// Init hljs theme
updateHljsTheme(savedTheme);

// === Unified Navigation ===
const allTopTabs = document.querySelectorAll(".top-tab");
const allBottomTabs = document.querySelectorAll(".bottom-tab");
const allViews = document.querySelectorAll(".view");

function switchView(viewName) {
  allViews.forEach((v) => v.classList.remove("active"));
  allTopTabs.forEach((t) => t.classList.remove("active"));
  allBottomTabs.forEach((t) => t.classList.remove("active"));

  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add("active");

  document.querySelectorAll(`[data-view="${viewName}"]`).forEach((t) => t.classList.add("active"));

  document.dispatchEvent(new CustomEvent("viewchange", { detail: { view: viewName } }));
}

allTopTabs.forEach((tab) => {
  tab.addEventListener("click", () => switchView(tab.dataset.view));
});

allBottomTabs.forEach((tab) => {
  tab.addEventListener("click", () => switchView(tab.dataset.view));
});

// === Sub-tab Navigation ===
document.querySelectorAll(".sub-tabs").forEach((container) => {
  const subTabs = container.querySelectorAll(".sub-tab");
  const parent = container.parentElement;

  subTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      subTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");

      parent.querySelectorAll(".subview").forEach((sv) => sv.classList.remove("active"));
      const target = parent.querySelector(`#subview-${tab.dataset.subview}`);
      if (target) target.classList.add("active");
    });
  });
});

// === Sidebar ===
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebar-overlay");

document.getElementById("hamburger-btn").addEventListener("click", () => {
  sidebar.classList.add("open");
  sidebarOverlay.classList.add("visible");
});

function closeSidebar() {
  sidebar.classList.remove("open");
  sidebarOverlay.classList.remove("visible");
}

document.getElementById("sidebar-close").addEventListener("click", closeSidebar);
sidebarOverlay.addEventListener("click", closeSidebar);

// === LIVE Sessions Bar ===
const liveCount = document.getElementById("live-count");
const liveSessions = document.getElementById("live-sessions");
const sidebarSessions = document.getElementById("sidebar-sessions");

async function fetchLiveSessions() {
  try {
    const res = await fetch("/api/sessions/live");
    const sessions = await res.json();
    renderLiveBar(sessions);
    renderSidebarSessions(sessions);
  } catch {
    liveSessions.innerHTML = '<span class="no-sessions">Offline</span>';
  }
}

function renderLiveBar(sessions) {
  liveCount.textContent = sessions.length;
  liveSessions.innerHTML = "";

  if (sessions.length === 0) {
    liveSessions.innerHTML = '<span class="no-sessions">No active sessions</span>';
    return;
  }

  sessions.forEach((s) => {
    const pill = document.createElement("button");
    pill.className = "session-pill";
    pill.innerHTML = `<span class="live-dot-sm"></span> ${escapeHtml(s.projectName)}`;
    pill.title = s.cwd;
    liveSessions.appendChild(pill);
  });
}

function renderSidebarSessions(sessions) {
  sidebarSessions.innerHTML = "";

  if (sessions.length === 0) {
    sidebarSessions.innerHTML = '<div style="padding:8px 12px;color:var(--text-muted);font-size:13px;">No active sessions</div>';
    return;
  }

  sessions.forEach((s) => {
    const item = document.createElement("div");
    item.className = "sidebar-item";
    item.innerHTML = `<span class="live-dot-sm"></span> <span>${escapeHtml(s.projectName)}</span>`;
    item.title = s.cwd;
    sidebarSessions.appendChild(item);
  });
}

function escapeHtml(text) {
  const d = document.createElement("div");
  d.textContent = text;
  return d.innerHTML;
}

fetchLiveSessions();
setInterval(fetchLiveSessions, 5000);
