// --- File Browser ---
const fileList = document.getElementById("file-list");
const fileBreadcrumb = document.getElementById("file-breadcrumb");
const filePreview = document.getElementById("file-preview");
const filePreviewHeader = document.getElementById("file-preview-name");
const filePreviewContent = document.getElementById("file-preview-content");
const filePreviewClose = document.getElementById("file-preview-close");
const fileUploadBtn = document.getElementById("file-upload-btn");
const fileUploadInput = document.getElementById("file-upload-input");

let currentDir = null;
let fileRoots = [];

async function loadRoots() {
  try {
    const res = await fetch("/api/files/roots");
    fileRoots = await res.json();
    if (fileRoots.length === 0) {
      fileList.innerHTML = '<div class="message status">No file roots configured. Add roots in ~/.devbridge/config.json under fileBrowser.roots</div>';
      return;
    }
    if (fileRoots.length === 1) {
      navigateTo(fileRoots[0]);
    } else {
      showRootSelect();
    }
  } catch {
    fileList.innerHTML = '<div class="message status">Failed to load file roots</div>';
  }
}

function showRootSelect() {
  currentDir = null;
  fileBreadcrumb.innerHTML = "";
  filePreview.style.display = "none";
  fileList.innerHTML = "";
  fileRoots.forEach((root) => {
    const item = document.createElement("div");
    item.className = "root-item";
    item.innerHTML = `<span class="file-icon">📁</span><span class="file-name">${root}</span>`;
    item.addEventListener("click", () => navigateTo(root));
    fileList.appendChild(item);
  });
}

async function navigateTo(dirPath) {
  currentDir = dirPath;
  try {
    const res = await fetch(`/api/files/list?path=${encodeURIComponent(dirPath)}`);
    const data = await res.json();
    if (data.error) {
      fileList.innerHTML = `<div class="message status">${data.error}</div>`;
      return;
    }
    renderBreadcrumb(dirPath, data.parent);
    renderFileList(data.entries);
    filePreview.style.display = "none";
  } catch {
    fileList.innerHTML = '<div class="message status">Failed to load directory</div>';
  }
}

function renderBreadcrumb(dirPath, parentPath) {
  fileBreadcrumb.innerHTML = "";

  if (fileRoots.length > 1) {
    const rootBtn = document.createElement("button");
    rootBtn.textContent = "Roots";
    rootBtn.addEventListener("click", showRootSelect);
    fileBreadcrumb.appendChild(rootBtn);
    fileBreadcrumb.appendChild(Object.assign(document.createElement("span"), { textContent: " / " }));
  }

  // Build path segments from root to current
  const matchingRoot = fileRoots.find((r) => dirPath.startsWith(r));
  if (matchingRoot) {
    const relPath = dirPath.slice(matchingRoot.length).replace(/^[/\\]/, "");
    const segments = relPath ? relPath.split(/[/\\]/) : [];

    const rootBtn = document.createElement("button");
    rootBtn.textContent = matchingRoot.split(/[/\\]/).pop() || matchingRoot;
    rootBtn.addEventListener("click", () => navigateTo(matchingRoot));
    fileBreadcrumb.appendChild(rootBtn);

    let accumulated = matchingRoot;
    segments.forEach((seg) => {
      accumulated += "/" + seg;
      const sep = Object.assign(document.createElement("span"), { textContent: " / " });
      fileBreadcrumb.appendChild(sep);
      const btn = document.createElement("button");
      btn.textContent = seg;
      const targetPath = accumulated;
      btn.addEventListener("click", () => navigateTo(targetPath));
      fileBreadcrumb.appendChild(btn);
    });
  }
}

function renderFileList(entries) {
  fileList.innerHTML = "";
  if (entries.length === 0) {
    fileList.innerHTML = '<div class="message status">Empty directory</div>';
    return;
  }
  entries.forEach((entry) => {
    const item = document.createElement("div");
    item.className = "file-item";
    const icon = entry.isDirectory ? "📁" : getFileIcon(entry.name);
    const size = entry.isDirectory ? "" : formatSize(entry.size);
    item.innerHTML = `
      <span class="file-icon">${icon}</span>
      <span class="file-name">${entry.name}</span>
      <span class="file-size">${size}</span>
    `;
    item.addEventListener("click", () => {
      if (entry.isDirectory) {
        navigateTo(entry.path);
      } else {
        previewFile(entry);
      }
    });
    fileList.appendChild(item);
  });
}

function getFileIcon(name) {
  const ext = name.split(".").pop()?.toLowerCase();
  const icons = {
    js: "📜", ts: "📜", jsx: "📜", tsx: "📜",
    json: "📋", md: "📝", txt: "📝",
    html: "🌐", css: "🎨",
    png: "🖼️", jpg: "🖼️", jpeg: "🖼️", gif: "🖼️", svg: "🖼️",
    zip: "📦", tar: "📦", gz: "📦",
  };
  return icons[ext] || "📄";
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

async function previewFile(entry) {
  exitEditMode();
  currentEditPath = entry.path;
  try {
    const res = await fetch(`/api/files/read?path=${encodeURIComponent(entry.path)}`);
    const data = await res.json();
    if (data.error) {
      filePreviewContent.textContent = data.error;
    } else {
      filePreviewContent.textContent = data.content;
    }
    filePreviewHeader.textContent = entry.name;
    filePreview.style.display = "flex";
  } catch {
    filePreviewContent.textContent = "Failed to load file";
    filePreview.style.display = "flex";
  }
}

let currentEditPath = null;

filePreviewClose.addEventListener("click", () => {
  filePreview.style.display = "none";
  exitEditMode();
});

const fileEditBtn = document.getElementById("file-edit-btn");
const fileSaveBtn = document.getElementById("file-save-btn");
const fileEditContent = document.getElementById("file-edit-content");

fileEditBtn.addEventListener("click", () => {
  const content = filePreviewContent.textContent;
  fileEditContent.value = content;
  filePreviewContent.style.display = "none";
  fileEditContent.style.display = "block";
  fileEditBtn.style.display = "none";
  fileSaveBtn.style.display = "inline-block";
});

fileSaveBtn.addEventListener("click", async () => {
  if (!currentEditPath) return;
  try {
    await fetch("/api/files/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: currentEditPath, content: fileEditContent.value }),
    });
    exitEditMode();
    filePreviewContent.textContent = fileEditContent.value;
    filePreviewContent.style.display = "block";
  } catch {}
});

function exitEditMode() {
  fileEditContent.style.display = "none";
  filePreviewContent.style.display = "block";
  fileEditBtn.style.display = "inline-block";
  fileSaveBtn.style.display = "none";
  currentEditPath = null;
}

fileUploadBtn.addEventListener("click", () => {
  if (!currentDir) return;
  fileUploadInput.click();
});

fileUploadInput.addEventListener("change", async () => {
  const file = fileUploadInput.files[0];
  if (!file || !currentDir) return;
  const uploadPath = currentDir + "/" + file.name;
  const data = await file.arrayBuffer();
  await fetch(`/api/files/upload?path=${encodeURIComponent(uploadPath)}`, {
    method: "POST",
    body: data,
  });
  fileUploadInput.value = "";
  navigateTo(currentDir);
});

// Init on tab switch
document.addEventListener("viewchange", (e) => {
  if (e.detail.view === "files" && !currentDir && fileRoots.length === 0) loadRoots();
});
loadRoots();
