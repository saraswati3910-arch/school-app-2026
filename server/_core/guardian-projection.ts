import { EMPTY_SCHOOL_STATE, type SchoolState } from "../../lib/school-data";

/**
 * Return only the school information a linked guardian is allowed to see.
 * Filter nested per-student records too; hiding other students in the UI is
 * not sufficient because the API response itself must be scoped.
 */
export function projectGuardianState(state: SchoolState, studentId: string): SchoolState {
  const student = state.students.find((item) => item.id === studentId);
  if (!student) return { ...EMPTY_SCHOOL_STATE, schoolIdentity: state.schoolIdentity };

  const classTeachers = new Set(
    state.routineEntries
      .filter((entry) => entry.classNumber === student.classNumber)
      .flatMap((entry) => entry.teacherIds),
  );

  const promotionHistory = (state.promotionHistory ?? [])
    .map((record) => ({
      ...record,
      promotedStudentIds: record.promotedStudentIds.filter((id) => id === studentId),
      retainedStudentIds: record.retainedStudentIds.filter((id) => id === studentId),
      graduatingStudentIds: record.graduatingStudentIds.filter((id) => id === studentId),
    }))
    .filter((record) =>
      record.promotedStudentIds.length > 0 ||
      record.retainedStudentIds.length > 0 ||
      record.graduatingStudentIds.length > 0,
    );

  return {
    ...state,
    students: [student],
    teachers: state.teachers.filter((teacher) => classTeachers.has(teacher.id)),
    attendanceRecords: state.attendanceRecords
      .filter((record) => record.classNumber === student.classNumber)
      .map((record) => ({
        ...record,
        marks: record.marks[studentId] ? { [studentId]: record.marks[studentId] } : {},
        absenceReasons: record.absenceReasons?.[studentId]
          ? { [studentId]: record.absenceReasons[studentId] }
          : undefined,
        proxyAssignments: undefined,
      })),
    routineEntries: state.routineEntries.filter((entry) => entry.classNumber === student.classNumber),
    proxyAssignments: state.proxyAssignments.filter((assignment) => assignment.classNumber === student.classNumber),
    examSubjects: [],
    examRecords: [],
    continuousAssessments: (state.continuousAssessments ?? []).filter((record) => record.studentId === studentId),
    marksPermissions: [],
    assessmentPermissions: [],
    promotionHistory,
    activityEntries: [],
    syncTombstones: [],
  };
}

/**
 * A shared guardian identity is not linked to one child. It may see general
 * school information, but never the pupil roster, attendance or private
 * academic records. A linked guardian account uses projectGuardianState.
 */
export function projectSharedGuardianState(state: SchoolState): SchoolState {
  return {
    ...state,
    students: [],
    teachers: state.teachers.map((teacher) => ({
      ...teacher,
      loginEmail: undefined,
      accessRole: undefined,
      notes: undefined,
    })),
    attendanceRecords: [],
    proxyAssignments: [],
    examSubjects: [],
    examRecords: [],
    continuousAssessments: [],
    marksPermissions: [],
    assessmentPermissions: [],
    promotionHistory: [],
    activityEntries: [],
    syncTombstones: [],
  };
}
