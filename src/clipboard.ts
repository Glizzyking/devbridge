export interface ClipboardItem {
  id: string;
  content: string;
  source: string;
  timestamp: number;
}

export interface ClipboardMessage {
  type: "clipboard";
  action: "new" | "clear" | "delete";
  item?: ClipboardItem;
}

type ClipboardCallback = (msg: ClipboardMessage) => void;

export class SharedClipboard {
  private history: ClipboardItem[] = [];
  private maxHistory: number;
  private listeners: Set<ClipboardCallback> = new Set();

  constructor(maxHistory: number = 50) {
    this.maxHistory = maxHistory;
  }

  push(content: string, source: string = "unknown"): ClipboardItem {
    const item: ClipboardItem = {
      id: crypto.randomUUID(),
      content,
      source,
      timestamp: Date.now(),
    };
    this.history.unshift(item);
    if (this.history.length > this.maxHistory) {
      this.history = this.history.slice(0, this.maxHistory);
    }
    this.broadcast({ type: "clipboard", action: "new", item });
    return item;
  }

  getHistory(): ClipboardItem[] {
    return [...this.history];
  }

  clear(): void {
    this.history = [];
    this.broadcast({ type: "clipboard", action: "clear" });
  }

  deleteItem(id: string): void {
    this.history = this.history.filter((item) => item.id !== id);
    this.broadcast({ type: "clipboard", action: "delete", item: { id } as ClipboardItem });
  }

  addListener(callback: ClipboardCallback): void {
    this.listeners.add(callback);
  }

  removeListener(callback: ClipboardCallback): void {
    this.listeners.delete(callback);
  }

  broadcast(msg: ClipboardMessage): void {
    for (const listener of this.listeners) {
      listener(msg);
    }
  }
}
