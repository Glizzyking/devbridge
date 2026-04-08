// --- Git Panel ---
const gitCwdInput = document.getElementById("git-cwd");
const gitBranchName = document.getElementById("git-branch-name");
const gitAheadBehind = document.getElementById("git-ahead-behind");
const gitRefreshBtn = document.getElementById("git-refresh");

// Default cwd
gitCwdInput.value = "";

// Git sub-tab navigation
document.querySelectorAll(".git-sub").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".git-sub").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".git-view").forEach((v) => v.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`git-${btn.dataset.gitview}-view`).classList.add("active");
  });
});

async function gitFetch(endpoint) {
  const cwd = gitCwdInput.value.trim();
  const params = cwd ? `?cwd=${encodeURIComponent(cwd)}` : "";
  const res = await fetch(`/api/git/${endpoint}${params}`);
  return res.json();
}

async function loadGitStatus() {
  const status = await gitFetch("status");
  if (!status) {
    gitBranchName.textContent = "Not a git repo";
    gitAheadBehind.textContent = "";
    document.getElementById("git-staged").innerHTML = '<div class="git-empty">No git repository found</div>';
    document.getElementById("git-unstaged").innerHTML = "";
    document.getElementById("git-untracked").innerHTML = "";
    return;
  }

  gitBranchName.textContent = `Branch: ${status.branch}`;
  const parts = [];
  if (status.ahead > 0) parts.push(`+${status.ahead}`);
  if (status.behind > 0) parts.push(`-${status.behind}`);
  gitAheadBehind.textContent = parts.join(" ");

  renderFileSection("git-staged", "Staged", status.staged, "staged");
  renderFileSection("git-unstaged", "Modified", status.unstaged, "unstaged");
  renderUntrackedSection("git-untracked", status.untracked);
}

function renderFileSection(containerId, title, files, type) {
  const el = document.getElementById(containerId);
  if (!files || files.length === 0) {
    el.innerHTML = "";
    return;
  }
  let html = `<div class="git-section-title">${title} (${files.length})</div>`;
  files.forEach((f) => {
    const statusClass = f.status === "M" ? "modified" : f.status === "A" ? "added" : f.status === "D" ? "deleted" : "other";
    html += `<div class="git-file-item ${statusClass}"><span class="git-file-status">${f.status}</span><span class="git-file-path">${f.path}</span></div>`;
  });
  el.innerHTML = html;
}

function renderUntrackedSection(containerId, files) {
  const el = document.getElementById(containerId);
  if (!files || files.length === 0) {
    el.innerHTML = "";
    return;
  }
  let html = `<div class="git-section-title">Untracked (${files.length})</div>`;
  files.forEach((f) => {
    html += `<div class="git-file-item untracked"><span class="git-file-status">?</span><span class="git-file-path">${f}</span></div>`;
  });
  el.innerHTML = html;
}

async function loadGitLog() {
  const commits = await gitFetch("log");
  const list = document.getElementById("git-log-list");
  if (!commits || commits.length === 0) {
    list.innerHTML = '<div class="git-empty">No commits</div>';
    return;
  }
  list.innerHTML = commits.map((c) => `
    <div class="git-commit">
      <div class="git-commit-header">
        <span class="git-commit-hash">${c.shortHash}</span>
        <span class="git-commit-date">${c.relativeDate}</span>
      </div>
      <div class="git-commit-message">${c.message}</div>
      <div class="git-commit-author">${c.author}</div>
    </div>
  `).join("");
}

async function loadGitBranches() {
  const branches = await gitFetch("branches");
  const list = document.getElementById("git-branch-list");
  if (!branches || branches.length === 0) {
    list.innerHTML = '<div class="git-empty">No branches</div>';
    return;
  }
  list.innerHTML = branches.map((b) => `
    <div class="git-branch-item ${b.current ? "current" : ""}">
      ${b.current ? '<span class="live-dot-sm"></span>' : ""}
      <span>${b.name}</span>
    </div>
  `).join("");
}

async function loadGitDiff(staged = false) {
  const cwd = gitCwdInput.value.trim();
  const params = new URLSearchParams();
  if (cwd) params.set("cwd", cwd);
  if (staged) params.set("staged", "true");
  const res = await fetch(`/api/git/diff?${params}`);
  const data = await res.json();
  const el = document.getElementById("git-diff-content");
  el.textContent = data.diff || "(no changes)";
}

// Diff toggle
document.getElementById("git-diff-unstaged").addEventListener("click", function () {
  this.classList.add("active");
  document.getElementById("git-diff-staged").classList.remove("active");
  loadGitDiff(false);
});
document.getElementById("git-diff-staged").addEventListener("click", function () {
  this.classList.add("active");
  document.getElementById("git-diff-unstaged").classList.remove("active");
  loadGitDiff(true);
});

gitRefreshBtn.addEventListener("click", () => {
  loadGitStatus();
  loadGitLog();
  loadGitBranches();
  loadGitDiff(false);
});

// Load on tab switch
document.addEventListener("viewchange", (e) => {
  if (e.detail.view === "git") {
    loadGitStatus();
    loadGitLog();
    loadGitBranches();
    loadGitDiff(false);
  }
});
