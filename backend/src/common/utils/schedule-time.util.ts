export const FORTALEZA_TIME_ZONE = 'America/Fortaleza';

export interface FortalezaDateTime {
  date: string;
  time: string;
}

export interface EffectiveScheduleStatus {
  status: string;
  isExpired: boolean;
  canCancel: boolean;
}

/**
 * Normalizes a HH:MM time string so hour and minute always have 2 digits (e.g. "8:00" -> "08:00").
 */
export function normalizeTime(time: string): string {
  const trimmed = (time || '').trim();
  const match = /^(\d{1,2}):(\d{1,2})$/.exec(trimmed);
  if (!match) return trimmed;
  const hour = match[1].padStart(2, '0');
  const minute = match[2].padStart(2, '0');
  return `${hour}:${minute}`;
}

/**
 * Returns the current YYYY-MM-DD date and HH:MM time in America/Fortaleza.
 */
export function getFortalezaNow(
  referenceDate: Date = new Date(),
): FortalezaDateTime {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: FORTALEZA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(referenceDate);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const rawHour =
    map.hour === '24' ? '00' : (map.hour || '00').padStart(2, '0');
  const minute = (map.minute || '00').padStart(2, '0');

  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${rawHour}:${minute}`,
  };
}

/**
 * Returns true if the appointment/slot date & time has already passed (or is right now) in America/Fortaleza.
 */
export function isSchedulePast(
  date: string,
  time: string,
  referenceDate: Date = new Date(),
): boolean {
  if (!date) return false;
  const now = getFortalezaNow(referenceDate);
  if (date < now.date) return true;
  if (date > now.date) return false;
  const normalizedTime = normalizeTime(time || '00:00');
  return normalizedTime <= now.time;
}

/**
 * Computes the effective display status, expiration flag, and whether cancellation is allowed.
 */
export function resolveScheduleEffectiveStatus(
  schedule: { status: string; date: string; time: string },
  referenceDate: Date = new Date(),
): EffectiveScheduleStatus {
  if (schedule.status === 'Cancelado') {
    return { status: 'Cancelado', isExpired: false, canCancel: false };
  }
  if (schedule.status === 'Realizado' || schedule.status === 'Concluído') {
    return { status: schedule.status, isExpired: false, canCancel: false };
  }
  if (schedule.status === 'Não compareceu') {
    return { status: 'Não compareceu', isExpired: false, canCancel: false };
  }
  if (isSchedulePast(schedule.date, schedule.time, referenceDate)) {
    return { status: 'Expirado', isExpired: true, canCancel: false };
  }
  return {
    status: schedule.status || 'Agendado',
    isExpired: false,
    canCancel: true,
  };
}

/**
 * Sorts active future schedules first (ascending by date/time), followed by past/closed ones (descending).
 */
export function compareSchedulesForDisplay(
  a: { date: string; time: string; canCancel: boolean },
  b: { date: string; time: string; canCancel: boolean },
): number {
  if (a.canCancel !== b.canCancel) {
    return a.canCancel ? -1 : 1;
  }

  const timeA = normalizeTime(a.time);
  const timeB = normalizeTime(b.time);

  if (a.canCancel) {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return timeA.localeCompare(timeB);
  }

  if (a.date !== b.date) return b.date.localeCompare(a.date);
  return timeB.localeCompare(timeA);
}
