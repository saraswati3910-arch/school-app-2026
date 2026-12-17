import { describe, expect, it } from "vitest";
import { projectClassTeacherState, projectGuardianState, projectSharedGuardianState } from "../server/_core/guardian-projection";
import { EMPTY_SCHOOL_STATE, type SchoolState } from "../lib/school-data";

const timestamp = "2026-12-15T00:00:00.000Z";

describe("guardian school-state privacy projection", () => {
  it("returns only the linked student's records and removes cross-student metadata", () => {
    const state: SchoolState = {
      ...EMPTY_SCHOOL_STATE,
      students: [
        { id: "student-a", fullName: "Student A", classNumber: 4, dateOfBirth: "2078-01-01", parentNames: "Parent A", guardianName: "Guardian A", guardianPhone: "9800000001", createdAt: timestamp, updatedAt: timestamp },
        { id: "student-b", fullName: "Student B", classNumber: 4, dateOfBirth: "2078-02-02", parentNames: "Parent B", guardianName: "Guardian B", guardianPhone: "9800000002", createdAt: timestamp, updatedAt: timestamp },
      ],
      teachers: [
        { id: "teacher-4", fullName: "Teacher 4", subject: "Science", homeClass: 4, loginEmail: "teacher4@example.com", accessRole: "class_teacher", notes: "private staff note", isAvailable: true, createdAt: timestamp, updatedAt: timestamp },
        { id: "teacher-5", fullName: "Teacher 5", subject: "Math", homeClass: 5, loginEmail: "teacher5@example.com", accessRole: "viewer", notes: "another private note", isAvailable: true, createdAt: timestamp, updatedAt: timestamp },
      ],
      routineEntries: [
        { id: "routine-4", classNumber: 4, term: "2083", day: "Sunday", period: "1", subject: "Science", teacherIds: ["teacher-4"], createdAt: timestamp, updatedAt: timestamp },
        { id: "routine-5", classNumber: 5, term: "2083", day: "Sunday", period: "1", subject: "Math", teacherIds: ["teacher-5"], createdAt: timestamp, updatedAt: timestamp },
      ],
      attendanceRecords: [
        {
          id: "attendance-4", date: "2026-12-15", classNumber: 4,
          marks: { "student-a": "present", "student-b": "absent" },
          absenceReasons: { "student-b": "Private reason" },
          proxyAssignments: [{ id: "proxy-nested", date: "2026-12-15", classNumber: 4, period: "1", absentTeacherId: "teacher-4", coverTeacherId: "teacher-5", createdAt: timestamp }],
          updatedAt: timestamp,
        },
        { id: "attendance-5", date: "2026-12-15", classNumber: 5, marks: {}, updatedAt: timestamp },
      ],
      proxyAssignments: [
        { id: "proxy-4", date: "2026-12-15", classNumber: 4, period: "1", absentTeacherId: "teacher-4", coverTeacherId: "teacher-5", createdAt: timestamp },
        { id: "proxy-5", date: "2026-12-15", classNumber: 5, period: "1", absentTeacherId: "teacher-5", coverTeacherId: "teacher-4", createdAt: timestamp },
      ],
      continuousAssessments: [
        { id: "assessment-a", studentId: "student-a", classNumber: 4, framework: "grades-4-5", area: "Science", indicator: "Participation", rating: 3, phase: "regular", assessedDate: timestamp, createdAt: timestamp, updatedAt: timestamp },
        { id: "assessment-b", studentId: "student-b", classNumber: 4, framework: "grades-4-5", area: "Science", indicator: "Participation", rating: 4, phase: "regular", assessedDate: timestamp, createdAt: timestamp, updatedAt: timestamp },
      ],
      promotionHistory: [
        { id: "promotion-1", fromYear: "2082", toYear: "2083", promotedStudentIds: ["student-a", "student-b"], retainedStudentIds: [], graduatingStudentIds: [], createdAt: timestamp, updatedAt: timestamp },
        { id: "promotion-2", fromYear: "2081", toYear: "2082", promotedStudentIds: ["student-b"], retainedStudentIds: [], graduatingStudentIds: [], createdAt: timestamp, updatedAt: timestamp },
      ],
      syncTombstones: [{ entityType: "student", recordId: "student-b", deletedAt: timestamp }],
    };

    const result = projectGuardianState(state, "student-a");

    expect(result.students.map((item) => item.id)).toEqual(["student-a"]);
    expect(result.teachers.map((item) => item.id)).toEqual(["teacher-4", "teacher-5"]);
    expect(result.teachers.every((item) => !item.loginEmail && !item.accessRole && !item.notes)).toBe(true);
    expect(result.attendanceRecords).toHaveLength(1);
    expect(result.attendanceRecords[0]?.marks).toEqual({ "student-a": "present" });
    expect(result.attendanceRecords[0]?.absenceReasons).toBeUndefined();
    expect(result.attendanceRecords[0]?.proxyAssignments).toBeUndefined();
    expect(result.routineEntries.map((item) => item.id)).toEqual(["routine-4"]);
    expect(result.proxyAssignments.map((item) => item.id)).toEqual(["proxy-4"]);
    expect(result.continuousAssessments?.map((item) => item.id)).toEqual(["assessment-a"]);
    expect(result.promotionHistory).toHaveLength(1);
    expect(result.promotionHistory?.[0]?.promotedStudentIds).toEqual(["student-a"]);
    expect(result.syncTombstones).toEqual([]);
    expect(result.examRecords).toEqual([]);
    expect(result.activityEntries).toEqual([]);
  });

  it("returns an empty student view when the account is not linked to an active record", () => {
    const result = projectGuardianState(EMPTY_SCHOOL_STATE, "unknown-student");
    expect(result.students).toEqual([]);
    expect(result.attendanceRecords).toEqual([]);
    expect(result.continuousAssessments).toEqual([]);
  });
 
  it("keeps school-wide shared guardian accounts away from student-specific records", () => {
    const state: SchoolState = {
      ...EMPTY_SCHOOL_STATE,
      students: [
        { id: "student-a", fullName: "Student A", classNumber: 4, dateOfBirth: "2078-01-01", parentNames: "Parent A", guardianName: "Guardian A", guardianPhone: "9800000001", createdAt: timestamp, updatedAt: timestamp },
      ],
      teachers: [
        { id: "teacher-4", fullName: "Teacher 4", subject: "Science", loginEmail: "teacher@example.com", accessRole: "viewer", notes: "private note", isAvailable: true, createdAt: timestamp, updatedAt: timestamp },
      ],
      attendanceRecords: [
        { id: "attendance-4", date: "2026-12-15", classNumber: 4, marks: { "student-a": "present" }, updatedAt: timestamp },
      ],
      proxyAssignments: [
        { id: "proxy-4", date: "2026-12-15", classNumber: 4, period: "1", absentTeacherId: "teacher-4", coverTeacherId: "teacher-4", createdAt: timestamp },
      ],
      continuousAssessments: [
        { id: "assessment-a", studentId: "student-a", classNumber: 4, framework: "grades-4-5", area: "Science", indicator: "Participation", rating: 3, phase: "regular", assessedDate: timestamp, createdAt: timestamp, updatedAt: timestamp },
      ],
      promotionHistory: [
        { id: "promotion-1", fromYear: "2082", toYear: "2083", promotedStudentIds: ["student-a"], retainedStudentIds: [], graduatingStudentIds: [], createdAt: timestamp, updatedAt: timestamp },
      ],
      syncTombstones: [{ entityType: "student", recordId: "student-a", deletedAt: timestamp }],
    };

    const result = projectSharedGuardianState(state);

    expect(result.students).toEqual([]);
    expect(result.attendanceRecords).toEqual([]);
    expect(result.proxyAssignments).toEqual([]);
    expect(result.continuousAssessments).toEqual([]);
    expect(result.promotionHistory).toEqual([]);
    expect(result.syncTombstones).toEqual([]);
    expect(result.teachers[0]?.loginEmail).toBeUndefined();
    expect(result.teachers[0]?.accessRole).toBeUndefined();
    expect(result.teachers[0]?.notes).toBeUndefined();
  });
});


describe("class teacher home-class projection", () => {
  it("returns all student details, staff timetable, and all-class attendance while scoping academic records", () => {
    const state: SchoolState = {
      ...EMPTY_SCHOOL_STATE,
      students: [
        { id: "student-a", fullName: "Student A", classNumber: 4, dateOfBirth: "2078-01-01", parentNames: "Parent A", guardianName: "Guardian A", guardianPhone: "9800000001", createdAt: timestamp, updatedAt: timestamp },
        { id: "student-b", fullName: "Student B", classNumber: 5, dateOfBirth: "2078-02-02", parentNames: "Parent B", guardianName: "Guardian B", guardianPhone: "9800000002", createdAt: timestamp, updatedAt: timestamp },
      ],
      teachers: [
        { id: "teacher-4", fullName: "Teacher 4", subject: "Science", homeClass: 4, loginEmail: "teacher4@example.com", accessRole: "attendance_class_teacher", notes: "private", isAvailable: true, createdAt: timestamp, updatedAt: timestamp },
        { id: "teacher-5", fullName: "Teacher 5", subject: "Math", homeClass: 5, isAvailable: true, createdAt: timestamp, updatedAt: timestamp },
      ],
      routineEntries: [
        { id: "routine-4", classNumber: 4, term: "2083", day: "Sunday", period: "1", subject: "Science", teacherIds: ["teacher-4"], createdAt: timestamp, updatedAt: timestamp },
        { id: "routine-5", classNumber: 5, term: "2083", day: "Sunday", period: "1", subject: "Math", teacherIds: ["teacher-5"], createdAt: timestamp, updatedAt: timestamp },
      ],
      attendanceRecords: [
        { id: "attendance-4", date: "2026-12-15", classNumber: 4, marks: { "student-a": "present" }, updatedAt: timestamp },
        { id: "attendance-5", date: "2026-12-15", classNumber: 5, marks: { "student-b": "absent" }, updatedAt: timestamp },
      ],
      examSubjects: [
        { id: "subject-4", classNumber: 4, name: "Science", fullMarks: 100, passMarks: 35, createdAt: timestamp, updatedAt: timestamp },
        { id: "subject-5", classNumber: 5, name: "Math", fullMarks: 100, passMarks: 35, createdAt: timestamp, updatedAt: timestamp },
      ],
      examRecords: [
        { id: "exam-4", studentId: "student-a", classNumber: 4, term: "First Term", marks: { "subject-4": 80 }, updatedAt: timestamp },
        { id: "exam-5", studentId: "student-b", classNumber: 5, term: "First Term", marks: { "subject-5": 90 }, updatedAt: timestamp },
      ],
      continuousAssessments: [
        { id: "assessment-a", studentId: "student-a", classNumber: 4, framework: "grades-4-5", area: "Science", indicator: "Participation", rating: 3, phase: "regular", assessedDate: timestamp, createdAt: timestamp, updatedAt: timestamp },
        { id: "assessment-b", studentId: "student-b", classNumber: 5, framework: "grades-4-5", area: "Math", indicator: "Participation", rating: 4, phase: "regular", assessedDate: timestamp, createdAt: timestamp, updatedAt: timestamp },
      ],
    };

    const result = projectClassTeacherState(state, "teacher-4", 4);

    expect(result.students.map((student) => student.id)).toEqual(["student-a", "student-b"]);
    expect(result.teachers.map((teacher) => teacher.id)).toEqual(["teacher-4", "teacher-5"]);
    expect(result.teachers[0]?.loginEmail).toBeUndefined();
    expect(result.teachers[0]?.accessRole).toBeUndefined();
    expect(result.teachers[0]?.notes).toBeUndefined();
    expect(result.attendanceRecords.map((record) => record.id)).toEqual(["attendance-4", "attendance-5"]);
    expect(result.attendanceRecords[1]?.marks).toEqual({ "student-b": "absent" });
    expect(result.examSubjects.map((subject) => subject.id)).toEqual(["subject-4"]);
    expect(result.examRecords.map((record) => record.id)).toEqual(["exam-4"]);
    expect(result.continuousAssessments?.map((record) => record.id)).toEqual(["assessment-a"]);
    expect(result.routineEntries.map((record) => record.id)).toEqual(["routine-4", "routine-5"]);
  });

  it("keeps the student register readable when a class teacher has no home class", () => {
    const result = projectClassTeacherState({ ...EMPTY_SCHOOL_STATE, students: [{ id: "private", fullName: "Private", classNumber: 1, dateOfBirth: "", parentNames: "", guardianName: "", guardianPhone: "", createdAt: timestamp, updatedAt: timestamp }] }, "teacher-1");
    expect(result.students.map((student) => student.id)).toEqual(["private"]);
    expect(result.attendanceRecords).toEqual([]);
  });
});
