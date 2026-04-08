import { readdir, stat, mkdir } from "fs/promises";
import { join, basename, dirname, resolve, relative } from "path";

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modified: string;
}

export class FileBrowser {
  private roots: string[];
  private hiddenPatterns: string[];
  private maxUploadSizeMB: number;

  constructor(roots: string[], hiddenPatterns: string[], maxUploadSizeMB: number) {
    this.roots = roots;
    this.hiddenPatterns = hiddenPatterns;
    this.maxUploadSizeMB = maxUploadSizeMB;
  }

  getRoots(): string[] {
    return this.roots;
  }

  private isPathAllowed(requestedPath: string): boolean {
    const resolved = resolve(requestedPath);
    return this.roots.some((root) => resolved.startsWith(resolve(root)));
  }

  private isHidden(name: string): boolean {
    return this.hiddenPatterns.some((pattern) => {
      if (pattern.startsWith("*")) {
        return name.endsWith(pattern.slice(1));
      }
      if (pattern.endsWith("*")) {
        return name.startsWith(pattern.slice(0, -1));
      }
      return name === pattern;
    });
  }

  async listDirectory(dirPath: string): Promise<FileEntry[]> {
    const resolved = resolve(dirPath);
    if (!this.isPathAllowed(resolved)) {
      throw new Error("Access denied: path is outside allowed roots");
    }

    const entries = await readdir(resolved);
    const results: FileEntry[] = [];

    for (const name of entries) {
      if (this.isHidden(name)) continue;
      const fullPath = join(resolved, name);
      try {
        const s = await stat(fullPath);
        results.push({
          name,
          path: fullPath,
          isDirectory: s.isDirectory(),
          size: s.size,
          modified: s.mtime.toISOString(),
        });
      } catch {
        // skip entries we can't stat
      }
    }

    // Directories first, then alphabetical
    results.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    return results;
  }

  async readFile(filePath: string): Promise<{ content: string; size: number }> {
    const resolved = resolve(filePath);
    if (!this.isPathAllowed(resolved)) {
      throw new Error("Access denied: path is outside allowed roots");
    }

    const file = Bun.file(resolved);
    const s = await stat(resolved);

    if (s.size > 5 * 1024 * 1024) {
      throw new Error("File too large to preview (max 5MB)");
    }

    const content = await file.text();
    return { content, size: s.size };
  }

  async writeFile(filePath: string, content: Uint8Array): Promise<void> {
    const resolved = resolve(filePath);
    if (!this.isPathAllowed(resolved)) {
      throw new Error("Access denied: path is outside allowed roots");
    }

    const sizeMB = content.length / (1024 * 1024);
    if (sizeMB > this.maxUploadSizeMB) {
      throw new Error(`File too large (max ${this.maxUploadSizeMB}MB)`);
    }

    await mkdir(dirname(resolved), { recursive: true });
    await Bun.write(resolved, content);
  }

  getParentPath(filePath: string): string | null {
    const resolved = resolve(filePath);
    const parent = dirname(resolved);
    if (this.isPathAllowed(parent)) return parent;
    return null;
  }
}
