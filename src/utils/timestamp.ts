/**
 * Safely converts Firestore Timestamps, serialized { seconds, nanoseconds } objects,
 * Date instances, numeric epoch timestamps, or strings into an ISO-8601 string.
 */
export function toIsoTimestampString(value: unknown): string {
  if (!value) return '';
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    try {
      return new Date(value).toISOString();
    } catch {
      return '';
    }
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  }
  if (typeof value === 'object') {
    const obj = value as {
      toDate?: () => Date;
      toMillis?: () => number;
      seconds?: number;
      nanoseconds?: number;
      _seconds?: number;
      _nanoseconds?: number;
    };
    if (typeof obj.toDate === 'function') {
      try {
        const d = obj.toDate();
        return d instanceof Date && !Number.isNaN(d.getTime()) ? d.toISOString() : '';
      } catch {
        return '';
      }
    }
    if (typeof obj.toMillis === 'function') {
      try {
        const ms = obj.toMillis();
        return Number.isFinite(ms) ? new Date(ms).toISOString() : '';
      } catch {
        return '';
      }
    }
    const secs = typeof obj.seconds === 'number' ? obj.seconds : obj._seconds;
    const nanos = typeof obj.nanoseconds === 'number' ? obj.nanoseconds : obj._nanoseconds ?? 0;
    if (typeof secs === 'number' && Number.isFinite(secs)) {
      const ms = secs * 1000 + Math.floor((Number.isFinite(nanos) ? nanos : 0) / 1e6);
      try {
        return new Date(ms).toISOString();
      } catch {
        return '';
      }
    }
  }
  return '';
}

/**
 * Safely normalizes any timestamp-like value to a comparable millisecond epoch.
 * Returns 0 when absent or unparseable.
 */
export function toTimestampMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const iso = toIsoTimestampString(value);
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Comparator for sorting records by timestamp-like fields safely without throwing
 * when Firestore returns Timestamp objects instead of strings.
 */
export function compareTimestampsDesc(a: unknown, b: unknown): number {
  const aIso = toIsoTimestampString(a);
  const bIso = toIsoTimestampString(b);
  const aMs = aIso ? Date.parse(aIso) : NaN;
  const bMs = bIso ? Date.parse(bIso) : NaN;
  if (!Number.isNaN(aMs) && !Number.isNaN(bMs)) {
    return bMs - aMs;
  }
  return bIso.localeCompare(aIso);
}

export function compareStringsAsc(a: unknown, b: unknown, numeric = false): number {
  const aStr = typeof a === 'string' ? a : a == null ? '' : String(a);
  const bStr = typeof b === 'string' ? b : b == null ? '' : String(b);
  return aStr.localeCompare(bStr, undefined, numeric ? { numeric: true } : undefined);
}
