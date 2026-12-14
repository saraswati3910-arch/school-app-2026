import type { ActivityEntry, AttendanceRecord, PromotionRecord, SchoolClass, SchoolState, Student } from "./school-data";

const normalize = (value: string) => value.trim().toLocaleLowerCase();

export function findPotentialStudentDuplicates(
  students: Student[],
  input: Pick<Student, "fullName" | "classNumber" | "dateOfBirth" | "guardianPhone">,
  excludedStudentId?: string,
) {
  const name = normalize(input.fullName);
  const phone = normalize(input.guardianPhone);
  return students.filter((student) => {
    if (student.id === excludedStudentId || student.isActive === false || student.classNumber !== input.classNumber) return false;
    const sameNameAndBirthDate = normalize(student.fullName) === name && student.dateOfBirth === input.dateOfBirth;
    const sameGuardianPhone = phone.length >= 7 && normalize(student.guardianPhone) === phone;
    return sameNameAndBirthDate || sameGuardianPhone;
  });
}

export function buildMonthlyAttendanceSummary(students: Student[], records: AttendanceRecord[], monthPrefix: string) {
  return students
    .filter((student) => student.isActive !== false)
    .map((student) => {
      const marks = records
        .filter((record) => record.date.startsWith(monthPrefix))
        .map((record) => record.marks[student.id])
        .filter((mark): mark is "present" | "absent" | "late" => Boolean(mark));
      const present = marks.filter((mark) => mark === "present").length;
      const absent = marks.filter((mark) => mark === "absent").length;
      const late = marks.filter((mark) => mark === "late").length;
      const total = marks.length;
      return {
        studentId: student.id,
        fullName: student.fullName,
        classNumber: student.classNumber,
        guardianPhone: student.guardianPhone,
        present,
        absent,
        late,
        total,
        rate: total ? Math.round((present / total) * 100) : null,
      };
    })
    .sort((left, right) => left.classNumber - right.classNumber || left.fullName.localeCompare(right.fullName));
}

export function promoteSchoolState(
  previous: SchoolState,
  input: { fromYear: string; toYear: string; retainedStudentIds?: string[]; actorEmail?: string; now: string; makeId: (prefix: string) => string },
) {
  const retained = new Set(input.retainedStudentIds ?? []);
  const promotedStudentIds: string[] = [];
  const retainedStudentIds: string[] = [];
  const graduatingStudentIds: string[] = [];
  const students = previous.students.map((student) => {
    if (student.isActive === false) return student;
    if (retained.has(student.id)) {
      retainedStudentIds.push(student.id);
      return student;
    }
    if (student.classNumber === 10) {
      graduatingStudentIds.push(student.id);
      return { ...student, isActive: false, notes: [student.notes, `Graduated in ${input.fromYear}`].filter(Boolean).join(" · "), updatedAt: input.now };
    }
    promotedStudentIds.push(student.id);
    return { ...student, classNumber: (student.classNumber + 1) as SchoolClass, updatedAt: input.now };
  });
  const record: PromotionRecord = {
    id: input.makeId("promotion"),
    fromYear: input.fromYear,
    toYear: input.toYear,
    promotedStudentIds,
    retainedStudentIds,
    graduatingStudentIds,
    createdAt: input.now,
    updatedAt: input.now,
  };
  const activity: ActivityEntry = {
    id: input.makeId("activity"),
    category: "academic-year",
    message: `${promotedStudentIds.length} students promoted to ${input.toYear}; ${graduatingStudentIds.length} Class 10 students archived as graduated.`,
    actorEmail: input.actorEmail,
    createdAt: input.now,
    updatedAt: input.now,
  };
  return {
    ...previous,
    students,
    academicYear: input.toYear,
    promotionHistory: [record, ...(previous.promotionHistory ?? [])].slice(0, 100),
    activityEntries: [activity, ...(previous.activityEntries ?? [])].slice(0, 500),
  };
}
