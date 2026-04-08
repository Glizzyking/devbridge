import { describe, test, expect, beforeEach, afterEach } from "bun:test";
import { FileBrowser } from "../src/file-browser";
import { mkdtemp, rm, writeFile, mkdir } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";

describe("FileBrowser", () => {
  let tempDir: string;
  let browser: FileBrowser;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), "devbridge-files-"));
    browser = new FileBrowser([tempDir], [".git", "node_modules", ".env*"], 100);

    // Create test files
    await writeFile(join(tempDir, "hello.txt"), "Hello world");
    await writeFile(join(tempDir, "data.json"), '{"key": "value"}');
    await mkdir(join(tempDir, "subdir"));
    await writeFile(join(tempDir, "subdir", "nested.txt"), "nested content");
    await mkdir(join(tempDir, ".git"));
    await writeFile(join(tempDir, ".git", "config"), "git config");
    await writeFile(join(tempDir, ".env.local"), "SECRET=123");
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true });
  });

  test("lists directory contents", async () => {
    const entries = await browser.listDirectory(tempDir);
    const names = entries.map((e) => e.name);
    expect(names).toContain("hello.txt");
    expect(names).toContain("data.json");
    expect(names).toContain("subdir");
  });

  test("directories sort before files", async () => {
    const entries = await browser.listDirectory(tempDir);
    const firstDir = entries.findIndex((e) => e.isDirectory);
    const lastDir = entries.filter((e) => e.isDirectory).length - 1;
    const firstFile = entries.findIndex((e) => !e.isDirectory);
    expect(firstFile).toBeGreaterThan(lastDir);
  });

  test("hides files matching hidden patterns", async () => {
    const entries = await browser.listDirectory(tempDir);
    const names = entries.map((e) => e.name);
    expect(names).not.toContain(".git");
    expect(names).not.toContain(".env.local");
  });

  test("reads a file", async () => {
    const result = await browser.readFile(join(tempDir, "hello.txt"));
    expect(result.content).toBe("Hello world");
    expect(result.size).toBe(11);
  });

  test("denies access outside roots", async () => {
    expect(browser.listDirectory("/tmp")).rejects.toThrow("Access denied");
  });

  test("lists nested directories", async () => {
    const entries = await browser.listDirectory(join(tempDir, "subdir"));
    expect(entries).toHaveLength(1);
    expect(entries[0].name).toBe("nested.txt");
  });

  test("getParentPath returns parent within root", () => {
    const parent = browser.getParentPath(join(tempDir, "subdir"));
    expect(parent).toBe(tempDir);
  });

  test("getParentPath returns null outside root", () => {
    const parent = browser.getParentPath(tempDir);
    // parent of root is outside root
    expect(parent).toBeNull();
  });
});
