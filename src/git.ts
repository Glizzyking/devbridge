export interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: GitFile[];
  unstaged: GitFile[];
  untracked: string[];
}

export interface GitFile {
  path: string;
  status: string; // M, A, D, R, etc.
}

export interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
  relativeDate: string;
}

export interface GitBranch {
  name: string;
  current: boolean;
}

async function runGit(args: string[], cwd: string): Promise<string> {
  const proc = Bun.spawn(["git", ...args], {
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  const output = await new Response(proc.stdout).text();
  await proc.exited;
  return output.trim();
}

export async function getGitStatus(cwd: string): Promise<GitStatus | null> {
  try {
    // Check if it's a git repo
    await runGit(["rev-parse", "--git-dir"], cwd);
  } catch {
    return null;
  }

  try {
    const branchRaw = await runGit(["branch", "--show-current"], cwd);
    const branch = branchRaw || "HEAD (detached)";

    // Ahead/behind
    let ahead = 0, behind = 0;
    try {
      const ab = await runGit(["rev-list", "--left-right", "--count", `HEAD...@{upstream}`], cwd);
      const parts = ab.split(/\s+/);
      if (parts.length === 2) {
        ahead = parseInt(parts[0]) || 0;
        behind = parseInt(parts[1]) || 0;
      }
    } catch {}

    // Porcelain status
    const statusRaw = await runGit(["status", "--porcelain=v1"], cwd);
    const staged: GitFile[] = [];
    const unstaged: GitFile[] = [];
    const untracked: string[] = [];

    for (const line of statusRaw.split("\n")) {
      if (!line) continue;
      const x = line[0]; // index status
      const y = line[1]; // worktree status
      const path = line.slice(3);

      if (x === "?" && y === "?") {
        untracked.push(path);
      } else {
        if (x !== " " && x !== "?") {
          staged.push({ path, status: x });
        }
        if (y !== " " && y !== "?") {
          unstaged.push({ path, status: y });
        }
      }
    }

    return { branch, ahead, behind, staged, unstaged, untracked };
  } catch {
    return null;
  }
}

export async function getGitLog(cwd: string, count: number = 20): Promise<GitCommit[]> {
  try {
    const sep = "|||";
    const format = `%H${sep}%h${sep}%s${sep}%an${sep}%ci${sep}%cr`;
    const raw = await runGit(["log", `--pretty=format:${format}`, `-${count}`], cwd);
    if (!raw) return [];

    return raw.split("\n").map((line) => {
      const [hash, shortHash, message, author, date, relativeDate] = line.split(sep);
      return { hash, shortHash, message, author, date, relativeDate };
    });
  } catch {
    return [];
  }
}

export async function getGitBranches(cwd: string): Promise<GitBranch[]> {
  try {
    const raw = await runGit(["branch", "--list"], cwd);
    if (!raw) return [];

    return raw.split("\n").map((line) => ({
      name: line.replace(/^\*?\s+/, "").trim(),
      current: line.startsWith("*"),
    }));
  } catch {
    return [];
  }
}

export async function getGitDiff(cwd: string, staged: boolean = false): Promise<string> {
  try {
    const args = staged ? ["diff", "--cached"] : ["diff"];
    return await runGit(args, cwd);
  } catch {
    return "";
  }
}
