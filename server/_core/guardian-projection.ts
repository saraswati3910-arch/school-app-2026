import { EMPTY_SCHOOL_STATE, type SchoolClass, type SchoolState } from "../../lib/school-data";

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
 * A class teacher receives only the records for their assigned home class.
 * Keep the projection at the API boundary so an app-side filter is not treated
 * as an access-control mechanism.
 */
export function projectClassTeacherState(state: SchoolState, teacherId: string, homeClass?: SchoolClass): SchoolState {
  if (!teacherId || homeClass === undefined) {
    return { ...EMPTY_SCHOOL_STATE, schoolIdentity: state.schoolIdentity, academicYear: state.academicYear };
  }

  const classStudents = state.students.filter((student) => student.classNumber === homeClass);
  const studentIds = new Set(classStudents.map((student) => student.id));
  const classRoutines = state.routineEntries.filter((entry) => entry.classNumber === homeClass);
  const teacherIds = new Set(classRoutines.flatMap((entry) => entry.teacherIds));
  teacherIds.add(teacherId);

  const promotionHistory = (state.promotionHistory ?? [])
    .map((record) => ({
      ...record,
      promotedStudentIds: record.promotedStudentIds.filter((id) => studentIds.has(id)),
      retainedStudentIds: record.retainedStudentIds.filter((id) => studentIds.has(id)),
      graduatingStudentIds: record.graduatingStudentIds.filter((id) => studentIds.has(id)),
    }))
    .filter((record) =>
      record.promotedStudentIds.length > 0 ||
      record.retainedStudentIds.length > 0 ||
      record.graduatingStudentIds.length > 0,
    );

  return {
    ...state,
    students: classStudents,
    teachers: state.teachers
      .filter((teacher) => teacherIds.has(teacher.id))
      .map((teacher) => ({ ...teacher, loginEmail: undefined, accessRole: undefined, notes: undefined })),
    attendanceRecords: state.attendanceRecords
      .filter((record) => record.classNumber === homeClass)
      .map((record) => ({
        ...record,
        marks: Object.fromEntries(Object.entries(record.marks).filter(([id]) => studentIds.has(id))),
        absenceReasons: record.absenceReasons
          ? Object.fromEntries(Object.entries(record.absenceReasons).filter(([id]) => studentIds.has(id)))
          : undefined,
        proxyAssignments: undefined,
      })),
    proxyAssignments: state.proxyAssignments.filter((assignment) => assignment.classNumber === homeClass),
    routineEntries: classRoutines,
    examSubjects: state.examSubjects.filter((subject) => subject.classNumber === homeClass),
    examRecords: state.examRecords.filter((record) => record.classNumber === homeClass && studentIds.has(record.studentId)),
    continuousAssessments: (state.continuousAssessments ?? []).filter((record) => record.classNumber === homeClass && studentIds.has(record.studentId)),
    marksPermissions: (state.marksPermissions ?? []).filter((permission) => permission.teacherId === teacherId && permission.classNumber === homeClass),
    assessmentPermissions: (state.assessmentPermissions ?? []).filter((permission) => permission.teacherId === teacherId && permission.classNumber === homeClass),
    promotionHistory,
    activityEntries: [],
    syncTombstones: (state.syncTombstones ?? []).filter((tombstone) => tombstone.entityType === "student" && studentIds.has(tombstone.recordId)),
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
