export type ISODate = string;

const datePattern = /^(\d{4})-(\d{2})-(\d{2})$/;

export const parseISODate = (date: string): Date => {
  const match = date.match(datePattern);
  if (!match) throw new Error(`Invalid ISO date: ${date}`);
  const [, year, month, day] = match;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
};

export const toISODate = (date: Date): ISODate => date.toISOString().slice(0, 10) as ISODate;

export const todayISO = (): ISODate => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Vancouver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "01";
  return `${get("year")}-${get("month")}-${get("day")}` as ISODate;
};

export const addDays = (date: string, days: number): ISODate => {
  const parsed = parseISODate(date);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return toISODate(parsed);
};

export const addMonths = (date: string, months: number): ISODate => {
  const parsed = parseISODate(date);
  const day = parsed.getUTCDate();
  parsed.setUTCDate(1);
  parsed.setUTCMonth(parsed.getUTCMonth() + months);
  const max = daysInMonth(parsed.getUTCFullYear(), parsed.getUTCMonth() + 1);
  parsed.setUTCDate(Math.min(day, max));
  return toISODate(parsed);
};

export const compareDates = (a: string, b: string): number => parseISODate(a).getTime() - parseISODate(b).getTime();

export const daysBetween = (start: string, end: string): number => {
  const ms = parseISODate(end).getTime() - parseISODate(start).getTime();
  return Math.round(ms / 86_400_000);
};

export const eachDate = (start: string, endInclusive: string): ISODate[] => {
  if (compareDates(start, endInclusive) > 0) return [];
  const dates: ISODate[] = [];
  for (let current = start as ISODate; compareDates(current, endInclusive) <= 0; current = addDays(current, 1)) {
    dates.push(current);
  }
  return dates;
};

export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

export const dateParts = (date: string) => {
  const parsed = parseISODate(date);
  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth() + 1,
    day: parsed.getUTCDate()
  };
};

export const nextRegularPayday = (date: string, paydays: [number, number]): ISODate => {
  const { year, month, day } = dateParts(date);
  const sorted = [...paydays].sort((a, b) => a - b);
  const nextDay = sorted.find((payday) => payday > day);
  if (nextDay) {
    return `${year}-${String(month).padStart(2, "0")}-${String(nextDay).padStart(2, "0")}` as ISODate;
  }
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-${String(sorted[0]).padStart(2, "0")}` as ISODate;
};

export const currentPayPeriod = (date: string, paydays: [number, number]) => {
  const { year, month, day } = dateParts(date);
  const sorted = [...paydays].sort((a, b) => a - b);
  const startDay = day < sorted[1] ? sorted[0] : sorted[1];
  const start = `${year}-${String(month).padStart(2, "0")}-${String(startDay).padStart(2, "0")}` as ISODate;
  const next = nextRegularPayday(start, paydays);
  return { start, nextPayday: next, end: addDays(next, -1) };
};
