/**
 * Dedicated 100-step Undo/Redo History Manager with 400ms keystroke grouping.
 * Ported directly from OCR_Run/static/app.js.
 */
export class HistoryManager {
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  private maxSize = 100;
  private isApplying = false;
  private lastPushedTime = 0;

  init(initialText: string) {
    this.undoStack = [initialText || ""];
    this.redoStack = [];
    this.isApplying = false;
    this.lastPushedTime = Date.now();
  }

  pushState(text: string, force = false) {
    if (this.isApplying) return;
    const now = Date.now();
    if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === text) {
      return;
    }

    if (!force && this.undoStack.length > 1 && now - this.lastPushedTime < 400) {
      this.undoStack[this.undoStack.length - 1] = text;
    } else {
      this.undoStack.push(text);
      if (this.undoStack.length > this.maxSize) {
        this.undoStack.shift();
      }
      this.lastPushedTime = now;
    }

    if (!force) {
      this.redoStack = [];
    }
  }

  canUndo(): boolean {
    return this.undoStack.length > 1;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): string | null {
    if (!this.canUndo()) return null;
    this.isApplying = true;
    const curr = this.undoStack.pop()!;
    this.redoStack.push(curr);
    const prev = this.undoStack[this.undoStack.length - 1];
    this.isApplying = false;
    return prev;
  }

  redo(): string | null {
    if (!this.canRedo()) return null;
    this.isApplying = true;
    const next = this.redoStack.pop()!;
    this.undoStack.push(next);
    this.isApplying = false;
    return next;
  }
}
