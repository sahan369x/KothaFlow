// Safe bridge between the web UI and the main process.
import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppState,
  HistoryItem,
  Hotkey,
  PillState,
  RecResult,
  RecStartOptions,
  Settings,
  TestKeyResult,
} from '../shared/types';

function on<T>(channel: string, cb: (data: T) => void): () => void {
  const listener = (_e: unknown, data: T) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api = {
  // main window
  getState: (): Promise<AppState> => ipcRenderer.invoke('state:get'),
  setSettings: (patch: Partial<Settings>): Promise<AppState> => ipcRenderer.invoke('settings:set', patch),
  setApiKey: (key: string | null): Promise<AppState> => ipcRenderer.invoke('key:set', key),
  testApiKey: (key?: string): Promise<TestKeyResult> => ipcRenderer.invoke('key:test', key),
  listModels: (): Promise<string[]> => ipcRenderer.invoke('models:list'),
  captureHotkey: (): Promise<Hotkey | null> => ipcRenderer.invoke('hotkey:capture'),
  cancelHotkeyCapture: (): Promise<void> => ipcRenderer.invoke('hotkey:cancelCapture'),
  listHistory: (): Promise<HistoryItem[]> => ipcRenderer.invoke('history:list'),
  deleteHistory: (id: string): Promise<void> => ipcRenderer.invoke('history:delete', id),
  clearHistory: (): Promise<void> => ipcRenderer.invoke('history:clear'),
  copy: (text: string): Promise<void> => ipcRenderer.invoke('clipboard:write', text),
  openExternal: (url: string): Promise<void> => ipcRenderer.invoke('app:openExternal', url),
  openDataFolder: (): Promise<void> => ipcRenderer.invoke('data:openFolder'),
  exportData: (): Promise<boolean> => ipcRenderer.invoke('data:export'),
  importData: (): Promise<AppState> => ipcRenderer.invoke('data:import'),
  requestPermission: (kind: 'microphone' | 'accessibility'): Promise<AppState> =>
    ipcRenderer.invoke('perm:request', kind),
  openPermissionSettings: (kind: 'microphone' | 'accessibility'): Promise<void> =>
    ipcRenderer.invoke('perm:openSettings', kind),
  checkForUpdates: (): Promise<string> => ipcRenderer.invoke('update:check'),
  onState: (cb: (s: AppState) => void) => on('state:changed', cb),
  onHistoryChanged: (cb: () => void) => on('history:changed', cb),

  // pill window (recorder)
  onRecStart: (cb: (o: RecStartOptions) => void) => on('rec:start', cb),
  onRecStop: (cb: (o: { id: number }) => void) => on('rec:stop', cb),
  onRecCancel: (cb: (o: { id: number }) => void) => on('rec:cancel', cb),
  onPillState: (cb: (s: PillState) => void) => on('pill:state', cb),
  sendRecording: (r: RecResult) => ipcRenderer.send('rec:data', r),
  recordingFailed: (id: number, error: string) => ipcRenderer.send('rec:failed', { id, error }),
};

export type KothaApi = typeof api;

contextBridge.exposeInMainWorld('kotha', api);
