declare module "nepali-date-converter" {
  type NepaliDateParts = {
    year: number;
    month: number;
    date: number;
    day: number;
  };

  export default class NepaliDate {
    constructor();
    constructor(value: string | number | Date);
    constructor(year: number, monthIndex: number, date: number);
    format(pattern: string, language?: "np" | "en"): string;
    getBS(): NepaliDateParts;
    getAD(): NepaliDateParts;
    toJsDate(): Date;
    static now(): NepaliDate;
    static fromAD(date: Date): NepaliDate;
  }
}
