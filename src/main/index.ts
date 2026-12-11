// KothaFlow main process: windows, tray, talk-key state machine and IPC.
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  screen,
  session,
  shell,
  systemPreferences,
  Tray,
  clipboard,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { AppState, Permissions, PillState, RecResult, RecorderStatus, Settings } from '../shared/types';
import * as store from './store';
import { HotkeyListener, keyLabel } from './hotkey';
import { runPipeline } from './pipeline';
import * as groq from './groq';

const isMac = process.platform === 'darwin';
const isWin = process.platform === 'win32';

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

app.setName('KothaFlow');
if (isWin) app.setAppUserModelId('com.kothaflow.app');

let mainWindow: BrowserWindow | null = null;
let pillWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let hotkey: HotkeyListener;
let quitting = false;

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

const rendererFile = (name: string) => path.join(__dirname, '..', 'renderer', name);
const preloadFile = path.join(__dirname, '..', 'preload', 'preload.js');
const assetFile = (name: string) => path.join(app.getAppPath(), 'assets', name);

// ---------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------

function createMainWindow(show: boolean): BrowserWindow {
  const win = new BrowserWindow({
    width: 1040,
    height: 720,
    minWidth: 820,
    minHeight: 560,
    show: false,
    title: 'KothaFlow',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f1115' : '#f6f7fb',
    autoHideMenuBar: true,
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    ...(isMac ? {} : { icon: assetFile('icon.png') }),
    webPreferences: {
      preload: preloadFile,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadFile(rendererFile('app.html'));
  win.once('ready-to-show', () => {
    if (show) win.show();
  });
  win.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      win.hide();
      if (isMac) app.dock?.hide();
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  return win;
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) mainWindow = createMainWindow(true);
  if (isMac) app.dock?.show();
  mainWindow.show();
  mainWindow.focus();
}

const PILL_W = 340;
const PILL_H = 72;

function createPillWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: PILL_W,
    height: PILL_H,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    focusable: false, // never steal focus from the app you are typing in
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: preloadFile,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true);
  win.loadFile(rendererFile('pill.html'));
  return win;
}

function positionPill(): void {
  if (!pillWindow) return;
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const wa = display.workArea;
  const x = Math.round(wa.x + (wa.width - PILL_W) / 2);
  const y = store.getSettings().pillPosition === 'top' ? wa.y + 12 : wa.y + wa.height - PILL_H - 16;
  pillWindow.setBounds({ x, y, width: PILL_W, height: PILL_H });
}

let pillHideTimer: NodeJS.Timeout | null = null;

function setPill(state: PillState, autoHideMs = 0): void {
  if (!pillWindow || pillWindow.isDestroyed()) return;
  if (pillHideTimer) {
    clearTimeout(pillHideTimer);
    pillHideTimer = null;
  }
  pillWindow.webContents.send('pill:state', state);
  if (state.kind === 'hidden') {
    pillWindow.hide();
    return;
  }
  if (!pillWindow.isVisible()) {
    positionPill();
    pillWindow.showInactive();
  }
  if (autoHideMs) pillHideTimer = setTimeout(() => setPill({ kind: 'hidden' }), autoHideMs);
}

// ---------------------------------------------------------------------------
// Tray
// ---------------------------------------------------------------------------

function createTray(): void {
  const img = isMac
    ? nativeImage.createFromPath(assetFile('trayTemplate.png'))
    : nativeImage.createFromPath(assetFile('tray.png'));
  if (isMac) img.setTemplateImage(true);
  tray = new Tray(img);
  tray.setToolTip('KothaFlow — hold your talk key and speak');
  refreshTrayMenu();
  if (!isMac) tray.on('click', showMainWindow);
}

function refreshTrayMenu(): void {
  if (!tray) return;
  const s = store.getSettings();
  const statusLabel =
    status === 'idle' ? `Hold ${s.hotkey.label} to talk` : status === 'processing' ? 'Processing…' : 'Listening…';
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: statusLabel, enabled: false },
      { type: 'separator' },
      { label: 'Open KothaFlow', click: showMainWindow },
      {
        label: 'Copy last dictation',
        enabled: store.getHistory().length > 0,
        click: () => {
          const last = store.getHistory()[0];
          if (last) void clipboard.writeText(last.text);
        },
      },
      { type: 'separator' },
      { label: 'Quit KothaFlow', click: () => app.quit() },
    ]),
  );
}

// ---------------------------------------------------------------------------
// Talk-key state machine
// ---------------------------------------------------------------------------
//   hold key   → record; release → transcribe & paste
//   double-tap → hands-free (locked) recording; tap again → stop
//   Esc        → cancel

const TAP_MS = 260; // a press shorter than this counts as a tap
const DOUBLE_TAP_MS = 380; // second tap must come within this window
const MAX_RECORD_MS = 20 * 60_000;

let status: RecorderStatus = 'idle';
let mode: 'hold' | 'locked' = 'hold';
let pressAt = 0;
let tapTimer: NodeJS.Timeout | null = null;
let ignoreNextUp = false;
let recId = 0;
let maxTimer: NodeJS.Timeout | null = null;
const pendingRec = new Map<number, (r: RecResult) => void>();

function setStatus(next: RecorderStatus): void {
  status = next;
  refreshTrayMenu();
  pushState();
}

function onKeyDown(): void {
  if (status === 'processing') return;
  if (status === 'idle') {
    if (!store.getApiKey()) {
      notify('Add your Groq API key', 'Open KothaFlow → Settings and paste your free key from console.groq.com/keys.');
      showMainWindow();
      return;
    }
    mode = 'hold';
    pressAt = Date.now();
    startRecording();
    return;
  }
  // already recording
  if (tapTimer) {
    // second tap of a double-tap → lock hands-free
    clearTimeout(tapTimer);
    tapTimer = null;
    mode = 'locked';
    ignoreNextUp = true;
    setStatus('locked');
    setPill({ kind: 'recording', locked: true });
    return;
  }
  if (mode === 'locked') {
    ignoreNextUp = true;
    void stopAndProcess();
  }
}

function onKeyUp(): void {
  if (ignoreNextUp) {
    ignoreNextUp = false;
    return;
  }
  if (status !== 'recording' || mode !== 'hold') return;
  const held = Date.now() - pressAt;
  if (held < TAP_MS) {
    // Might be the first half of a double-tap: wait briefly before discarding.
    tapTimer = setTimeout(() => {
      tapTimer = null;
      cancelRecording();
    }, DOUBLE_TAP_MS);
    return;
  }
  void stopAndProcess();
}

function onEscape(): void {
  if (status === 'recording' || status === 'locked') cancelRecording();
}

function startRecording(): void {
  const s = store.getSettings();
  recId += 1;
  setStatus('recording');
  setPill({ kind: 'recording', locked: false });
  pillWindow?.webContents.send('rec:start', {
    id: recId,
    deviceId: s.micDeviceId,
    label: s.micLabel,
    sounds: s.sounds,
  });
  if (maxTimer) clearTimeout(maxTimer);
  maxTimer = setTimeout(() => {
    if (status === 'recording' || status === 'locked') void stopAndProcess();
  }, MAX_RECORD_MS);
}

function cancelRecording(): void {
  if (maxTimer) clearTimeout(maxTimer);
  if (tapTimer) clearTimeout(tapTimer);
  tapTimer = null;
  pillWindow?.webContents.send('rec:cancel', { id: recId });
  setStatus('idle');
  setPill({ kind: 'hidden' });
}

function collectRecording(id: number): Promise<RecResult> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingRec.delete(id);
      resolve({ id, data: null, mime: '', durationMs: 0, peak: 0, error: 'Microphone did not respond' });
    }, 8000);
    pendingRec.set(id, (r) => {
      clearTimeout(timer);
      resolve(r);
    });
  });
}

function waitForKeyRelease(): Promise<void> {
  return new Promise((resolve) => {
    const started = Date.now();
    const check = () => {
      if (!hotkey.isKeyDown || Date.now() - started > 2500) resolve();
      else setTimeout(check, 30);
    };
    check();
  });
}

async function stopAndProcess(): Promise<void> {
  if (maxTimer) clearTimeout(maxTimer);
  const id = recId;
  setStatus('processing');
  setPill({ kind: 'processing', label: 'Transcribing' });
  const resultPromise = collectRecording(id);
  pillWindow?.webContents.send('rec:stop', { id });
  const rec = await resultPromise;

  const outcome = await runPipeline(rec, store.getSettings(), {
    status: (label) => setPill({ kind: 'processing', label }),
    keyReleased: waitForKeyRelease,
  });

  if (outcome.ok) {
    setPill({ kind: 'hidden' });
    mainWindow?.webContents.send('history:changed');
  } else if (outcome.skipped) {
    setPill({ kind: 'done', message: outcome.reason }, 1200);
  } else {
    setPill({ kind: 'error', message: outcome.error }, 4000);
  }
  setStatus('idle');
}

// ---------------------------------------------------------------------------
// Permissions (macOS needs Microphone + Accessibility)
// ---------------------------------------------------------------------------

function permissions(): Permissions {
  let microphone: Permissions['microphone'] = 'granted';
  let accessibility = true;
  if (isMac) {
    microphone = systemPreferences.getMediaAccessStatus('microphone') as Permissions['microphone'];
    accessibility = systemPreferences.isTrustedAccessibilityClient(false);
  } else if (isWin) {
    const st = systemPreferences.getMediaAccessStatus('microphone');
    microphone = (st || 'unknown') as Permissions['microphone'];
  }
  return { microphone, accessibility, hookRunning: hotkey?.isRunning ?? false };
}

let accessibilityPoll: NodeJS.Timeout | null = null;

function ensureHook(): void {
  if (hotkey.isRunning) return;
  if (isMac && !systemPreferences.isTrustedAccessibilityClient(false)) {
    // Wait until the user grants Accessibility, then start the keyboard hook.
    if (!accessibilityPoll) {
      accessibilityPoll = setInterval(() => {
        if (systemPreferences.isTrustedAccessibilityClient(false)) {
          clearInterval(accessibilityPoll!);
          accessibilityPoll = null;
          hotkey.start();
          pushState();
        }
      }, 2000);
    }
    return;
  }
  hotkey.start();
}

// ---------------------------------------------------------------------------
// State to renderer
// ---------------------------------------------------------------------------

function appState(): AppState {
  return {
    settings: store.getSettings(),
    hasKey: !!store.getApiKey(),
    keyHint: store.keyHint(),
    stats: store.getStats(),
    usage: store.getUsage(),
    permissions: permissions(),
    platform: process.platform,
    version: app.getVersion(),
    status,
  };
}

function pushState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('state:changed', appState());
}

function notify(title: string, body: string): void {
  if (Notification.isSupported()) new Notification({ title, body, silent: true }).show();
}

// ---------------------------------------------------------------------------
// Settings side-effects
// ---------------------------------------------------------------------------

function applySettings(prev: Settings | null, s: Settings): void {
  nativeTheme.themeSource = s.theme;
  if (!prev || prev.hotkey.keycode !== s.hotkey.keycode) hotkey?.setKey(s.hotkey.keycode);
  if (app.isPackaged && prev && prev.launchAtLogin !== s.launchAtLogin) {
    app.setLoginItemSettings({ openAtLogin: s.launchAtLogin, args: ['--hidden'] });
  }
  refreshTrayMenu();
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------

function registerIpc(): void {
  ipcMain.handle('state:get', () => appState());

  ipcMain.handle('settings:set', (_e, patch: Partial<Settings>) => {
    const prev = store.getSettings();
    const next = store.updateSettings(sanitizePatch(patch));
    applySettings(prev, next);
    return appState();
  });

  ipcMain.handle('key:set', (_e, key: string | null) => {
    store.setApiKey(key);
    store.setRateInfo(null, null);
    return appState();
  });

  ipcMain.handle('key:test', async (_e, key?: string) => {
    const k = (key ?? store.getApiKey() ?? '').trim();
    if (!k) return { ok: false, error: 'Paste a key first.' };
    try {
      const models = await groq.listModels(k);
      return { ok: true, models };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  });

  ipcMain.handle('models:list', async () => {
    const k = store.getApiKey();
    if (!k) return [];
    try {
      return await groq.listModels(k);
    } catch {
      return [];
    }
  });

  ipcMain.handle('hotkey:capture', async () => {
    if (!hotkey.isRunning) return null;
    const code = await hotkey.captureNext();
    if (code === null) return null;
    if (code === 1) return null; // Escape cancels
    return { keycode: code, label: keyLabel(code) };
  });
  ipcMain.handle('hotkey:cancelCapture', () => hotkey.cancelCapture());

  ipcMain.handle('history:list', () => store.getHistory());
  ipcMain.handle('history:delete', (_e, id: string) => {
    store.deleteHistory(id);
    refreshTrayMenu();
  });
  ipcMain.handle('history:clear', () => {
    store.clearHistory();
    refreshTrayMenu();
  });

  ipcMain.handle('clipboard:write', (_e, text: string) => clipboard.writeText(String(text)));

  ipcMain.handle('app:openExternal', (_e, url: string) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
  });

  ipcMain.handle('data:openFolder', () => shell.openPath(store.dataFolder()));

  ipcMain.handle('data:export', async () => {
    const res = await dialog.showSaveDialog(mainWindow!, {
      title: 'Export KothaFlow settings',
      defaultPath: 'kothaflow-backup.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return false;
    const { onboarded: _o, ...settings } = store.getSettings();
    fs.writeFileSync(res.filePath, JSON.stringify({ app: 'KothaFlow', version: 1, settings }, null, 2));
    return true;
  });

  ipcMain.handle('data:import', async () => {
    const res = await dialog.showOpenDialog(mainWindow!, {
      title: 'Import KothaFlow settings',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return appState();
    try {
      const data = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf8'));
      if (data?.app !== 'KothaFlow' || typeof data.settings !== 'object') throw new Error('Not a KothaFlow backup');
      const prev = store.getSettings();
      applySettings(prev, store.updateSettings(sanitizePatch(data.settings)));
    } catch (err) {
      dialog.showErrorBox('Import failed', (err as Error).message);
    }
    return appState();
  });

  ipcMain.handle('perm:request', async (_e, kind: 'microphone' | 'accessibility') => {
    if (!isMac) return appState();
    if (kind === 'microphone') await systemPreferences.askForMediaAccess('microphone');
    if (kind === 'accessibility') {
      systemPreferences.isTrustedAccessibilityClient(true);
      ensureHook();
    }
    return appState();
  });

  ipcMain.handle('perm:openSettings', (_e, kind: 'microphone' | 'accessibility') => {
    if (isMac) {
      const pane = kind === 'microphone' ? 'Privacy_Microphone' : 'Privacy_Accessibility';
      shell.openExternal(`x-apple.systempreferences:com.apple.preference.security?${pane}`);
    } else if (isWin && kind === 'microphone') {
      shell.openExternal('ms-settings:privacy-microphone');
    }
  });

  ipcMain.handle('update:check', async () => checkForUpdates(true));

  // From the pill window
  ipcMain.on('rec:data', (_e, r: RecResult) => {
    const cb = pendingRec.get(r.id);
    if (cb) {
      pendingRec.delete(r.id);
      cb(r);
    }
  });
  ipcMain.on('rec:failed', (_e, r: { id: number; error: string }) => {
    if (r.id !== recId) return;
    if (status === 'recording' || status === 'locked') {
      setStatus('idle');
      setPill({ kind: 'error', message: r.error }, 4000);
    }
  });
}

/** Only accept known settings keys with the right primitive types. */
function sanitizePatch(patch: any): Partial<Settings> {
  const defaults = store.DEFAULT_SETTINGS as any;
  const out: any = {};
  for (const [k, v] of Object.entries(patch ?? {})) {
    if (!(k in defaults)) continue;
    const d = defaults[k];
    if (Array.isArray(d)) {
      if (Array.isArray(v)) out[k] = v;
    } else if (typeof d === 'object' && d !== null) {
      if (v && typeof v === 'object') out[k] = v;
    } else if (typeof v === typeof d) {
      out[k] = v;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Auto-update (GitHub Releases, packaged builds only)
// ---------------------------------------------------------------------------

async function checkForUpdates(manual = false): Promise<string> {
  if (!app.isPackaged) return 'Updates are checked in installed builds only.';
  try {
    const { autoUpdater } = await import('electron-updater');
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    const res = await autoUpdater.checkForUpdatesAndNotify();
    const latest = res?.updateInfo?.version;
    if (latest && latest !== app.getVersion()) return `Downloading version ${latest}. It installs when you quit.`;
    return 'You have the latest version.';
  } catch (err) {
    return manual ? `Could not check for updates: ${(err as Error).message}` : '';
  }
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

app.on('second-instance', showMainWindow);
app.on('activate', showMainWindow);
app.on('before-quit', () => {
  quitting = true;
  hotkey?.stop();
});
app.on('window-all-closed', () => {
  /* keep running in the tray */
});

app.whenReady().then(() => {
  // Allow microphone access for our own pages only.
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    cb(permission === 'media' && wc.getURL().startsWith('file://'));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission) => {
    return permission === 'media' && !!wc?.getURL().startsWith('file://');
  });

  const s = store.getSettings();
  hotkey = new HotkeyListener(s.hotkey.keycode, { onDown: onKeyDown, onUp: onKeyUp, onEscape });
  applySettings(null, s);
  registerIpc();

  pillWindow = createPillWindow();
  createTray();

  const loginLaunch =
    process.argv.includes('--hidden') || (isMac && app.getLoginItemSettings().wasOpenedAtLogin);
  const showOnStart = !loginLaunch || !store.getApiKey();
  mainWindow = createMainWindow(showOnStart);
  if (isMac && !showOnStart) app.dock?.hide();

  ensureHook(); // on macOS this waits for Accessibility; onboarding in the main window asks for it

  // Refresh the usage bar periodically while the window is open.
  setInterval(() => {
    if (mainWindow?.isVisible()) pushState();
  }, 30_000);

  if (s.autoUpdate) setTimeout(() => void checkForUpdates(false), 10_000);
});
