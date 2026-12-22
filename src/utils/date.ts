export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export function nowInTimezone(timezone: string = DEFAULT_TIMEZONE): {
  dateKey: string;
  timeHHMM: string;
  hours: number;
  minutes: number;
  weekday: number;
} {
  const now = new Date();
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      weekday: "short",
    }).formatToParts(now);

    const map: Record<string, string> = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    const hourNum = Number(map.hour === "24" ? "0" : map.hour);
    const minNum = Number(map.minute);
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    return {
      dateKey: `${map.year}-${map.month}-${map.day}`,
      timeHHMM: `${String(hourNum).padStart(2, "0")}:${String(minNum).padStart(2, "0")}`,
      hours: hourNum,
      minutes: minNum,
      weekday: weekdayMap[map.weekday] ?? now.getDay(),
    };
  } catch {
    return {
      dateKey: localDateKey(now),
      timeHHMM: `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`,
      hours: now.getHours(),
      minutes: now.getMinutes(),
      weekday: now.getDay(),
    };
  }
}

export function localDateKey(date: Date = new Date()): string {
  const offsetDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 10);
}

export function fromDateKey(dateKey: string): Date {
  if (!dateKey) return new Date();
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDays(dateKey: string, delta: number): string {
  const d = fromDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return localDateKey(d);
}

export function getWeekdayIndex(dateKey: string): number {
  return fromDateKey(dateKey).getDay(); // 0=Sun..6=Sat
}

export const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAY_FULL = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function formatDate(dateKey: string): string {
  if (!dateKey) return "";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(fromDateKey(dateKey));
}

export function formatDateFull(dateKey: string): string {
  if (!dateKey) return "";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(fromDateKey(dateKey));
}

export function formatTime(time?: string): string {
  if (!time) return "";
  const [hours, minutes] = time.split(":").map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return time;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(2026, 0, 1, hours, minutes));
}

export function timeToMinutes(time?: string): number | null {
  if (!time) return null;
  const [hours, minutes] = time.split(":").map(Number);
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  return hours * 60 + minutes;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export function getWeekDateKeys(anchorDateKey: string): string[] {
  const anchor = fromDateKey(anchorDateKey);
  const mondayOffset = (anchor.getDay() + 6) % 7;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return localDateKey(d);
  });
}

export function getLastNDays(endDateKey: string, count: number): string[] {
  return Array.from({ length: count }, (_, idx) => addDays(endDateKey, -(count - 1 - idx)));
}

export interface TimedEventLayout<T> {
  item: T;
  startMin: number;
  endMin: number;
  col: number;
  totalCols: number;
}

/**
 * Computes side-by-side columns for overlapping calendar blocks so concurrent
 * events never obscure each other.
 */
export function computeOverlapLayout<T extends { startTime?: string; endTime?: string; durationMinutes?: number }>(
  items: T[],
  dayStartMin = 360,
  dayEndMin = 1440
): TimedEventLayout<T>[] {
  const parsed = items
    .map((item) => {
      const s = timeToMinutes(item.startTime);
      if (s === null) return null;
      const eRaw = timeToMinutes(item.endTime);
      const dur = eRaw !== null && eRaw > s ? eRaw - s : Math.max(30, item.durationMinutes || 60);
      const startMin = Math.max(dayStartMin, Math.min(dayEndMin - 15, s));
      const endMin = Math.min(dayEndMin, Math.max(startMin + 20, s + dur));
      return { item, startMin, endMin };
    })
    .filter((x): x is { item: T; startMin: number; endMin: number } => Boolean(x))
    .sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

  const clusters: { item: T; startMin: number; endMin: number }[][] = [];
  let currentCluster: { item: T; startMin: number; endMin: number }[] = [];
  let clusterEnd = -1;

  for (const ev of parsed) {
    if (currentCluster.length === 0 || ev.startMin < clusterEnd) {
      currentCluster.push(ev);
      clusterEnd = Math.max(clusterEnd, ev.endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [ev];
      clusterEnd = ev.endMin;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const result: TimedEventLayout<T>[] = [];
  for (const cluster of clusters) {
    const colEnds: number[] = [];
    const assigned: { item: T; startMin: number; endMin: number; col: number }[] = [];

    for (const ev of cluster) {
      let placed = -1;
      for (let c = 0; c < colEnds.length; c++) {
        if (colEnds[c] <= ev.startMin) {
          placed = c;
          colEnds[c] = ev.endMin;
          break;
        }
      }
      if (placed === -1) {
        placed = colEnds.length;
        colEnds.push(ev.endMin);
      }
      assigned.push({ ...ev, col: placed });
    }
    const totalCols = Math.max(1, colEnds.length);
    for (const a of assigned) {
      result.push({ ...a, totalCols });
    }
  }
  return result;
}
