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
 * A class teacher receives full home-class data plus the minimum student and
 * subject records required by explicitly assigned marks/assessment permissions.
 * Keep this projection at the API boundary so client-side filters are not the
 * only access-control mechanism.
 */
export function projectClassTeacherState(state: SchoolState, teacherId: string, homeClass?: SchoolClass): SchoolState {
  if (!teacherId || homeClass === undefined) {
    return { ...EMPTY_SCHOOL_STATE, schoolIdentity: state.schoolIdentity, academicYear: state.academicYear };
  }

  const marksPermissions = (state.marksPermissions ?? []).filter((item) => item.teacherId === teacherId);
  const assessmentPermissions = (state.assessmentPermissions ?? []).filter((item) => item.teacherId === teacherId);
  const permittedClasses = new Set<SchoolClass>([
    homeClass,
    ...marksPermissions.map((item) => item.classNumber),
    ...assessmentPermissions.map((item) => item.classNumber),
  ]);
  const classStudents = state.students.filter((student) => permittedClasses.has(student.classNumber));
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
  const assignedSubjectIds = new Set(marksPermissions.map((item) => item.subjectId));
  const filterMarks = (marks?: Record<string, number>, allowedSubjectIds?: Set<string>) =>
    marks ? Object.fromEntries(Object.entries(marks).filter(([id]) => allowedSubjectIds?.has(id))) : undefined;

  return {
    ...state,
    students: classStudents.map((student) => student.classNumber === homeClass ? student : ({
      ...student,
      dateOfBirth: "",
      parentNames: "",
      guardianName: "",
      guardianPhone: "",
      address: undefined,
      notes: undefined,
    })),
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
    examSubjects: state.examSubjects.filter((subject) =>
      subject.classNumber === homeClass ||
      (assignedSubjectIds.has(subject.id) && marksPermissions.some((permission) =>
        permission.classNumber === subject.classNumber && permission.subjectId === subject.id,
      )),
    ),
    examRecords: state.examRecords
      .filter((record) => {
        if (record.classNumber === homeClass) return studentIds.has(record.studentId);
        if (!studentIds.has(record.studentId)) return false;
        return marksPermissions.some((permission) =>
          permission.classNumber === record.classNumber && permission.term === record.term,
        );
      })
      .map((record) => {
        if (record.classNumber === homeClass) return record;
        const allowedSubjectIds = new Set(marksPermissions
          .filter((permission) => permission.classNumber === record.classNumber && permission.term === record.term)
          .map((permission) => permission.subjectId));
        return {
          ...record,
          marks: filterMarks(record.marks, allowedSubjectIds) ?? {},
          internalMarks: filterMarks(record.internalMarks, allowedSubjectIds),
          externalMarks: filterMarks(record.externalMarks, allowedSubjectIds),
          finalMarks: filterMarks(record.finalMarks, allowedSubjectIds),
          participationMarks: filterMarks(record.participationMarks, allowedSubjectIds),
          projectMarks: filterMarks(record.projectMarks, allowedSubjectIds),
          practicalMarks: filterMarks(record.practicalMarks, allowedSubjectIds),
          projectPracticalMarks: filterMarks(record.projectPracticalMarks, allowedSubjectIds),
          internalExamMarks: filterMarks(record.internalExamMarks, allowedSubjectIds),
        };
      }),
    continuousAssessments: (state.continuousAssessments ?? []).filter((record) =>
      record.classNumber === homeClass
        ? studentIds.has(record.studentId)
        : studentIds.has(record.studentId) && assessmentPermissions.some((permission) =>
          permission.classNumber === record.classNumber &&
          permission.subject === record.area &&
          permission.term === (record.term ?? "Yearly"),
        ),
    ),
    marksPermissions,
    assessmentPermissions,
    promotionHistory,
    activityEntries: [],
    syncTombstones: (state.syncTombstones ?? []).filter((item) => item.entityType === "student" && studentIds.has(item.recordId)),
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
