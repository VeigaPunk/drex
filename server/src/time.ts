import { HttpError } from "./util.ts";

export const TIME_ZONE = "America/Sao_Paulo";
const RFC3339 = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export interface CivilParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function civilParts(value: Date | number): CivilParts {
  const date = typeof value === "number" ? new Date(value) : value;
  const parts = Object.fromEntries(partsFormatter.formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

function validCivilDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function civilToUtc(year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  if (!validCivilDate(year, month, day) || hour > 23 || minute > 59 || second > 59) {
    throw new HttpError(400, "invalid_request", "Invalid civil date or time");
  }
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const offset = (timestamp: number): number => {
    const p = civilParts(timestamp);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - timestamp;
  };
  let result = guess - offset(guess);
  result = guess - offset(result);
  return result;
}

export interface ParsedTimestamp {
  occurred_at: string;
  occurred_ms: number;
}

export function parseTimestamp(input: unknown): ParsedTimestamp {
  if (typeof input !== "string" || !RFC3339.test(input)) {
    throw new HttpError(400, "invalid_request", "Timestamp must be RFC 3339 with an explicit zone");
  }
  const ms = Date.parse(input);
  if (!Number.isFinite(ms)) throw new HttpError(400, "invalid_request", "Invalid timestamp");
  const match = RFC3339.exec(input)!;
  if (!validCivilDate(Number(match[1]), Number(match[2]), Number(match[3])) || Number(match[4]) > 23 || Number(match[5]) > 59 || Number(match[6]) > 59) {
    throw new HttpError(400, "invalid_request", "Invalid timestamp");
  }
  return { occurred_at: new Date(ms).toISOString().replace(".000Z", "Z"), occurred_ms: ms };
}

export function dayBounds(day: string): { start: number; end: number } {
  const match = DATE.exec(day);
  if (!match) throw new HttpError(400, "invalid_request", "Expected a date in YYYY-MM-DD form");
  return civilDay(Number(match[1]), Number(match[2]), Number(match[3]));
}

function civilDay(year: number, month: number, day: number): { start: number; end: number } {
  const start = civilToUtc(year, month, day);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  const end = civilToUtc(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
  return { start, end };
}

/** Bounds of the civil day an instant falls on. */
export function dayAround(ms: number): { start: number; end: number } {
  const { year, month, day } = civilParts(ms);
  return civilDay(year, month, day);
}

export function filterInstant(value: string, end: boolean): { start: number; end: number } {
  if (DATE.test(value)) {
    const bounds = dayBounds(value);
    return end ? { start: bounds.start, end: bounds.end } : bounds;
  }
  const timestamp = parseTimestamp(value).occurred_ms;
  return { start: timestamp, end: timestamp };
}

export function logDate(ms: number, includeSeconds: boolean): string {
  const p = civilParts(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  const base = `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
  if (!includeSeconds) return base;
  const offsetMinutes = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms) / 60000);
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absolute = Math.abs(offsetMinutes);
  return `${base}:${pad(p.second)} ${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`;
}

export function civilKey(ms: number, group: "month" | "day"): string {
  const p = civilParts(ms);
  const month = String(p.month).padStart(2, "0");
  return group === "month" ? `${p.year}-${month}` : `${p.year}-${month}-${String(p.day).padStart(2, "0")}`;
}
