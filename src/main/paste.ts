// Put text at the user's cursor in whatever app is focused, by writing it to the
// clipboard and sending Cmd+V / Ctrl+V. The previous clipboard is restored afterwards.
// (Electron 45+ exposes an async, W3C-style clipboard API.)
import { clipboard, ClipboardItem } from 'electron';
import { uIOhook, UiohookKey } from 'uiohook-napi';

const MOD = process.platform === 'darwin' ? UiohookKey.Meta : UiohookKey.Ctrl;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Saved clipboard contents: one record of MIME type → payload per clipboard item. */
export type ClipboardSnapshot = Record<string, Blob | string>[];

export async function snapshotClipboard(): Promise<ClipboardSnapshot> {
  try {
    const items = await clipboard.read();
    const snap: ClipboardSnapshot = [];
    for (const item of items) {
      const rec: Record<string, Blob | string> = {};
      for (const type of item.types) {
        if (type === 'electron application/bookmark') continue;
        try {
          const v = await item.getType(type);
          if (v instanceof Blob || typeof v === 'string') rec[type] = v;
        } catch {
          /* format vanished or unsupported */
        }
      }
      if (Object.keys(rec).length) snap.push(rec);
    }
    return snap;
  } catch {
    // Fall back to plain text only.
    const text = await clipboard.readText().catch(() => '');
    return text ? [{ 'text/plain': text }] : [];
  }
}

export async function restoreClipboard(s: ClipboardSnapshot): Promise<void> {
  try {
    if (!s.length) {
      clipboard.clear();
      return;
    }
    await clipboard.write(s.map((rec) => new ClipboardItem(rec)));
  } catch (err) {
    console.warn('[paste] could not restore clipboard', err);
  }
}

export async function pasteText(
  text: string,
  opts: { pressEnter?: boolean; restore?: boolean; snapshot?: ClipboardSnapshot | null } = {},
): Promise<void> {
  const snap = opts.restore ? (opts.snapshot ?? (await snapshotClipboard())) : null;
  await clipboard.writeText(text);
  await sleep(30);
  uIOhook.keyTap(UiohookKey.V, [MOD]);
  if (opts.pressEnter) {
    await sleep(150);
    uIOhook.keyTap(UiohookKey.Enter);
  }
  if (snap) {
    // Give the target app time to read the clipboard before putting the old content back.
    await sleep(450);
    if ((await clipboard.readText()) === text) await restoreClipboard(snap);
  }
}

/** Copy whatever is selected in the focused app. Returns '' when nothing is selected. */
export async function copySelection(): Promise<{ text: string; snapshot: ClipboardSnapshot }> {
  const snapshot = await snapshotClipboard();
  const marker = `__kothaflow_${Date.now()}__`;
  await clipboard.writeText(marker);
  await sleep(30);
  uIOhook.keyTap(UiohookKey.C, [MOD]);
  let text = '';
  for (let i = 0; i < 12; i++) {
    await sleep(50);
    const now = await clipboard.readText();
    if (now !== marker) {
      text = now;
      break;
    }
  }
  if (!text) await restoreClipboard(snapshot);
  return { text, snapshot };
}
