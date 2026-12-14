import { CLASS_NUMBERS, type AttendanceRecord, type SchoolClass, type Student } from "./school-data";

export type ClassAttendanceSummary = {
  classNumber: SchoolClass;
  rosterSize: number;
  recorded: boolean;
  present: number;
  absent: number;
  late: number;
  rate: number | null;
};

export type StudentAttendanceFollowUp = {
  studentId: string;
  fullName: string;
  classNumber: SchoolClass;
  absent: number;
  late: number;
};

export function getDailyClassAttendanceSummaries(
  students: Student[],
  records: AttendanceRecord[],
  date: string,
): ClassAttendanceSummary[] {
  return CLASS_NUMBERS.map((classNumber) => {
    const roster = students.filter((student) => student.classNumber === classNumber);
    const record = records.find((item) => item.classNumber === classNumber && item.date === date);
    const counts = roster.reduce(
      (total, student) => {
        const status = record?.marks[student.id];
        if (status === "present") total.present += 1;
        if (status === "absent") total.absent += 1;
        if (status === "late") total.late += 1;
        return total;
      },
      { present: 0, absent: 0, late: 0 },
    );
    const marked = counts.present + counts.absent + counts.late;

    return {
      classNumber,
      rosterSize: roster.length,
      recorded: Boolean(record),
      ...counts,
      rate: roster.length && record ? Math.round((counts.present / roster.length) * 100) : null,
    };
  });
}

export function getAttendanceTotals(records: AttendanceRecord[], students: Student[], date: string) {
  const summaries = getDailyClassAttendanceSummaries(students, records, date);
  return summaries.reduce(
    (total, summary) => ({
      present: total.present + summary.present,
      absent: total.absent + summary.absent,
      late: total.late + summary.late,
      recordedClasses: total.recordedClasses + Number(summary.recorded),
    }),
    { present: 0, absent: 0, late: 0, recordedClasses: 0 },
  );
}

export function getStudentsNeedingFollowUp(
  students: Student[],
  records: AttendanceRecord[],
  limit = 4,
): StudentAttendanceFollowUp[] {
  const totals = new Map<string, { absent: number; late: number }>();
  records.forEach((record) => {
    Object.entries(record.marks).forEach(([studentId, status]) => {
      if (status !== "absent" && status !== "late") return;
      const current = totals.get(studentId) ?? { absent: 0, late: 0 };
      if (status === "absent") current.absent += 1;
      if (status === "late") current.late += 1;
      totals.set(studentId, current);
    });
  });

  return students
    .map((student) => ({
      studentId: student.id,
      fullName: student.fullName,
      classNumber: student.classNumber,
      ...(totals.get(student.id) ?? { absent: 0, late: 0 }),
    }))
    .filter((student) => student.absent || student.late)
    .sort((left, right) => right.absent - left.absent || right.late - left.late || left.fullName.localeCompare(right.fullName))
    .slice(0, limit);
}
