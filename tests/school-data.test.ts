import { describe, expect, it } from "vitest";

import { toBsDateKey } from "../lib/bs-date";
import { getAvailableTeachers, getAttendanceRecord, getProxyAssignmentsForDate, getRoutineAvailableTeachers, canTeacherEditAssessment, canTeacherEditMarks, mergeCloudAttendanceRecords, mergeSchoolStates, parseSchoolState, type AttendanceRecord, type ProxyAssignment, type RoutineEntry, type SchoolState, type Teacher } from "../lib/school-data";

const teachers: Teacher[] = [
  { id: "t-1", fullName: "Asha Rai", subject: "Science", isAvailable: true, createdAt: "2026-08-26", updatedAt: "2026-08-26" },
  { id: "t-2", fullName: "Bikram Shah", subject: "English", isAvailable: true, createdAt: "2026-08-26", updatedAt: "2026-08-26" },
  { id: "t-3", fullName: "Chandra Lama", subject: "Art", isAvailable: false, createdAt: "2026-08-26", updatedAt: "2026-08-26" },
];

describe("school data rules", () => {
  it("matches Hamro Patro’s published B.S. reference for 27 August 2026", () => {
    expect(toBsDateKey(new Date(2026, 7, 27, 12))).toBe("2083-05-11");
  });

  it("keeps only valid top-level collections when reading local storage", () => {
    const parsed = parseSchoolState({ students: [{ id: "s-1" }], teachers: "not-a-list", attendanceRecords: null, proxyAssignments: [] });
    expect(parsed).toMatchObject({ students: [{ id: "s-1" }], teachers: [], attendanceRecords: [], proxyAssignments: [], routineEntries: [], examSubjects: [], examRecords: [], marksPermissions: [] });
    expect(parsed.schoolIdentity).toEqual({ name: "Shree Saraswati Secondary School", address: "Kanakai-2, Jamunabari, Jhapa" });
  });

  it("allows only the assigned teacher, class, subject, and term combination to edit marks", () => {
    const permissions = [{ id: "mp-1", teacherId: "t-1", classNumber: 3 as const, subjectId: "sub-science", term: "First Term" as const, createdAt: "2026-08-26T00:00:00.000Z", updatedAt: "2026-08-26T00:00:00.000Z" }];
    expect(canTeacherEditMarks(permissions, "t-1", 3, "First Term", "sub-science")).toBe(true);
    expect(canTeacherEditMarks(permissions, "t-1", 3, "Second Term", "sub-science")).toBe(false);
    expect(canTeacherEditMarks(permissions, "t-2", 3, "First Term", "sub-science")).toBe(false);
  });

  it("preserves continuous assessment records and checks subject-level assessment access", () => {
    const permission = { id: "ap-1", teacherId: "t-1", classNumber: 2 as const, subject: "गणित", term: "First Term" as const, createdAt: "2026-08-26T00:00:00.000Z", updatedAt: "2026-08-26T00:00:00.000Z" };
    expect(canTeacherEditAssessment([permission], "t-1", 2, "First Term", "गणित")).toBe(true);
    expect(canTeacherEditAssessment([permission], "t-1", 2, "Second Term", "गणित")).toBe(false);
    const parsed = parseSchoolState({ assessmentPermissions: [permission], continuousAssessments: [{ id: "a-1", studentId: "s-1", classNumber: 2, framework: "grades-1-3", term: "First Term", area: "गणित", indicator: "लिखित कार्य", rating: 3, phase: "regular", assessedDate: "2083-05-11", createdAt: "2026-08-26T00:00:00.000Z", updatedAt: "2026-08-26T00:00:00.000Z" }] });
    expect(parsed.continuousAssessments).toHaveLength(1);
    expect(parsed.assessmentPermissions).toEqual([permission]);
  });

  it("finds attendance by both class and date", () => {
    const record = { id: "a-1", classNumber: 4 as const, date: "2026-08-26", marks: {}, updatedAt: "2026-08-26" };
    expect(getAttendanceRecord([record], 4, "2026-08-26")).toEqual(record);
    expect(getAttendanceRecord([record], 5, "2026-08-26")).toBeUndefined();
  });

  it("offers only free teachers and never the absent teacher as proxy cover", () => {
    const assignments: ProxyAssignment[] = [
      { id: "p-1", date: "2026-08-26", classNumber: 3, period: "2", absentTeacherId: "t-3", coverTeacherId: "t-2", createdAt: "2026-08-26" },
    ];
    const eligible = getAvailableTeachers(teachers, assignments, "2026-08-26", "2", "t-1");
    expect(eligible).toEqual([]);
    expect(getAvailableTeachers(teachers, assignments, "2026-08-26", "3", "t-3").map((teacher) => teacher.id)).toEqual(["t-1", "t-2"]);
  });

  it("excludes teachers occupied by another class in the same routine period", () => {
    const routine: RoutineEntry[] = [
      { id: "routine-1", classNumber: 1, term: "Term 1", day: "All days", period: "2", subject: "Science", teacherIds: ["t-1"], createdAt: "2026-08-26", updatedAt: "2026-08-26" },
      { id: "routine-2", classNumber: 2, term: "Term 1", day: "All days", period: "2", subject: "English", teacherIds: ["t-2"], createdAt: "2026-08-26", updatedAt: "2026-08-26" },
    ];

    expect(getRoutineAvailableTeachers(teachers, [], routine, "2083-05-11", 1, "2", "t-1")).toEqual([]);
    expect(getRoutineAvailableTeachers(teachers, [], routine, "2083-05-11", 1, "3", "t-1").map((teacher) => teacher.id)).toEqual(["t-2"]);
  });

  it("returns the selected day’s proxy assignments in period and class order", () => {
    const assignments: ProxyAssignment[] = [
      { id: "p-1", date: "2083-05-11", classNumber: 4, period: "3", absentTeacherId: "t-1", coverTeacherId: "t-2", createdAt: "2083-05-11" },
      { id: "p-2", date: "2083-05-11", classNumber: 2, period: "1", absentTeacherId: "t-1", coverTeacherId: "t-2", createdAt: "2083-05-11" },
      { id: "p-3", date: "2083-05-12", classNumber: 1, period: "1", absentTeacherId: "t-1", coverTeacherId: "t-2", createdAt: "2083-05-12" },
    ];

    expect(getProxyAssignmentsForDate(assignments, "2083-05-11").map((assignment) => assignment.id)).toEqual(["p-2", "p-1"]);
  });

  it("uses the latest cloud attendance revision when syncing the same class and B.S. date", () => {
    const local: AttendanceRecord = { id: "local", classNumber: 3, date: "2083-05-11", marks: { "s-1": "present" }, updatedAt: "2026-08-26T10:00:00.000Z" };
    const cloud: AttendanceRecord = { id: "cloud", classNumber: 3, date: "2083-05-11", marks: { "s-1": "absent" }, updatedAt: "2026-08-26T10:05:00.000Z" };

    expect(mergeCloudAttendanceRecords([local], [cloud])).toEqual([cloud]);
    expect(mergeCloudAttendanceRecords([cloud], [local])).toEqual([cloud]);
  });

  it("merges different record updates from two devices without overwriting either change", () => {
    const local: SchoolState = {
      students: [{ id: "s-1", fullName: "Local student", classNumber: 3, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-08-27T09:00:00.000Z", updatedAt: "2026-08-27T09:00:00.000Z" }],
      teachers: [{ ...teachers[0], isAvailable: false, updatedAt: "2026-08-27T09:00:00.000Z" }],
      attendanceRecords: [],
      proxyAssignments: [],
      routineEntries: [],
      examSubjects: [],
      examRecords: [],
    };
    const cloud: SchoolState = {
      ...local,
      students: [],
      teachers: [{ ...teachers[0], subject: "Mathematics", updatedAt: "2026-08-27T09:05:00.000Z" }],
    };

    const merged = mergeSchoolStates(local, cloud);
    expect(merged.students.map((student) => student.id)).toEqual(["s-1"]);
    expect(merged.teachers[0]).toMatchObject({ subject: "Mathematics", isAvailable: true });
  });

  it("preserves a newly assigned teacher Gmail over the legacy B.S. seed timestamp", () => {
    const localTeacher: Teacher = {
      ...teachers[0],
      loginEmail: "teacher@example.com",
      accessRole: "attendance_teacher",
      updatedAt: "2026-08-28T08:00:00.000Z",
    };
    const legacyTeacher: Teacher = {
      ...teachers[0],
      updatedAt: "2083-05-11T00:00:00.000+05:45",
      createdAt: "2083-05-11T00:00:00.000+05:45",
    };
    const base: SchoolState = {
      students: [],
      teachers: [],
      attendanceRecords: [],
      proxyAssignments: [],
      routineEntries: [],
      examSubjects: [],
      examRecords: [],
    };

    const merged = mergeSchoolStates({ ...base, teachers: [localTeacher] }, { ...base, teachers: [legacyTeacher] });
    expect(merged.teachers[0]).toMatchObject({ loginEmail: "teacher@example.com", accessRole: "attendance_teacher" });
  });

  it("propagates a later cloud deletion without allowing an older record to return", () => {
    const local: SchoolState = {
      students: [{ id: "s-1", fullName: "Student", classNumber: 1, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-08-27T09:00:00.000Z", updatedAt: "2026-08-27T09:00:00.000Z" }],
      teachers: [],
      attendanceRecords: [],
      proxyAssignments: [],
      routineEntries: [],
      examSubjects: [],
      examRecords: [],
    };
    const cloud: SchoolState = {
      ...local,
      syncTombstones: [{ entityType: "student", recordId: "s-1", deletedAt: "2026-08-27T09:01:00.000Z" }],
    };

    expect(mergeSchoolStates(local, cloud).students).toEqual([]);
  });

  it("uses a remotely updated routine when deciding which proxy teachers are free", () => {
    const local: SchoolState = {
      students: [],
      teachers: teachers.slice(0, 2),
      attendanceRecords: [],
      proxyAssignments: [],
      routineEntries: [
        { id: "routine-1", classNumber: 1, term: "Term 1", day: "All days", period: "2", subject: "Science", teacherIds: ["t-1"], createdAt: "2026-08-27T09:00:00.000Z", updatedAt: "2026-08-27T09:00:00.000Z" },
        { id: "routine-2", classNumber: 2, term: "Term 1", day: "All days", period: "2", subject: "English", teacherIds: ["t-2"], createdAt: "2026-08-27T09:00:00.000Z", updatedAt: "2026-08-27T09:00:00.000Z" },
      ],
      examSubjects: [],
      examRecords: [],
    };
    const cloud: SchoolState = {
      ...local,
      routineEntries: [
        local.routineEntries[1],
        { ...local.routineEntries[1], teacherIds: [], updatedAt: "2026-08-27T09:05:00.000Z" },
      ],
    };

    const merged = mergeSchoolStates(local, cloud);
    expect(getRoutineAvailableTeachers(merged.teachers, [], merged.routineEntries, "2083-05-11", 1, "2", "t-1").map((teacher) => teacher.id)).toEqual(["t-2"]);
  });
});
