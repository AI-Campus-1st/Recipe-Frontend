import type { ISODate } from "./api/contracts";

/** Week start day (0 = Sunday, 1 = Monday). Policy is undecided (Q-05); Monday is assumed. */
export const WEEK_START_DAY = 1;

const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

export function toISODate(date: Date): ISODate {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseISODate(value: ISODate): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function addDays(value: ISODate, days: number): ISODate {
  const date = parseISODate(value);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function startOfWeek(value: ISODate): ISODate {
  const date = parseISODate(value);
  const diff = (date.getDay() - WEEK_START_DAY + 7) % 7;
  date.setDate(date.getDate() - diff);
  return toISODate(date);
}

export function weekdayLabel(value: ISODate): string {
  return WEEKDAY_LABELS[parseISODate(value).getDay()];
}

/** "10월 15일 (목)" */
export function formatDateWithWeekday(value: ISODate): string {
  const date = parseISODate(value);
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${weekdayLabel(value)})`;
}

/** "10월 15일" */
export function formatMonthDay(value: ISODate): string {
  const date = parseISODate(value);
  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

export function monthOf(value: ISODate): string {
  return value.slice(0, 7);
}

/** "10월" */
export function formatMonth(month: string): string {
  return `${Number(month.slice(5, 7))}월`;
}
