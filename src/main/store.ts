// Local, on-device storage. Everything lives in the app's user-data folder as JSON:
//   settings.json  – preferences, dictionary, snippets
//   secret.json    – the Groq API key, encrypted with the OS keychain when available
//   history.json   – past dictations (optional)
//   usage.json     – audio seconds sent to Groq + lifetime stats
import { app, safeStorage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { HistoryItem, Settings, Stats, UsageInfo } from '../shared/types';

const isMac = process.platform === 'darwin';

export const DEFAULT_SETTINGS: Settings = {
  // Right Option on macOS, Right Ctrl on Windows: rarely used for typing.
  hotkey: isMac ? { keycode: 3640, label: 'Right Option' } : { keycode: 3613, label: 'Right Ctrl' },
  language: 'auto',
  micDeviceId: 'default',
  micLabel: 'System default',
  transcriptionModel: 'whisper-large-v3-turbo',
  cleanupEnabled: true,
  cleanupModel: 'llama-3.3-70b-versatile',
  style: 'clean',
  customStyle: '',
  backtrackEnabled: true,
  listsEnabled: true,
  voiceCommandsEnabled: true,
  pressEnterEnabled: true,
  commandModeEnabled: true,
  wakeWord: 'Kotha',
  sounds: true,
  appendSpace: true,
  restoreClipboard: true,
  pillPosition: 'bottom',
  launchAtLogin: false,
  theme: 'system',
  historyEnabled: true,
  historyLimit: 500,
  autoUpdate: true,
  // Groq free-tier limits for Whisper models (audio seconds).
  hourlyAudioLimit: 7200,
  dailyAudioLimit: 28800,
  dictionary: [],
  snippets: [],
  onboarded: false,
};

function dataDir(): string {
  return app.getPath('userData');
}

function file(name: string): string {
  return path.join(dataDir(), name);
}

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file(name), 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function writeJson(name: string, value: unknown): void {
  fs.mkdirSync(dataDir(), { recursive: true });
  const target = file(name);
  const tmp = `${target}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, target);
}

export function newId(): string {
  return crypto.randomUUID();
}

// ---------- settings ----------

let settings: Settings | null = null;

export function getSettings(): Settings {
  if (!settings) {
    const saved = readJson<Partial<Settings>>('settings.json', {});
    settings = { ...DEFAULT_SETTINGS, ...saved };
  }
  return settings;
}

export function updateSettings(patch: Partial<Settings>): Settings {
  settings = { ...getSettings(), ...patch };
  writeJson('settings.json', settings);
  return settings;
}

// ---------- API key ----------

interface SecretFile {
  enc?: string; // base64 safeStorage blob
  plain?: string; // fallback when the OS offers no encryption
}

let cachedKey: string | null | undefined;

export function getApiKey(): string | null {
  if (cachedKey !== undefined) return cachedKey;
  const s = readJson<SecretFile>('secret.json', {});
  try {
    if (s.enc && safeStorage.isEncryptionAvailable()) {
      cachedKey = safeStorage.decryptString(Buffer.from(s.enc, 'base64'));
    } else {
      cachedKey = s.plain ?? null;
    }
  } catch {
    cachedKey = null;
  }
  return cachedKey;
}

export function setApiKey(key: string | null): void {
  const trimmed = key?.trim() || null;
  cachedKey = trimmed;
  if (!trimmed) {
    writeJson('secret.json', {});
    return;
  }
  if (safeStorage.isEncryptionAvailable()) {
    writeJson('secret.json', { enc: safeStorage.encryptString(trimmed).toString('base64') });
  } else {
    writeJson('secret.json', { plain: trimmed });
  }
}

export function keyHint(): string {
  const k = getApiKey();
  if (!k) return '';
  return `${k.slice(0, 4)}…${k.slice(-4)}`;
}

// ---------- history ----------

let history: HistoryItem[] | null = null;

export function getHistory(): HistoryItem[] {
  if (!history) history = readJson<HistoryItem[]>('history.json', []);
  return history;
}

export function addHistory(item: HistoryItem): void {
  const s = getSettings();
  if (!s.historyEnabled) return;
  const list = getHistory();
  list.unshift(item);
  if (list.length > s.historyLimit) list.length = s.historyLimit;
  writeJson('history.json', list);
}

export function deleteHistory(id: string): void {
  history = getHistory().filter((h) => h.id !== id);
  writeJson('history.json', history);
}

export function clearHistory(): void {
  history = [];
  writeJson('history.json', history);
}

// ---------- usage & stats ----------

interface UsageFile {
  /** Recent audio uploads: [timestampMs, seconds]. Pruned to the last 24h. */
  audio: [number, number][];
  totalWords: number;
  totalDictations: number;
  totalAudioSec: number;
  wordsByDay: Record<string, number>;
  speechSec: number;
  wordsCorrected: number;
  dictionaryFixes: number;
  byKey: Record<string, { count: number; words: number }>;
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;

let usage: UsageFile | null = null;
let remainingRequests: string | null = null;
let lastError: string | null = null;

function getUsageFile(): UsageFile {
  if (!usage) {
    usage = {
      audio: [],
      totalWords: 0,
      totalDictations: 0,
      totalAudioSec: 0,
      wordsByDay: {},
      speechSec: 0,
      wordsCorrected: 0,
      dictionaryFixes: 0,
      byKey: {},
      ...readJson<Partial<UsageFile>>('usage.json', {}),
    };
  }
  return usage;
}

function dayKey(t = Date.now()): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function recordAudio(seconds: number): void {
  const u = getUsageFile();
  const now = Date.now();
  u.audio = u.audio.filter(([t]) => now - t < DAY);
  // Groq bills a minimum of 10 seconds per request.
  u.audio.push([now, Math.max(10, Math.ceil(seconds))]);
  u.totalAudioSec += seconds;
  writeJson('usage.json', u);
}

export function recordWords(
  words: number,
  extra: { audioSec: number; corrected: number; dictFixes: number; key: string },
): void {
  const u = getUsageFile();
  u.totalWords += words;
  u.totalDictations += 1;
  u.speechSec += extra.audioSec;
  u.wordsCorrected += extra.corrected;
  u.dictionaryFixes += extra.dictFixes;
  const b = (u.byKey[extra.key] ??= { count: 0, words: 0 });
  b.count += 1;
  b.words += words;
  const k = dayKey();
  u.wordsByDay[k] = (u.wordsByDay[k] ?? 0) + words;
  // keep ~2 years of daily counts
  const keys = Object.keys(u.wordsByDay).sort();
  while (keys.length > 730) delete u.wordsByDay[keys.shift()!];
  writeJson('usage.json', u);
}

export function setRateInfo(remaining: string | null, error: string | null): void {
  if (remaining !== null) remainingRequests = remaining;
  lastError = error;
}

export function getUsage(): UsageInfo {
  const u = getUsageFile();
  const s = getSettings();
  const now = Date.now();
  const inHour = u.audio.filter(([t]) => now - t < HOUR);
  const inDay = u.audio.filter(([t]) => now - t < DAY);
  return {
    hourSec: inHour.reduce((a, [, sec]) => a + sec, 0),
    daySec: inDay.reduce((a, [, sec]) => a + sec, 0),
    hourLimit: s.hourlyAudioLimit,
    dayLimit: s.dailyAudioLimit,
    hourResetAt: inHour.length ? inHour[0][0] + HOUR : 0,
    dayResetAt: inDay.length ? inDay[0][0] + DAY : 0,
    remainingRequests,
    lastError,
  };
}

export function getStats(): Stats {
  const u = getUsageFile();
  // Typing ~40 wpm vs. the time actually spent speaking.
  const typingMin = u.totalWords / 40;
  const speakingMin = u.speechSec / 60;

  // Streaks: consecutive days with at least one dictation.
  const active = (t: number) => (u.wordsByDay[dayKey(t)] ?? 0) > 0;
  let currentStreak = 0;
  let t = Date.now();
  if (!active(t)) t -= DAY; // today not started yet: count up to yesterday
  while (active(t)) {
    currentStreak++;
    t -= DAY;
  }
  let longestStreak = 0;
  let run = 0;
  let prev: number | null = null;
  for (const k of Object.keys(u.wordsByDay).sort()) {
    if (!u.wordsByDay[k]) continue;
    const d = new Date(`${k}T12:00:00`).getTime();
    run = prev !== null && Math.round((d - prev) / DAY) === 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
    prev = d;
  }

  // Last 16 weeks, starting on a Sunday, ending today.
  const days: Stats['days'] = [];
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const start = today.getTime() - (15 * 7 + today.getDay()) * DAY;
  for (let d = start; d <= today.getTime(); d += DAY) {
    days.push({ date: dayKey(d), words: u.wordsByDay[dayKey(d)] ?? 0 });
  }

  return {
    totalWords: u.totalWords,
    totalDictations: u.totalDictations,
    totalAudioSec: Math.round(u.totalAudioSec),
    wordsToday: u.wordsByDay[dayKey()] ?? 0,
    minutesSaved: Math.max(0, Math.round(typingMin - speakingMin)),
    wpm: u.speechSec > 5 ? Math.round(u.totalWords / speakingMin) : 0,
    wordsCorrected: u.wordsCorrected,
    dictionaryFixes: u.dictionaryFixes,
    currentStreak,
    longestStreak: Math.max(longestStreak, currentStreak),
    days,
    breakdown: Object.entries(u.byKey)
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => b.words - a.words),
  };
}

export function dataFolder(): string {
  return dataDir();
}
