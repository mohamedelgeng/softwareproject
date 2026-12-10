import { BadRequestException } from '@nestjs/common';

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function partsAt(date: Date, timeZone: string): number[] {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return [
    Number(values.year),
    Number(values.month),
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
    Number(values.second),
  ];
}

/**
 * GEN-06: the wall-clock time of a UTC instant at an airport, as `YYYY-MM-DDTHH:mm`
 * (the same format moderators use when entering flight times).
 */
export function utcToLocalDateTime(date: Date, timeZone: string): string {
  const [year, month, day, hour, minute] = partsAt(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
}

export function localDateTimeToUtc(value: string, timeZone: string): Date {
  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) {
    throw new BadRequestException('Date-time must use local YYYY-MM-DDTHH:mm format.');
  }
  const target = match.slice(1).map(Number);
  const [year, month, day, hour, minute] = target;
  const wallClock = Date.UTC(year, month - 1, day, hour, minute);
  const calendarCheck = new Date(wallClock);
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59
  ) {
    throw new BadRequestException('Date-time is not a valid calendar time.');
  }

  try {
    let candidate = wallClock;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const [localYear, localMonth, localDay, localHour, localMinute, localSecond] =
        partsAt(new Date(candidate), timeZone);
      const represented = Date.UTC(
        localYear,
        localMonth - 1,
        localDay,
        localHour,
        localMinute,
        localSecond,
      );
      const offset = represented - candidate;
      const next = wallClock - offset;
      if (next === candidate) break;
      candidate = next;
    }
    const converted = new Date(candidate);
    const actual = partsAt(converted, timeZone);
    if (
      actual[0] !== year || actual[1] !== month || actual[2] !== day ||
      actual[3] !== hour || actual[4] !== minute || actual[5] !== 0
    ) {
      throw new BadRequestException('Local time does not exist in the airport time zone.');
    }
    return converted;
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException('Airport time zone is invalid.');
  }
}
