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
    // Teacher names, subjects and availability are school directory information;
    // expose these to linked guardians without login emails, notes or access roles.
    teachers: state.teachers.map((teacher) => ({
      ...teacher,
      loginEmail: undefined,
      accessRole: undefined,
      notes: undefined,
    })),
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
    // Guardians may view only the linked student's marks and the subjects
    // configured for that student's class. Never expose classmates' records.
    examSubjects: state.examSubjects.filter((subject) => subject.classNumber === student.classNumber),
    examRecords: state.examRecords.filter((record) => record.studentId === studentId),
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
  if (!teacherId) {
    return {
      ...EMPTY_SCHOOL_STATE,
      schoolIdentity: state.schoolIdentity,
      academicYear: state.academicYear,
      students: state.students,
    };
  }

  const marksPermissions = (state.marksPermissions ?? []).filter((item) => item.teacherId === teacherId);
  const assessmentPermissions = (state.assessmentPermissions ?? []).filter((item) => item.teacherId === teacherId);
  // Every teacher may view the complete student register. Class/subject
  // permissions are enforced separately for marks and continuous assessment.
  const studentIds = new Set(state.students.map((student) => student.id));
  // Staff need the complete timetable to calculate proxy availability and avoid
  // assigning a teacher who is already teaching elsewhere in the same period.
  const classRoutines = state.routineEntries;
  const teacherIds = new Set(state.teachers.map((teacher) => teacher.id));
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
    // Return full student details for every class. Editing is still restricted
    // by the schoolStudents API to the teacher's assigned home class.
    students: state.students,
    teachers: state.teachers.map((teacher) => ({ ...teacher, loginEmail: undefined, accessRole: undefined, notes: undefined })),
    attendanceRecords: state.attendanceRecords
      .map((record) => ({
        ...record,
        marks: Object.fromEntries(Object.entries(record.marks).filter(([id]) => studentIds.has(id))),
        absenceReasons: record.absenceReasons
          ? Object.fromEntries(Object.entries(record.absenceReasons).filter(([id]) => studentIds.has(id)))
          : undefined,
        proxyAssignments: undefined,
      })),
    proxyAssignments: state.proxyAssignments,
    routineEntries: classRoutines,
    examSubjects: state.examSubjects.filter((subject) =>
      subject.classNumber === homeClass ||
      (assignedSubjectIds.has(subject.id) && marksPermissions.some((permission) =>
        permission.classNumber === subject.classNumber && permission.subjectId === subject.id,
      )),
    ),
    examRecords: state.examRecords
      .filter((record) => {
        if (homeClass !== undefined && record.classNumber === homeClass) return studentIds.has(record.studentId);
        if (!studentIds.has(record.studentId)) return false;
        return marksPermissions.some((permission) =>
          permission.classNumber === record.classNumber && permission.term === record.term,
        );
      })
      .map((record) => {
        if (homeClass !== undefined && record.classNumber === homeClass) return record;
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
      homeClass !== undefined && record.classNumber === homeClass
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
