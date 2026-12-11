// Global keyboard hook (works in every app) built on libuiohook.
// Emits press/release of the configured talk key, plus Escape for cancel.
import { uIOhook, UiohookKey } from 'uiohook-napi';

const isMac = process.platform === 'darwin';

const FRIENDLY: Record<string, string> = {
  Ctrl: isMac ? 'Left Control' : 'Left Ctrl',
  CtrlRight: isMac ? 'Right Control' : 'Right Ctrl',
  Alt: isMac ? 'Left Option' : 'Left Alt',
  AltRight: isMac ? 'Right Option' : 'Right Alt',
  Meta: isMac ? 'Left Command' : 'Left Windows',
  MetaRight: isMac ? 'Right Command' : 'Right Windows',
  Shift: 'Left Shift',
  ShiftRight: 'Right Shift',
  CapsLock: 'Caps Lock',
  Backquote: '`',
  ScrollLock: 'Scroll Lock',
  PrintScreen: 'Print Screen',
  NumLock: 'Num Lock',
};

const NAMES = new Map<number, string>();
for (const [name, code] of Object.entries(UiohookKey)) {
  if (typeof code === 'number' && !NAMES.has(code)) NAMES.set(code, FRIENDLY[name] ?? name);
}

export function keyLabel(keycode: number): string {
  return NAMES.get(keycode) ?? `Key ${keycode}`;
}

export interface HotkeyHandlers {
  onDown(): void;
  onUp(): void;
  onEscape(): void;
}

export class HotkeyListener {
  private keycode: number;
  private down = false;
  private started = false;
  private capture: ((code: number) => void) | null = null;

  constructor(keycode: number, private handlers: HotkeyHandlers) {
    this.keycode = keycode;
    uIOhook.on('keydown', (e) => {
      if (this.capture) {
        const cb = this.capture;
        this.capture = null;
        cb(e.keycode);
        return;
      }
      if (e.keycode === this.keycode) {
        if (this.down) return; // auto-repeat
        this.down = true;
        this.handlers.onDown();
      } else if (e.keycode === UiohookKey.Escape) {
        this.handlers.onEscape();
      }
    });
    uIOhook.on('keyup', (e) => {
      if (e.keycode === this.keycode && this.down) {
        this.down = false;
        this.handlers.onUp();
      }
    });
  }

  get isRunning(): boolean {
    return this.started;
  }

  get isKeyDown(): boolean {
    return this.down;
  }

  start(): boolean {
    if (this.started) return true;
    try {
      uIOhook.start();
      this.started = true;
    } catch (err) {
      console.error('[hotkey] could not start keyboard hook', err);
      this.started = false;
    }
    return this.started;
  }

  stop(): void {
    if (!this.started) return;
    try {
      uIOhook.stop();
    } catch {
      /* ignore */
    }
    this.started = false;
  }

  setKey(keycode: number): void {
    this.keycode = keycode;
    this.down = false;
  }

  /** Resolve with the next key pressed anywhere (used by "Pick your talk key"). */
  captureNext(timeoutMs = 15000): Promise<number | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.capture = null;
        resolve(null);
      }, timeoutMs);
      this.capture = (code) => {
        clearTimeout(timer);
        resolve(code);
      };
    });
  }

  cancelCapture(): void {
    this.capture = null;
  }
}
