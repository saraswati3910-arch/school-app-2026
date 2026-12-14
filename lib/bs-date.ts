import NepaliDate from "nepali-date-converter";

/**
 * Convert a Gregorian JavaScript date into a Hamro Patro-aligned B.S. key.
 * Keys use Latin digits so staff can type and compare them consistently.
 */
export function toBsDateKey(date: Date) {
  return new NepaliDate(date).format("YYYY-MM-DD");
}

export function getCurrentBsDateKey() {
  return toBsDateKey(new Date());
}

export function getCurrentBsDateLabel() {
  return new NepaliDate(new Date()).format("ddd, DD MMMM YYYY");
}

export function isBsDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}
