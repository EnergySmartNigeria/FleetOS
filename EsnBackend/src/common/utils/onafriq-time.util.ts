/**
 * Shared timezone conversion & timestamp parsing utilities for Onafriq transactions.
 *
 * Onafriq sends transaction timestamps in fixed UTC-5 year-round (no DST shift)
 * and provides `transactionTime` (12-hour clock without AM/PM) alongside
 * `transactionTimeHH24` (24-hour clock). FleetOS stores transactionDate and
 * transactionTime in Nigeria local time (WAT, UTC+1) using 24-hour HH:mm:ss.
 */

const MONTH_MAP: Record<string, number> = {
  JAN: 0,
  FEB: 1,
  MAR: 2,
  APR: 3,
  MAY: 4,
  JUN: 5,
  JUL: 6,
  AUG: 7,
  SEP: 8,
  OCT: 9,
  NOV: 10,
  DEC: 11,
};

const ONAFRIQ_UTC_OFFSET_HOURS = -5;
const WAT_UTC_OFFSET_HOURS = 1;
const ONAFRIQ_TO_WAT_OFFSET_MS = (WAT_UTC_OFFSET_HOURS - ONAFRIQ_UTC_OFFSET_HOURS) * 3600_000;
const ONAFRIQ_TO_UTC_OFFSET_MS = -ONAFRIQ_UTC_OFFSET_HOURS * 3600_000;
const WAT_TO_UTC_OFFSET_MS = -WAT_UTC_OFFSET_HOURS * 3600_000;

export interface WatTransactionDateTime {
  transactionDate: string; // YYYY-MM-DD in WAT (UTC+1)
  transactionTime: string; // HH:mm:ss in WAT (UTC+1, 24-hour)
  utcDate: Date;           // Exact UTC instant
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseDateParts(rawDate?: string | Date | null): { year: number; monthIdx: number; day: number } | null {
  if (!rawDate) return null;

  if (rawDate instanceof Date) {
    if (isNaN(rawDate.getTime())) return null;
    return {
      year: rawDate.getFullYear(),
      monthIdx: rawDate.getMonth(),
      day: rawDate.getDate(),
    };
  }

  const trimmed = String(rawDate).trim();
  if (!trimmed) return null;

  // YYYY-MM-DD (or YYYY-MM-DDTHH:mm:ss...)
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const monthIdx = parseInt(isoMatch[2], 10) - 1;
    const day = parseInt(isoMatch[3], 10);
    if (monthIdx >= 0 && monthIdx <= 11 && day >= 1 && day <= 31) {
      return { year, monthIdx, day };
    }
  }

  // DD-MMM-YYYY (Onafriq format, e.g. "07-DEC-2026")
  const dmyAlphaMatch = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(trimmed);
  if (dmyAlphaMatch) {
    const day = parseInt(dmyAlphaMatch[1], 10);
    const monthIdx = MONTH_MAP[dmyAlphaMatch[2].toUpperCase()];
    const year = parseInt(dmyAlphaMatch[3], 10);
    if (monthIdx !== undefined && day >= 1 && day <= 31) {
      return { year, monthIdx, day };
    }
  }

  return null;
}

function parseTimeParts(rawTime?: string | null): { hours: number; minutes: number; seconds: number } | null {
  if (!rawTime) return null;
  let cleaned = String(rawTime).trim();
  if (!cleaned) return null;

  const ampmMatch = /\s*(AM|PM)$/i.exec(cleaned);
  const ampm = ampmMatch ? ampmMatch[1].toUpperCase() : null;
  if (ampmMatch) {
    cleaned = cleaned.slice(0, ampmMatch.index).trim();
  }

  let hours: number;
  let minutes: number;
  let seconds = 0;

  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    if (parts.length < 2) return null;
    hours = parseInt(parts[0], 10);
    minutes = parseInt(parts[1], 10);
    seconds = parts[2] !== undefined ? parseInt(parts[2], 10) : 0;
  } else if (/^\d{4,6}$/.test(cleaned)) {
    hours = parseInt(cleaned.slice(0, 2), 10);
    minutes = parseInt(cleaned.slice(2, 4), 10);
    seconds = cleaned.length >= 6 ? parseInt(cleaned.slice(4, 6), 10) : 0;
  } else {
    return null;
  }

  if ([hours, minutes, seconds].some((n) => Number.isNaN(n))) return null;

  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
    return null;
  }

  return { hours, minutes, seconds };
}

/**
 * Convert an Onafriq transaction date & time (fixed UTC-5) to Nigeria WAT (UTC+1).
 * Always prefers `rawTimeHH24` over the ambiguous 12-hour `rawTimeFallback`.
 */
export function convertOnafriqToWat(
  rawDate?: string | Date | null,
  rawTimeHH24?: string | null,
  rawTimeFallback?: string | null,
): WatTransactionDateTime | null {
  const dateParts = parseDateParts(rawDate);
  if (!dateParts) return null;

  const timeParts = parseTimeParts(rawTimeHH24) || parseTimeParts(rawTimeFallback);
  if (!timeParts) {
    return {
      transactionDate: `${dateParts.year}-${pad2(dateParts.monthIdx + 1)}-${pad2(dateParts.day)}`,
      transactionTime: '00:00:00',
      utcDate: new Date(Date.UTC(dateParts.year, dateParts.monthIdx, dateParts.day, 0, 0, 0) + ONAFRIQ_TO_UTC_OFFSET_MS),
    };
  }

  const onafriqNaiveMs = Date.UTC(
    dateParts.year,
    dateParts.monthIdx,
    dateParts.day,
    timeParts.hours,
    timeParts.minutes,
    timeParts.seconds,
  );
  const watShifted = new Date(onafriqNaiveMs + ONAFRIQ_TO_WAT_OFFSET_MS);
  const utcDate = new Date(onafriqNaiveMs + ONAFRIQ_TO_UTC_OFFSET_MS);

  return {
    transactionDate: `${watShifted.getUTCFullYear()}-${pad2(watShifted.getUTCMonth() + 1)}-${pad2(watShifted.getUTCDate())}`,
    transactionTime: `${pad2(watShifted.getUTCHours())}:${pad2(watShifted.getUTCMinutes())}:${pad2(watShifted.getUTCSeconds())}`,
    utcDate,
  };
}

/**
 * Parse a stored FleetOS `transactionDate` + `transactionTime` (WAT, UTC+1) into an exact UTC Date.
 */
export function parseWatTimestamp(
  transactionDate?: string | Date | null,
  transactionTime?: string | null,
  fallbackCreatedAt?: string | Date | null,
): Date {
  const dateParts = parseDateParts(transactionDate);
  if (dateParts) {
    const timeParts = parseTimeParts(transactionTime);
    if (timeParts) {
      const watMs = Date.UTC(
        dateParts.year,
        dateParts.monthIdx,
        dateParts.day,
        timeParts.hours,
        timeParts.minutes,
        timeParts.seconds,
      );
      return new Date(watMs + WAT_TO_UTC_OFFSET_MS);
    }
  }

  if (fallbackCreatedAt) {
    const d = new Date(fallbackCreatedAt);
    if (!isNaN(d.getTime())) return d;
  }

  return new Date();
}
