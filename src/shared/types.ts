// Types shared by the main process, preload and renderer.

export type StyleId = 'clean' | 'email' | 'chat' | 'prompt' | 'notes' | 'custom';
export type Theme = 'system' | 'light' | 'dark';

export interface Hotkey {
  keycode: number;
  label: string;
}

export interface DictEntry {
  id: string;
  /** How the speech engine tends to hear it (optional). e.g. "n eight n" */
  heard: string;
  /** How it must be written. e.g. "n8n" */
  write: string;
}

export interface Snippet {
  id: string;
  /** Spoken trigger phrase, e.g. "my booking link" */
  trigger: string;
  /** Full text that gets pasted. */
  text: string;
}

export interface Settings {
  hotkey: Hotkey;
  language: string; // 'auto' or ISO-639-1 code
  micDeviceId: string;
  micLabel: string;
  transcriptionModel: string;
  cleanupEnabled: boolean;
  cleanupModel: string;
  style: StyleId;
  customStyle: string;
  backtrackEnabled: boolean;
  listsEnabled: boolean;
  voiceCommandsEnabled: boolean;
  pressEnterEnabled: boolean;
  commandModeEnabled: boolean;
  wakeWord: string;
  sounds: boolean;
  appendSpace: boolean;
  restoreClipboard: boolean;
  pillPosition: 'bottom' | 'top';
  launchAtLogin: boolean;
  theme: Theme;
  historyEnabled: boolean;
  historyLimit: number;
  autoUpdate: boolean;
  hourlyAudioLimit: number; // seconds of audio per hour on the Groq plan
  dailyAudioLimit: number; // seconds of audio per day on the Groq plan
  dictionary: DictEntry[];
  snippets: Snippet[];
  onboarded: boolean;
}

export interface HistoryItem {
  id: string;
  time: number;
  raw: string;
  text: string;
  kind: 'dictation' | 'command' | 'snippet';
  style: StyleId;
  audioSec: number;
  words: number;
}

export interface UsageInfo {
  hourSec: number;
  daySec: number;
  hourLimit: number;
  dayLimit: number;
  /** ms timestamp when some hourly budget frees up again (0 if nothing used). */
  hourResetAt: number;
  dayResetAt: number;
  /** Most recent rate-limit headers from Groq, if any. */
  remainingRequests: string | null;
  lastError: string | null;
}

export interface Stats {
  totalWords: number;
  totalDictations: number;
  totalAudioSec: number;
  wordsToday: number;
  /** Estimated minutes saved versus typing at 40 wpm. */
  minutesSaved: number;
  /** Average speaking speed across all dictations. */
  wpm: number;
  /** Words added, removed or changed by clean-up (filler words, punctuation, corrections). */
  wordsCorrected: number;
  /** Words fixed by the user's dictionary. */
  dictionaryFixes: number;
  currentStreak: number;
  longestStreak: number;
  /** Words per day for the last 16 weeks, oldest first. */
  days: { date: string; words: number }[];
  /** Where words went: per style, plus commands and snippets. */
  breakdown: { key: string; count: number; words: number }[];
}

export interface Permissions {
  microphone: 'granted' | 'denied' | 'not-determined' | 'restricted' | 'unknown';
  accessibility: boolean;
  hookRunning: boolean;
}

export interface AppState {
  settings: Settings;
  hasKey: boolean;
  keyHint: string; // e.g. "gsk_…a1b2"
  stats: Stats;
  usage: UsageInfo;
  permissions: Permissions;
  platform: NodeJS.Platform;
  version: string;
  status: RecorderStatus;
}

export type RecorderStatus = 'idle' | 'recording' | 'locked' | 'processing';

export type PillState =
  | { kind: 'recording'; locked: boolean }
  | { kind: 'processing'; label?: string }
  | { kind: 'error'; message: string }
  | { kind: 'done'; message?: string }
  | { kind: 'hidden' };

export interface RecStartOptions {
  id: number;
  deviceId: string;
  label: string;
  sounds: boolean;
}

export interface RecResult {
  id: number;
  data: ArrayBuffer | null;
  mime: string;
  durationMs: number;
  /** Peak RMS level 0..1 seen during the recording, for silence detection. */
  peak: number;
  error?: string;
}

export interface TestKeyResult {
  ok: boolean;
  error?: string;
  models?: string[];
}
