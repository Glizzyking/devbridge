import { describe, test, expect } from "bun:test";
import { SharedClipboard } from "../src/clipboard";

describe("SharedClipboard", () => {
  test("push adds item to history", () => {
    const cb = new SharedClipboard();
    const item = cb.push("hello", "phone");
    expect(item.content).toBe("hello");
    expect(item.source).toBe("phone");
    expect(item.id).toBeTruthy();
    expect(item.timestamp).toBeGreaterThan(0);
  });

  test("getHistory returns items newest first", () => {
    const cb = new SharedClipboard();
    cb.push("first");
    cb.push("second");
    const history = cb.getHistory();
    expect(history[0].content).toBe("second");
    expect(history[1].content).toBe("first");
  });

  test("respects maxHistory limit", () => {
    const cb = new SharedClipboard(3);
    cb.push("a");
    cb.push("b");
    cb.push("c");
    cb.push("d");
    expect(cb.getHistory()).toHaveLength(3);
    expect(cb.getHistory()[0].content).toBe("d");
  });

  test("clear empties history", () => {
    const cb = new SharedClipboard();
    cb.push("hello");
    cb.clear();
    expect(cb.getHistory()).toHaveLength(0);
  });

  test("deleteItem removes specific item", () => {
    const cb = new SharedClipboard();
    const item = cb.push("hello");
    cb.push("world");
    cb.deleteItem(item.id);
    expect(cb.getHistory()).toHaveLength(1);
    expect(cb.getHistory()[0].content).toBe("world");
  });

  test("broadcasts to listeners on push", () => {
    const cb = new SharedClipboard();
    const messages: any[] = [];
    cb.addListener((msg) => messages.push(msg));
    cb.push("test");
    expect(messages).toHaveLength(1);
    expect(messages[0].action).toBe("new");
    expect(messages[0].item.content).toBe("test");
  });

  test("broadcasts to listeners on clear", () => {
    const cb = new SharedClipboard();
    const messages: any[] = [];
    cb.addListener((msg) => messages.push(msg));
    cb.clear();
    expect(messages).toHaveLength(1);
    expect(messages[0].action).toBe("clear");
  });

  test("removeListener stops notifications", () => {
    const cb = new SharedClipboard();
    const messages: any[] = [];
    const listener = (msg: any) => messages.push(msg);
    cb.addListener(listener);
    cb.push("a");
    cb.removeListener(listener);
    cb.push("b");
    expect(messages).toHaveLength(1);
  });
});
