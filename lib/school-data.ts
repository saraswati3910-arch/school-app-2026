import { toBsDateKey, getCurrentBsDateKey } from "./bs-date";
import { SCHOOL } from "../constants/school";
import { NEPALI_MONTHS, type ClassFeeStructure, type FeeHead, type FeePayment, type StudentFeeAdjustment } from "./accounting";
// Nursery and KG use reserved negative identifiers so existing integer-backed
// classNumber fields remain compatible with Classes 1–10.
export const CLASS_NUMBERS = [-2, -1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export type SchoolClass = (typeof CLASS_NUMBERS)[number];

export function getClassLabel(classNumber: SchoolClass | number) {
  if (classNumber === -2) return "Nursery";
  if (classNumber === -1) return "KG";
  return `Class ${classNumber}`;
}
export type AttendanceStatus = "present" | "absent" | "late";
export type RoutineDay = "All days" | "Sunday" | "Monday" | "Tuesday" | "Wednesday" | "Thursday" | "Friday";
export type SyncEntityType = "student" | "teacher" | "attendance" | "proxy" | "routine" | "exam-subject" | "exam-record";
export type TeacherAccessRole = "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "principal";
export const EXAM_TERMS = ["First Term", "Second Term", "Yearly"] as const;
export type ExamTerm = (typeof EXAM_TERMS)[number];

export type AssessmentFramework = "grades-1-3" | "grades-4-5";
export type AssessmentPhase = "regular" | "after_support";

export function normalizeAssessmentSubject(area: string) {
  if (area === "सामाजिक अध्ययन") return "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा";
  if (area === "स्वास्थ्य/शारीरिक/सिर्जनात्मक") return "स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला";
  return area;
}
export type AssessmentRating = 1 | 2 | 3 | 4;
export type ContinuousAssessmentRecord = {
  id: string;
  studentId: string;
  classNumber: SchoolClass;
  framework: AssessmentFramework;
  term?: ExamTerm;
  lesson?: string;
  area: string;
  indicator: string;
  assessmentMethod?: string;
  rating: AssessmentRating;
  phase: AssessmentPhase;
  assessedDate: string;
  evidence?: string;
  nextStep?: string;
  createdAt: string;
  updatedAt: string;
};
export const ASSESSMENT_RATING_LABELS: Record<AssessmentRating, string> = {
  1: "कमजोर · Below basic",
  2: "सामान्य · Basic",
  3: "राम्रो · Proficient",
  4: "उच्च · Advanced",
};

export function getAssessmentRatingLabel(framework: AssessmentFramework, rating: AssessmentRating) {
  if (framework === "grades-4-5") {
    const labels: Record<AssessmentRating, string> = {
      1: "आधारभूतभन्दा कम · Below basic",
      2: "आधारभूत · Basic",
      3: "दक्ष · Proficient",
      4: "उच्च · Advanced",
    };
    return labels[rating];
  }
  return ASSESSMENT_RATING_LABELS[rating];
}
export const ASSESSMENT_AREAS_1_3 = ["नेपाली भाषा", "गणित", "English", "हाम्रो सेरोफेरो", "मातृभाषा/स्थानीय विषय"] as const;
export const ASSESSMENT_AREAS_4_5 = ["नेपाली", "English", "गणित", "विज्ञान तथा प्रविधि", "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा", "स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला", "मातृभाषा/स्थानीय विषय"] as const;
export const ASSESSMENT_INDICATORS_1_3 = ["कक्षा सहभागिता र व्यवहार", "मौखिक/श्रवण कार्य", "लिखित कार्य", "पठन/अभिव्यक्ति", "परियोजना/सिर्जनात्मक कार्य"] as const;
export const ASSESSMENT_INDICATORS_4_5 = ["कक्षाकार्य र सहभागिता", "मौखिक तथा लिखित कार्य", "कार्यसम्पादन/प्रस्तुति", "परियोजना/प्रयोगात्मक कार्य", "स्व/सहपाठी/अभिभावक प्रतिक्रिया"] as const;

export type RoutinePeriod = {
  id: string;
  label: string;
  time: string;
};

export type RoutineEntry = {
  id: string;
  classNumber: SchoolClass;
  term: string;
  day: RoutineDay;
  period: string;
  subject: string;
  teacherIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type Student = {
  id: string;
  fullName: string;
  classNumber: SchoolClass;
  dateOfBirth: string;
  parentNames: string;
  guardianName: string;
  guardianPhone: string;
  address?: string;
  notes?: string;
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SchoolIdentity = {
  name: string;
  address: string;
  logoUrl?: string;
  academicYear?: string;
  examinationDate?: string;
  principalName?: string;
  classTeacherName?: string;
  principalSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
};

export const DEFAULT_SCHOOL_IDENTITY: SchoolIdentity = {
  name: SCHOOL.name,
  address: SCHOOL.address,
};

export type Teacher = {
  id: string;
  fullName: string;
  subject: string;
  homeClass?: SchoolClass;
  loginEmail?: string;
  accessRole?: TeacherAccessRole;
  isAvailable: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

export type AttendanceRecord = {
  id: string;
  date: string;
  classNumber: SchoolClass;
  marks: Record<string, AttendanceStatus>;
  absenceReasons?: Record<string, string>;
  proxyAssignments?: ProxyAssignment[];
  updatedByName?: string;
  updatedByEmail?: string;
  updatedAt: string;
};

export type ProxyAssignment = {
  id: string;
  date: string;
  classNumber: SchoolClass;
  period: string;
  absentTeacherId: string;
  coverTeacherId: string;
  coverTeacherName?: string;
  routineTerm?: string;
  routineDay?: RoutineDay;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
};

export type ExamSubject = {
  id: string;
  classNumber: SchoolClass;
  name: string;
  fullMarks: number;
  passMarks: number;
  createdAt: string;
  updatedAt: string;
};

export type MarksPermission = {
  id: string;
  teacherId: string;
  classNumber: SchoolClass;
  subjectId: string;
  term: ExamTerm;
  createdAt: string;
  updatedAt: string;
};

export type AssessmentPermission = {
  id: string;
  teacherId: string;
  classNumber: SchoolClass;
  subject: string;
  term: ExamTerm;
  createdAt: string;
  updatedAt: string;
};

export type ExamRecord = {
  id: string;
  studentId: string;
  classNumber: SchoolClass;
  term: ExamTerm;
  /** Legacy/final marks map. Kept for backwards compatibility. */
  marks: Record<string, number>;
  internalMarks?: Record<string, number>;
  externalMarks?: Record<string, number>;
  finalMarks?: Record<string, number>;
  participationMarks?: Record<string, number>;
  projectMarks?: Record<string, number>;
  practicalMarks?: Record<string, number>;
  projectPracticalMarks?: Record<string, number>;
  internalExamMarks?: Record<string, number>;
  updatedAt: string;
};

export const EXTRA_CURRICULAR_ACTIVITIES = ["हाजिरी", "वादविवाद", "वक्तृत्वकला", "योग तथा ध्यान", "सङ्गीत", "वाद्यवाधन", "नृत्य", "चित्रकला", "लेखन"] as const;
export type ExtraCurricularActivity = (typeof EXTRA_CURRICULAR_ACTIVITIES)[number];
export type ExtraCurricularSelection = {
  id: string;
  studentId: string;
  classNumber: SchoolClass;
  activity: ExtraCurricularActivity;
  academicYear: string;
  selected: boolean;
  updatedAt: string;
};

export type PromotionRecord = {
  id: string;
  fromYear: string;
  toYear: string;
  promotedStudentIds: string[];
  retainedStudentIds: string[];
  graduatingStudentIds: string[];
  createdAt: string;
  updatedAt: string;
};

export type ActivityEntry = {
  id: string;
  category: "student" | "attendance" | "academic-year" | "backup" | "notice" | "proxy" | "routine" | "teacher" | "homework";
  message: string;
  actorEmail?: string;
  createdAt: string;
  updatedAt: string;
};

export type ExamResult = {
  obtainedMarks: number;
  fullMarks: number;
  percentage: number | null;
  grade: string;
  gpa: number | null;
  passed: boolean;
  enteredSubjects: number;
  provisional?: boolean;
};

export type SubjectGrade = {
  percentage: number | null;
  grade: string;
  gradePoint: number | null;
  passed: boolean;
};

export type SyncTombstone = {
  entityType: SyncEntityType;
  recordId: string;
  deletedAt: string;
};

export type SchoolState = {
  schoolIdentity?: SchoolIdentity;
  marksPermissions?: MarksPermission[];
  assessmentPermissions?: AssessmentPermission[];
  students: Student[];
  teachers: Teacher[];
  attendanceRecords: AttendanceRecord[];
  proxyAssignments: ProxyAssignment[];
  routineEntries: RoutineEntry[];
  examSubjects: ExamSubject[];
  examRecords: ExamRecord[];
  continuousAssessments?: ContinuousAssessmentRecord[];
  extraCurricularSelections?: ExtraCurricularSelection[];
  academicYear?: string;
  promotionHistory?: PromotionRecord[];
  activityEntries?: ActivityEntry[];
  studentImportVersion?: string;
  routineImportVersion?: string;
  examSubjectImportVersion?: string;
  syncTombstones?: SyncTombstone[];
  feeHeads?: FeeHead[];
  classFeeStructures?: ClassFeeStructure[];
  studentFeeAdjustments?: StudentFeeAdjustment[];
  feePayments?: FeePayment[];
};

export const EMPTY_SCHOOL_STATE: SchoolState = {
  students: [],
  teachers: [],
  attendanceRecords: [],
  proxyAssignments: [],
  routineEntries: [],
  examSubjects: [],
  examRecords: [],
  continuousAssessments: [],
  extraCurricularSelections: [],
  assessmentPermissions: [],
  feeHeads: [],
  classFeeStructures: [],
  studentFeeAdjustments: [],
  feePayments: [],
};

export const getTodayKey = () => getCurrentBsDateKey();

// Older seeded routine teachers used a B.S. calendar date as an ISO timestamp.
// Treat that legacy value as the seed revision so current teacher edits (including
// Gmail/accessRole) win during a cloud merge.
const LEGACY_ROUTINE_TEACHER_TIMESTAMP = "2083-05-11T00:00:00.000+05:45";
const NORMALIZED_ROUTINE_TEACHER_TIMESTAMP = "2026-08-27T00:00:00.000Z";
const normalizeTeacherTimestamp = (value: unknown) =>
  value === LEGACY_ROUTINE_TEACHER_TIMESTAMP
    ? NORMALIZED_ROUTINE_TEACHER_TIMESTAMP
    : typeof value === "string"
      ? value
      : new Date(0).toISOString();

export function isSchoolClass(value: unknown): value is SchoolClass {
  return typeof value === "number" && CLASS_NUMBERS.includes(value as SchoolClass);
}

export function parseSchoolState(value: unknown): SchoolState {
  if (!value || typeof value !== "object") return EMPTY_SCHOOL_STATE;
  const candidate = value as Partial<SchoolState>;

  const proxyAssignments = Array.isArray(candidate.proxyAssignments)
    ? candidate.proxyAssignments.map((assignment) => {
        const fallbackTimestamp =
          typeof assignment.createdAt === "string" ? assignment.createdAt : new Date(0).toISOString();
        return {
          ...assignment,
          updatedAt: typeof assignment.updatedAt === "string" ? assignment.updatedAt : fallbackTimestamp,
        };
      })
    : [];

  const identity = candidate.schoolIdentity && typeof candidate.schoolIdentity === "object"
    ? {
        name: typeof candidate.schoolIdentity.name === "string" && candidate.schoolIdentity.name.trim() ? candidate.schoolIdentity.name : DEFAULT_SCHOOL_IDENTITY.name,
        address: typeof candidate.schoolIdentity.address === "string" ? candidate.schoolIdentity.address : DEFAULT_SCHOOL_IDENTITY.address,
        logoUrl: typeof candidate.schoolIdentity.logoUrl === "string" && candidate.schoolIdentity.logoUrl.trim() ? candidate.schoolIdentity.logoUrl : undefined,
        academicYear: typeof candidate.schoolIdentity.academicYear === "string" ? candidate.schoolIdentity.academicYear : undefined,
        examinationDate: typeof candidate.schoolIdentity.examinationDate === "string" ? candidate.schoolIdentity.examinationDate : undefined,
        principalName: typeof candidate.schoolIdentity.principalName === "string" ? candidate.schoolIdentity.principalName : undefined,
        classTeacherName: typeof candidate.schoolIdentity.classTeacherName === "string" ? candidate.schoolIdentity.classTeacherName : undefined,
        principalSignatureUrl: typeof candidate.schoolIdentity.principalSignatureUrl === "string" ? candidate.schoolIdentity.principalSignatureUrl : undefined,
        classTeacherSignatureUrl: typeof candidate.schoolIdentity.classTeacherSignatureUrl === "string" ? candidate.schoolIdentity.classTeacherSignatureUrl : undefined,
      }
    : DEFAULT_SCHOOL_IDENTITY;

  return {
    schoolIdentity: identity,
    marksPermissions: Array.isArray(candidate.marksPermissions) ? candidate.marksPermissions : [],
    assessmentPermissions: Array.isArray(candidate.assessmentPermissions) ? candidate.assessmentPermissions : [],
    students: Array.isArray(candidate.students) ? candidate.students : [],
    teachers: Array.isArray(candidate.teachers)
      ? candidate.teachers.map((teacher) => ({
          ...teacher,
          createdAt: normalizeTeacherTimestamp(teacher.createdAt),
          updatedAt: normalizeTeacherTimestamp(teacher.updatedAt),
        }))
      : [],
    attendanceRecords: Array.isArray(candidate.attendanceRecords) ? candidate.attendanceRecords : [],
    proxyAssignments,
    routineEntries: Array.isArray(candidate.routineEntries) ? candidate.routineEntries : [],
    examSubjects: Array.isArray(candidate.examSubjects) ? candidate.examSubjects : [],
    examRecords: Array.isArray(candidate.examRecords) ? candidate.examRecords : [],
    continuousAssessments: Array.isArray(candidate.continuousAssessments) ? candidate.continuousAssessments : [],
    extraCurricularSelections: Array.isArray(candidate.extraCurricularSelections) ? candidate.extraCurricularSelections : [],
    academicYear: typeof candidate.academicYear === "string" ? candidate.academicYear : undefined,
    promotionHistory: Array.isArray(candidate.promotionHistory) ? candidate.promotionHistory : undefined,
    activityEntries: Array.isArray(candidate.activityEntries) ? candidate.activityEntries : undefined,
    studentImportVersion:
      typeof candidate.studentImportVersion === "string" ? candidate.studentImportVersion : undefined,
    routineImportVersion:
      typeof candidate.routineImportVersion === "string" ? candidate.routineImportVersion : undefined,
    examSubjectImportVersion:
      typeof candidate.examSubjectImportVersion === "string" ? candidate.examSubjectImportVersion : undefined,
    syncTombstones: Array.isArray(candidate.syncTombstones) ? candidate.syncTombstones : undefined,
    feeHeads: Array.isArray(candidate.feeHeads) ? candidate.feeHeads : [],
    classFeeStructures: Array.isArray(candidate.classFeeStructures) ? candidate.classFeeStructures : [],
    studentFeeAdjustments: Array.isArray(candidate.studentFeeAdjustments) ? candidate.studentFeeAdjustments : [],
    feePayments: Array.isArray(candidate.feePayments) ? candidate.feePayments.map((payment) => ({ ...payment, coveredMonths: Array.isArray(payment.coveredMonths) ? payment.coveredMonths.filter((month) => NEPALI_MONTHS.some((item) => item.value === month)) : undefined })) : [],
  };
}

export function canTeacherEditMarks(
  permissions: MarksPermission[],
  teacherId: string | undefined,
  classNumber: SchoolClass,
  term: ExamTerm,
  subjectId: string,
  teacher?: Pick<Teacher, "homeClass" | "subject">,
  subjectName?: string,
) {
  if (!teacherId) return false;
  const explicitlyAssigned = permissions.some((permission) =>
    permission.teacherId === teacherId &&
    permission.classNumber === classNumber &&
    permission.term === term &&
    permission.subjectId === subjectId,
  );
  if (explicitlyAssigned) return true;
  const normalize = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
  const teacherSubjects = (teacher?.subject ?? "").split(/[,;/|]+/).map(normalize).filter(Boolean);
  return Boolean(
    teacher?.homeClass === classNumber &&
    subjectName &&
    teacherSubjects.includes(normalize(subjectName)),
  );
}

export function canTeacherEditAssessment(
  permissions: AssessmentPermission[],
  teacherId: string | undefined,
  classNumber: SchoolClass,
  term: ExamTerm,
  subject: string,
) {
  return Boolean(teacherId && permissions.some((permission) => permission.teacherId === teacherId && permission.classNumber === classNumber && permission.term === term && normalizeAssessmentSubject(permission.subject) === normalizeAssessmentSubject(subject)));
}

export function getAttendanceRecord(
  records: AttendanceRecord[],
  classNumber: SchoolClass,
  date: string,
) {
  return records.find((record) => record.classNumber === classNumber && record.date === date);
}

export function getExamRecord(records: ExamRecord[], studentId: string, term: ExamTerm) {
  return records.find((record) => record.studentId === studentId && record.term === term);
}

export function calculateGrade(percentage: number | null) {
  if (percentage === null) return "—";
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B+";
  if (percentage >= 60) return "B";
  if (percentage >= 50) return "C+";
  if (percentage >= 40) return "C";
  if (percentage >= 35) return "D";
  return "NG";
}

export function calculateGradePoint(percentage: number | null) {
  if (percentage === null || percentage < 35) return 0;
  if (percentage >= 90) return 4;
  if (percentage >= 80) return 3.6;
  if (percentage >= 70) return 3.2;
  if (percentage >= 60) return 2.8;
  if (percentage >= 50) return 2.4;
  if (percentage >= 40) return 2;
  return 1.6;
}

export function calculateSubjectGrade(subject: ExamSubject, mark: number | undefined): SubjectGrade {
  if (mark === undefined || !Number.isFinite(mark)) return { percentage: null, grade: "—", gradePoint: null, passed: false };
  const normalizedMark = Math.max(0, Math.min(subject.fullMarks, mark));
  const percentage = Math.round((normalizedMark / subject.fullMarks) * 10000) / 100;
  const gradePoint = calculateGradePoint(percentage);
  return {
    percentage,
    grade: calculateGrade(percentage),
    gradePoint,
    passed: normalizedMark >= subject.passMarks && gradePoint > 0,
  };
}

export type ExamMarksComponent = "internal" | "participation" | "project" | "practical" | "projectPractical" | "internalExam" | "external" | "final";
export type WeightedExamComponents = Pick<ExamRecord, "marks" | "internalMarks" | "externalMarks" | "finalMarks" | "participationMarks" | "projectMarks" | "practicalMarks" | "projectPracticalMarks" | "internalExamMarks">;

/** CDC uses a 20+16 split for language, mathematics and science activities;
 * several other subjects record their 36-mark project/practical work together. */
export function usesSplitInternalEvaluation(subjectName: string) {
  return /nepali|english|mathematics|science/i.test(subjectName);
}

export function getExamComponentMax(classNumber: SchoolClass, component: ExamMarksComponent, subjectName = "") {
  const splitActivity = usesSplitInternalEvaluation(subjectName);
  if (component === "participation") return classNumber <= 8 ? 4 : 3;
  if (component === "project") return classNumber >= 9 ? 16 : classNumber >= 6 && splitActivity ? 16 : 0;
  if (component === "practical") return classNumber >= 6 && classNumber <= 8 && splitActivity ? 20 : 0;
  if (component === "projectPractical") return classNumber >= 6 && classNumber <= 8 && !splitActivity ? 36 : 0;
  if (component === "internalExam") return classNumber >= 6 && classNumber <= 8 ? 10 : classNumber >= 9 ? 6 : 0;
  if (component === "internal") return classNumber <= 8 ? 50 : 25;
  if (component === "external") return classNumber <= 8 ? 50 : 0;
  if (component === "final") return classNumber >= 9 ? 75 : 0;
  return 0;
}

export function calculateInternalTotal(record: WeightedExamComponents, subjectId: string, classNumber: SchoolClass = 8) {
  const participation = record.participationMarks?.[subjectId];
  const internalExam = record.internalExamMarks?.[subjectId];
  const splitStarted = Number.isFinite(record.practicalMarks?.[subjectId]) || Number.isFinite(record.projectMarks?.[subjectId]);
  const combined = record.projectPracticalMarks?.[subjectId];
  const activityParts = classNumber <= 8 && Number.isFinite(combined)
    ? [participation, combined, internalExam]
    : classNumber <= 8
      ? [participation, record.practicalMarks?.[subjectId], record.projectMarks?.[subjectId], internalExam]
      : [participation, record.projectMarks?.[subjectId], internalExam];

  if (activityParts.some((value) => Number.isFinite(value)) || (classNumber <= 8 && splitStarted)) {
    return activityParts.every((value) => Number.isFinite(value))
      ? Math.round((activityParts as number[]).reduce((a, b) => a + b, 0) * 100) / 100
      : undefined;
  }
  if (Number.isFinite(record.internalMarks?.[subjectId])) return record.internalMarks![subjectId];
  return undefined;
}

/** Direct exam scoring uses 50 marks for Classes 1–8 and 75 marks for Classes 9–10. */
export function getDirectExamMaximum(classNumber: SchoolClass) {
  return classNumber <= 8 ? 50 : 75;
}

/** Adapt the configured subject pass threshold to the direct exam maximum. */
export function getDirectExamSubject(subject: ExamSubject, classNumber: SchoolClass): ExamSubject {
  const fullMarks = getDirectExamMaximum(classNumber);
  const passMarks = subject.fullMarks > 0
    ? Math.round((subject.passMarks / subject.fullMarks) * fullMarks * 100) / 100
    : 0;
  return { ...subject, fullMarks, passMarks };
}

export function getWeightedSubjectMark(subject: ExamSubject, classNumber: SchoolClass, record?: WeightedExamComponents) {
  if (!record) return undefined;
  // Prefer marks entered directly in the student ledger, then the subject-wise
  // external/final field used by the class-wide marks-entry screen.
  const directMark = classNumber <= 8
    ? (record.marks[subject.id] ?? record.externalMarks?.[subject.id])
    : (record.marks[subject.id] ?? record.finalMarks?.[subject.id]);
  if (!Number.isFinite(directMark)) return undefined;
  return Math.round(Math.max(0, Math.min(getDirectExamMaximum(classNumber), directMark as number)) * 100) / 100;
}

export function calculateWeightedExamResult(subjects: ExamSubject[], classNumber: SchoolClass, record?: WeightedExamComponents): ExamResult {
  const directSubjects = subjects.map((subject) => getDirectExamSubject(subject, classNumber));
  const marks = Object.fromEntries(
    subjects
      .map((subject) => [subject.id, getWeightedSubjectMark(subject, classNumber, record)] as const)
      .filter(([, mark]) => Number.isFinite(mark))
      .map(([id, mark]) => [id, mark as number]),
  );
  // First and Second Term remain direct-exam-only. The separate final report
  // below is the only calculation that combines internal and final marks.
  return calculateExamResult(directSubjects, marks);
}

export type FinalExamSubjectGrade = SubjectGrade & { combinedMark: number | undefined };

/** Internal marks are /50 for Classes 1–8 and /25 for Classes 9–10. */
export function calculateFinalExamSubjectGrade(subject: ExamSubject, classNumber: SchoolClass, record?: WeightedExamComponents): FinalExamSubjectGrade {
  const internalMark = record ? calculateInternalTotal(record, subject.id, classNumber) : undefined;
  const finalMark = record ? getWeightedSubjectMark(subject, classNumber, record) : undefined;
  if (!Number.isFinite(internalMark) || !Number.isFinite(finalMark)) {
    const finalSubject = { ...subject, fullMarks: 100, passMarks: subject.fullMarks > 0 ? Math.round(subject.passMarks / subject.fullMarks * 10000) / 100 : 0 };
    return { ...calculateSubjectGrade(finalSubject, undefined), combinedMark: undefined };
  }
  const internalMaximum = classNumber <= 8 ? 50 : 25;
  const finalMaximum = getDirectExamMaximum(classNumber);
  const combinedMark = Math.round((
    Math.max(0, Math.min(internalMaximum, internalMark as number)) +
    Math.max(0, Math.min(finalMaximum, finalMark as number))
  ) * 100) / 100;
  const finalSubject = {
    ...subject,
    fullMarks: internalMaximum + finalMaximum,
    passMarks: subject.fullMarks > 0 ? Math.round(subject.passMarks / subject.fullMarks * 10000) / 100 : 0,
  };
  return { ...calculateSubjectGrade(finalSubject, combinedMark), combinedMark };
}

/** Produces a complete final GPA only when every subject has both internal and final marks. */
export function calculateFinalExamResult(subjects: ExamSubject[], classNumber: SchoolClass, record?: WeightedExamComponents): ExamResult {
  const subjectGrades = subjects.map((subject) => calculateFinalExamSubjectGrade(subject, classNumber, record));
  const marks = Object.fromEntries(
    subjects
      .map((subject, index) => [subject.id, subjectGrades[index].combinedMark] as const)
      .filter(([, mark]) => Number.isFinite(mark))
      .map(([id, mark]) => [id, mark as number]),
  );
  const finalSubjects = subjects.map((subject) => ({
    ...subject,
    fullMarks: 100,
    passMarks: subject.fullMarks > 0 ? Math.round(subject.passMarks / subject.fullMarks * 10000) / 100 : 0,
  }));
  const result = calculateExamResult(finalSubjects, marks);
  const complete = subjects.length > 0 && subjectGrades.every((grade) => grade.combinedMark !== undefined);
  if (!complete) return { ...result, percentage: null, grade: "—", gpa: null, passed: false, provisional: true };
  return { ...result, provisional: false };
}

export function calculateExamResult(subjects: ExamSubject[], marks: Record<string, number>): ExamResult {
  const enteredSubjects = subjects.filter((subject) => Number.isFinite(marks[subject.id])).length;
  if (!subjects.length || !enteredSubjects) {
    return { obtainedMarks: 0, fullMarks: 0, percentage: null, grade: "—", gpa: null, passed: false, enteredSubjects: 0 };
  }
  const entered = subjects.filter((subject) => Number.isFinite(marks[subject.id]));
  const obtainedMarks = entered.reduce((total, subject) => total + Math.max(0, Math.min(subject.fullMarks, marks[subject.id])), 0);
  const fullMarks = entered.reduce((total, subject) => total + subject.fullMarks, 0);
  const percentage = fullMarks ? Math.round((obtainedMarks / fullMarks) * 10000) / 100 : null;
  const gradePoints = entered.map((subject) => calculateSubjectGrade(subject, marks[subject.id]).gradePoint ?? 0);
  const gpa = gradePoints.length ? Math.round((gradePoints.reduce((total, point) => total + point, 0) / gradePoints.length) * 100) / 100 : null;
  const passed = entered.length === subjects.length && entered.every((subject) => calculateSubjectGrade(subject, marks[subject.id]).passed);
  return { obtainedMarks, fullMarks, percentage, grade: calculateGrade(percentage), gpa, passed, enteredSubjects };
}

export function getAvailableTeachers(
  teachers: Teacher[],
  assignments: ProxyAssignment[],
  date: string,
  period: string,
  absentTeacherId?: string,
) {
  const coveredTeacherIds = new Set(
    assignments
      .filter((assignment) => assignment.date === date && assignment.period === period)
      .map((assignment) => assignment.coverTeacherId),
  );

  return teachers.filter(
    (teacher) =>
      teacher.isAvailable &&
      teacher.id !== absentTeacherId &&
      !coveredTeacherIds.has(teacher.id),
  );
}

export function getRoutineAvailableTeachers(
  teachers: Teacher[],
  assignments: ProxyAssignment[],
  routine: RoutineEntry[],
  date: string,
  classNumber: SchoolClass,
  period: string,
  absentTeacherId?: string,
) {
  const routineBusyTeacherIds = new Set(
    routine
      .filter((entry) => entry.period === period)
      .flatMap((entry) => entry.teacherIds),
  );

  return getAvailableTeachers(teachers, assignments, date, period, absentTeacherId).filter(
    (teacher) => !routineBusyTeacherIds.has(teacher.id),
  );
}

export function getProxyAssignmentsForDate(assignments: ProxyAssignment[], date: string) {
  return assignments
    .filter((assignment) => assignment.date === date)
    .sort((left, right) => Number(left.period) - Number(right.period) || left.classNumber - right.classNumber);
}

export function mergeCloudAttendanceRecords(localRecords: AttendanceRecord[], cloudRecords: AttendanceRecord[]) {
  const merged = [...localRecords];

  cloudRecords.forEach((cloudRecord) => {
    const localIndex = merged.findIndex(
      (localRecord) =>
        localRecord.classNumber === cloudRecord.classNumber && localRecord.date === cloudRecord.date,
    );
    if (localIndex === -1) {
      merged.push(cloudRecord);
      return;
    }

    const localRecord = merged[localIndex];
    if (Date.parse(cloudRecord.updatedAt) >= Date.parse(localRecord.updatedAt)) {
      merged[localIndex] = cloudRecord;
    }
  });

  return merged;
}

type TimestampedRecord = { updatedAt?: string; createdAt?: string };

function revisionTime(record: TimestampedRecord) {
  const parsed = Date.parse(record.updatedAt ?? record.createdAt ?? "");
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mergeLatestRecords<T extends TimestampedRecord>(
  localRecords: T[],
  cloudRecords: T[],
  recordKey: (record: T) => string,
) {
  const records = new Map<string, T>();
  [...localRecords, ...cloudRecords].forEach((record) => {
    const key = recordKey(record);
    const existing = records.get(key);
    if (!existing || revisionTime(record) >= revisionTime(existing)) records.set(key, record);
  });
  return [...records.values()];
}

function mergeTombstones(local: SyncTombstone[], cloud: SyncTombstone[]) {
  const tombstones = new Map<string, SyncTombstone>();
  [...local, ...cloud].forEach((tombstone) => {
    const key = `${tombstone.entityType}:${tombstone.recordId}`;
    const existing = tombstones.get(key);
    if (!existing || Date.parse(tombstone.deletedAt) >= Date.parse(existing.deletedAt)) {
      tombstones.set(key, tombstone);
    }
  });
  return [...tombstones.values()];
}

function removeDeletedRecords<T extends TimestampedRecord & { id: string }>(
  records: T[],
  entityType: SyncEntityType,
  tombstones: SyncTombstone[],
) {
  const deletions = new Map(
    tombstones
      .filter((tombstone) => tombstone.entityType === entityType)
      .map((tombstone) => [tombstone.recordId, Date.parse(tombstone.deletedAt)]),
  );
  return records.filter((record) => (deletions.get(record.id) ?? -1) < revisionTime(record));
}

/**
 * Merges two copies of the school register. Each entity uses its own revision timestamp,
 * so an edit to a teacher on one device does not overwrite a newer student edit on another.
 */
export function mergeSchoolStates(localState: SchoolState, cloudState: SchoolState): SchoolState {
  const local = parseSchoolState(localState);
  const cloud = parseSchoolState(cloudState);
  const tombstones = mergeTombstones(local.syncTombstones ?? [], cloud.syncTombstones ?? []);
  const embeddedProxyAssignments = [
    ...local.attendanceRecords.flatMap((record) => record.proxyAssignments ?? []),
    ...cloud.attendanceRecords.flatMap((record) => record.proxyAssignments ?? []),
  ].map((assignment) => ({
    ...assignment,
    updatedAt: assignment.updatedAt ?? assignment.createdAt,
  }));

  const students = removeDeletedRecords(
    mergeLatestRecords(local.students, cloud.students, (record) => record.id),
    "student",
    tombstones,
  );
  const teachers = removeDeletedRecords(
    mergeLatestRecords(local.teachers, cloud.teachers, (record) => record.id),
    "teacher",
    tombstones,
  );
  const routineEntries = removeDeletedRecords(
    mergeLatestRecords(local.routineEntries, cloud.routineEntries, (record) => record.id),
    "routine",
    tombstones,
  );
  const examSubjects = removeDeletedRecords(
    mergeLatestRecords(local.examSubjects, cloud.examSubjects, (record) => record.id),
    "exam-subject",
    tombstones,
  );
  const examRecords = removeDeletedRecords(
    mergeLatestRecords(local.examRecords, cloud.examRecords, (record) => `${record.studentId}:${record.term}`),
    "exam-record",
    tombstones,
  );
  const continuousAssessments = mergeLatestRecords(
    local.continuousAssessments ?? [],
    cloud.continuousAssessments ?? [],
    (record) => `${record.studentId}:${record.area}:${record.indicator}:${record.phase}:${record.assessedDate}:${record.term ?? "Yearly"}`,
  );
  const extraCurricularSelections = mergeLatestRecords(
    local.extraCurricularSelections ?? [],
    cloud.extraCurricularSelections ?? [],
    (record) => `${record.studentId}:${record.classNumber}:${record.activity}:${record.academicYear}`,
  );
  const promotionHistory = mergeLatestRecords(
    local.promotionHistory ?? [],
    cloud.promotionHistory ?? [],
    (record) => record.id,
  );
  const marksPermissions = mergeLatestRecords(
    local.marksPermissions ?? [],
    cloud.marksPermissions ?? [],
    (record) => `${record.teacherId}:${record.classNumber}:${record.subjectId}:${record.term}`,
  );
  const assessmentPermissions = mergeLatestRecords(
    local.assessmentPermissions ?? [],
    cloud.assessmentPermissions ?? [],
    (record) => `${record.teacherId}:${record.classNumber}:${record.subject}:${record.term}`,
  );
  const feeHeads = mergeLatestRecords(local.feeHeads ?? [], cloud.feeHeads ?? [], (record) => record.id);
  const classFeeStructures = mergeLatestRecords(local.classFeeStructures ?? [], cloud.classFeeStructures ?? [], (record) => record.id);
  const studentFeeAdjustments = mergeLatestRecords(local.studentFeeAdjustments ?? [], cloud.studentFeeAdjustments ?? [], (record) => record.id);
  const feePayments = mergeLatestRecords(local.feePayments ?? [], cloud.feePayments ?? [], (record) => record.id);
  const activityEntries = mergeLatestRecords(
    local.activityEntries ?? [],
    cloud.activityEntries ?? [],
    (record) => record.id,
  )
    .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt))
    .slice(0, 500);
  const proxyAssignments = removeDeletedRecords(
    mergeLatestRecords(
      [...local.proxyAssignments, ...embeddedProxyAssignments],
      cloud.proxyAssignments,
      (record) => record.id,
    ),
    "proxy",
    tombstones,
  );
  const attendanceRecords = removeDeletedRecords(
    mergeLatestRecords(
      local.attendanceRecords,
      cloud.attendanceRecords,
      (record) => `${record.classNumber}:${record.date}`,
    ),
    "attendance",
    tombstones,
  ).map((record) => ({
    ...record,
    proxyAssignments: proxyAssignments.filter(
      (assignment) => assignment.classNumber === record.classNumber && assignment.date === record.date,
    ),
  }));

  return {
    students,
    teachers,
    attendanceRecords,
    proxyAssignments,
    routineEntries,
    examSubjects,
    examRecords,
    continuousAssessments,
    extraCurricularSelections,
    marksPermissions,
    assessmentPermissions,
    schoolIdentity: cloud.schoolIdentity ?? local.schoolIdentity,
    academicYear: cloud.academicYear ?? local.academicYear,
    promotionHistory: promotionHistory.length ? promotionHistory : undefined,
    activityEntries: activityEntries.length ? activityEntries : undefined,
    studentImportVersion: cloud.studentImportVersion ?? local.studentImportVersion,
    routineImportVersion: cloud.routineImportVersion ?? local.routineImportVersion,
    examSubjectImportVersion: cloud.examSubjectImportVersion ?? local.examSubjectImportVersion,
    syncTombstones: tombstones.length ? tombstones : undefined,
    feeHeads,
    classFeeStructures,
    studentFeeAdjustments,
    feePayments,
  };
}

/** A deterministic content fingerprint used to avoid unnecessary cloud writes. */
export function getSchoolStateFingerprint(state: SchoolState) {
  const parsed = parseSchoolState(state);
  const sortBy = <T extends { id?: string; recordId?: string; entityType?: string }>(items: T[]) =>
    [...items].sort((left, right) =>
      `${left.entityType ?? ""}:${left.recordId ?? left.id ?? ""}`.localeCompare(
        `${right.entityType ?? ""}:${right.recordId ?? right.id ?? ""}`,
      ),
    );

  return JSON.stringify({
    students: sortBy(parsed.students),
    teachers: sortBy(parsed.teachers),
    attendanceRecords: sortBy(parsed.attendanceRecords),
    proxyAssignments: sortBy(parsed.proxyAssignments),
    routineEntries: sortBy(parsed.routineEntries),
    examSubjects: sortBy(parsed.examSubjects),
    examRecords: sortBy(parsed.examRecords),
    continuousAssessments: sortBy(parsed.continuousAssessments ?? []),
    extraCurricularSelections: sortBy(parsed.extraCurricularSelections ?? []),
    marksPermissions: sortBy(parsed.marksPermissions ?? []),
    assessmentPermissions: sortBy(parsed.assessmentPermissions ?? []),
    schoolIdentity: parsed.schoolIdentity,
    academicYear: parsed.academicYear,
    promotionHistory: sortBy(parsed.promotionHistory ?? []),
    activityEntries: sortBy(parsed.activityEntries ?? []),
    studentImportVersion: parsed.studentImportVersion,
    routineImportVersion: parsed.routineImportVersion,
    examSubjectImportVersion: parsed.examSubjectImportVersion,
    syncTombstones: sortBy(parsed.syncTombstones ?? []),
    feeHeads: sortBy(parsed.feeHeads ?? []),
    classFeeStructures: sortBy(parsed.classFeeStructures ?? []),
    studentFeeAdjustments: sortBy(parsed.studentFeeAdjustments ?? []),
    feePayments: sortBy(parsed.feePayments ?? []),
  });
}
