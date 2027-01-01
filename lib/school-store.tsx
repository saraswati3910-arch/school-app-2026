import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import { AppState } from "react-native";

import {
  EMPTY_SCHOOL_STATE,
  type ActivityEntry,
  type AssessmentPermission,
  type AttendanceRecord,
  type AttendanceStatus,
  type ContinuousAssessmentRecord,
  type ExtraCurricularActivity,
  type ExamRecord,
  type ExamSubject,
  type ExamTerm,
  type MarksPermission,
  type ProxyAssignment,
  type RoutineDay,
  type RoutineEntry,
  type SchoolClass,
  canTeacherEditMarks,
  canTeacherEditAssessment,
  normalizeAssessmentSubject,
  type SchoolIdentity,
  DEFAULT_SCHOOL_IDENTITY,
  type SchoolState,
  type Student,
  type SyncEntityType,
  type Teacher,
  getSchoolStateFingerprint,
  getTodayKey,
  mergeCloudAttendanceRecords,
  mergeSchoolStates,
  parseSchoolState,
} from "@/lib/school-data";
import { promoteSchoolState } from "@/lib/school-operations";
import { INITIAL_STUDENTS, STUDENT_IMPORT_VERSION } from "@/lib/imported-students";
import { INITIAL_ROUTINE_TEACHERS, mergeVerifiedRoutineEntries, ROUTINE_IMPORT_VERSION } from "@/lib/class-routine";
import { EXAM_SUBJECT_IMPORT_VERSION, mergeCurriculumSubjects } from "@/lib/exam-subjects";
import { startOAuthLogin } from "@/constants/oauth";
import { useAuth } from "@/hooks/use-auth";
import { trpc } from "@/lib/trpc";
import { registerForSchoolNoticePush, scheduleAttendanceReminder } from "@/lib/school-notice-push";
import { getSchoolPushRegistrationKey } from "@/lib/push-registration";
import { loadActiveWorkspaceKey, subscribeActiveWorkspace } from "@/lib/active-workspace";

const STORAGE_KEY = "school-class-admin-v1";

type SchoolNoticeItem = {
  id: number;
  workspaceId: number;
  title: string;
  body: string;
  authorEmail: string;
  audience: "all" | "teachers" | "guardians";
  attachment: null | { id: number; fileName: string; mimeType: string; byteSize: number };
  createdAt: Date;
  updatedAt: Date;
};

type StudentInput = Omit<Student, "id" | "createdAt" | "updatedAt">;
type StudentBulkPatch = Partial<Pick<Student, "dateOfBirth" | "parentNames" | "guardianName" | "guardianPhone" | "address" | "notes">>;
type TeacherInput = Omit<Teacher, "id" | "createdAt" | "updatedAt">;
type ProxyAssignmentInput = Omit<ProxyAssignment, "id" | "createdAt" | "updatedAt">;
type ProxyBatchInput = {
  date: string;
  term: string;
  day: RoutineDay;
  absentTeacherId: string;
  assignments: Array<{
    classNumber: SchoolClass;
    period: string;
    coverTeacherId: string;
    coverTeacherName?: string;
    manualOverride: boolean;
  }>;
};
type RoutineEntryInput = Omit<RoutineEntry, "id" | "createdAt" | "updatedAt">;
type ExamSubjectInput = Omit<ExamSubject, "id" | "createdAt" | "updatedAt">;
type ContinuousAssessmentInput = Omit<ContinuousAssessmentRecord, "id" | "createdAt" | "updatedAt">;

type SchoolDataContextValue = {
  state: SchoolState;
  schoolIdentity: SchoolIdentity;
  updateSchoolIdentity: (input: SchoolIdentity) => void;
  isLoading: boolean;
  addStudent: (input: StudentInput) => Promise<void>;
  updateStudent: (id: string, input: StudentInput) => void;
  bulkUpdateStudents: (ids: string[], patch: StudentBulkPatch) => void;
  deleteStudent: (id: string) => Promise<void>;
  addTeacher: (input: TeacherInput) => Teacher;
  updateTeacher: (id: string, input: TeacherInput) => Teacher;
  deleteTeacher: (id: string) => void;
  saveAttendance: (classNumber: SchoolClass, date: string, marks: Record<string, AttendanceStatus>, routine?: { term: string; day: RoutineDay }, absenceReasons?: Record<string, string>) => Promise<AttendanceRecord>;
  mergeCloudAttendance: (records: AttendanceRecord[]) => void;
  saveRoutineEntry: (input: RoutineEntryInput) => void;
  saveRoutineEntriesBulk: (inputs: RoutineEntryInput[]) => void;
  deleteRoutineEntry: (id: string) => void;
  addProxyAssignment: (input: ProxyAssignmentInput) => void;
  deleteProxyAssignment: (id: string) => void;
  saveProxyAssignments: (input: ProxyBatchInput) => Promise<number>;
  removeProxyAssignmentSecure: (id: string) => Promise<void>;
  recordActivity: (entry: Pick<ActivityEntry, "category" | "message">) => void;
  addExamSubject: (input: ExamSubjectInput) => void;
  updateExamSubject: (id: string, input: ExamSubjectInput) => void;
  deleteExamSubject: (id: string) => void;
  saveExamMarks: (studentId: string, classNumber: SchoolClass, term: ExamTerm, marks: Record<string, number>, components?: Pick<ExamRecord, "internalMarks" | "externalMarks" | "finalMarks">) => ExamRecord;
  saveSubjectMarks: (classNumber: SchoolClass, term: ExamTerm, subjectId: string, marksByStudent: Record<string, number | null>, component?: "internal" | "participation" | "project" | "practical" | "projectPractical" | "internalExam" | "external" | "final") => Promise<void>;
  saveContinuousAssessment: (input: ContinuousAssessmentInput) => Promise<ContinuousAssessmentRecord>;
  saveContinuousAssessmentsBulk: (inputs: ContinuousAssessmentInput[]) => Promise<ContinuousAssessmentRecord[]>;
  saveExtraCurricularSelections: (classNumber: SchoolClass, activity: ExtraCurricularActivity, academicYear: string, studentIds: string[]) => void;
  assignMarksPermission: (input: Omit<MarksPermission, "id" | "createdAt" | "updatedAt">) => void;
  assignMarksPermissionsBulk: (inputs: Array<Omit<MarksPermission, "id" | "createdAt" | "updatedAt">>) => number;
  removeMarksPermission: (id: string) => void;
  canEditMarks: (classNumber: SchoolClass, term: ExamTerm, subjectId: string) => boolean;
  assignAssessmentPermissionsBulk: (inputs: Array<Omit<AssessmentPermission, "id" | "createdAt" | "updatedAt">>) => number;
  removeAssessmentPermission: (id: string) => void;
  canEditAssessment: (classNumber: SchoolClass, term: ExamTerm, subject: string) => boolean;
  promoteStudents: (fromYear: string, toYear: string, retainedStudentIds?: string[]) => void;
  replaceState: (next: SchoolState) => void;
  saveAccountingData: (input: Partial<Pick<SchoolState, "feeHeads" | "classFeeStructures" | "studentFeeAdjustments" | "feePayments">>) => Promise<SchoolState>;
  assignTeacherAccess: (teacher: Teacher) => Promise<void>;
  removeTeacherAccess: (email: string) => Promise<void>;
  access: {
    role: "admin" | "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "guardian" | "principal" | "accountant" | "local" | "unassigned";
    teacherName?: string;
    teacherId?: string;
    homeClass?: SchoolClass;
    email?: string;
    workspaceKey?: string;
    pushStatus?: string | null;
    registerPushNotifications: () => Promise<void>;
    sharedGuest: boolean;
    isAdministrator: boolean;
    canManageSchool: boolean;
    canManageAccounting: boolean;
    isAccountant: boolean;
    canRecordAttendance: (classNumber: SchoolClass, term: string, day: RoutineDay) => boolean;
    canEditStudentDetails: (classNumber: SchoolClass) => boolean;
    canEditMarks: (classNumber: SchoolClass, term: ExamTerm, subjectId: string) => boolean;
    canEditAssessment: (classNumber: SchoolClass, term: ExamTerm, subject: string) => boolean;
  };
  notices: {
    items: SchoolNoticeItem[];
    unreadCount: number;
    isUnread: (id: number) => boolean;
    activeAlert: SchoolNoticeItem | undefined;
    dismissActiveAlert: () => void;
    markAllAsRead: () => void;
  };
  cloudSync: {
    isAuthenticated: boolean;
    isSyncing: boolean;
    accessLoading: boolean;
    accessError?: string;
    retryAccess: () => Promise<void>;
    status: "local" | "syncing" | "synced" | "error" | "sign-in";
    detail: string;
    syncNow: () => Promise<void>;
  };
};

const SchoolDataContext = createContext<SchoolDataContextValue | undefined>(undefined);

const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const now = () => new Date().toISOString();

function appendActivity(previous: SchoolState, entry: Omit<ActivityEntry, "id" | "createdAt" | "updatedAt">) {
  const timestamp = now();
  const activity: ActivityEntry = { ...entry, id: makeId("activity"), createdAt: timestamp, updatedAt: timestamp };
  return [activity, ...(previous.activityEntries ?? [])].slice(0, 500);
}

function appendTombstones(
  previous: SchoolState,
  records: { entityType: SyncEntityType; recordId: string; deletedAt: string }[],
) {
  const tombstones = new Map(
    (previous.syncTombstones ?? []).map((tombstone) => [
      `${tombstone.entityType}:${tombstone.recordId}`,
      tombstone,
    ]),
  );
  records.forEach((record) => tombstones.set(`${record.entityType}:${record.recordId}`, record));
  return [...tombstones.values()];
}

function sharedGuestDisplayState(state: SchoolState): SchoolState {
  return {
    ...state,
    students: state.students.map((student) => ({
      ...student,
      dateOfBirth: "",
      parentNames: "",
      guardianName: "",
      guardianPhone: "",
      address: undefined,
      notes: undefined,
    })),
    teachers: state.teachers.map((teacher) => ({
      ...teacher,
      loginEmail: undefined,
      accessRole: undefined,
      notes: undefined,
    })),
    examSubjects: [],
    examRecords: [],
    marksPermissions: [],
    assessmentPermissions: [],
    activityEntries: [],
  };
}

function classTeacherDisplayState(state: SchoolState, teacherId?: string | null): SchoolState {
  const teacher = state.teachers.find((item) => item.id === teacherId);
  if (!teacherId) {
    return {
      ...EMPTY_SCHOOL_STATE,
      schoolIdentity: state.schoolIdentity,
      academicYear: state.academicYear,
      students: state.students,
    };
  }

  const homeClass = teacher?.homeClass;
  const marksPermissions = (state.marksPermissions ?? []).filter((item) => item.teacherId === teacherId);
  const assessmentPermissions = (state.assessmentPermissions ?? []).filter((item) => item.teacherId === teacherId);
  // Teachers can view the full student register; only marks/assessment
  // records remain scoped by their explicit class-subject permissions.
  const studentIds = new Set(state.students.map((student) => student.id));
  // Complete timetable and staff names are needed for safe automatic proxy
  // suggestions (a teacher may be teaching in another class at the same time).
  const classRoutines = state.routineEntries;
  const promotionHistory = (state.promotionHistory ?? [])
    .map((record) => ({
      ...record,
      promotedStudentIds: record.promotedStudentIds.filter((id) => studentIds.has(id)),
      retainedStudentIds: record.retainedStudentIds.filter((id) => studentIds.has(id)),
      graduatingStudentIds: record.graduatingStudentIds.filter((id) => studentIds.has(id)),
    }))
    .filter((record) => record.promotedStudentIds.length || record.retainedStudentIds.length || record.graduatingStudentIds.length);
  const assignedSubjectIds = new Set(marksPermissions.map((item) => item.subjectId));
  const ownHomeClassSubjectIds = new Set(state.examSubjects
    .filter((subject) => subject.classNumber === homeClass && (teacher?.subject ?? "").split(/[,;/|]+/).some((name) => name.trim().toLocaleLowerCase() === subject.name.trim().toLocaleLowerCase()))
    .map((subject) => subject.id));
  const permittedSubjectIds = new Set([...assignedSubjectIds, ...ownHomeClassSubjectIds]);
  const filterMarks = (marks?: Record<string, number>, allowedSubjectIds?: Set<string>) =>
    marks ? Object.fromEntries(Object.entries(marks).filter(([id]) => allowedSubjectIds?.has(id))) : undefined;

  return {
    ...state,
    // Full student information is visible in every class. Edit permissions
    // remain restricted by canEditStudentDetails and the server mutations.
    students: state.students,
    teachers: state.teachers.map((item) => ({ ...item, loginEmail: undefined, accessRole: undefined, notes: undefined })),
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
      (subject.classNumber === homeClass && ownHomeClassSubjectIds.has(subject.id)) ||
      (assignedSubjectIds.has(subject.id) && marksPermissions.some((permission) =>
        permission.classNumber === subject.classNumber && permission.subjectId === subject.id,
      )),
    ),
    examRecords: state.examRecords
      .filter((record) => {
        if (!studentIds.has(record.studentId)) return false;
        if (homeClass !== undefined && record.classNumber === homeClass) return permittedSubjectIds.size > 0;
        return marksPermissions.some((permission) =>
          permission.classNumber === record.classNumber && permission.term === record.term,
        );
      })
      .map((record) => {
        const allowedSubjectIds = new Set([
          ...marksPermissions
            .filter((permission) => permission.classNumber === record.classNumber && permission.term === record.term)
            .map((permission) => permission.subjectId),
          ...(record.classNumber === homeClass ? [...ownHomeClassSubjectIds] : []),
        ]);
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

export function SchoolDataProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<SchoolState>(EMPTY_SCHOOL_STATE);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const stateRef = useRef<SchoolState>(EMPTY_SCHOOL_STATE);
  const lastSyncedFingerprint = useRef("");
  const syncInProgress = useRef(false);
  // Multiple callers (auto-sync, foreground refresh, and a fee save) must wait
  // for the same active sync instead of treating it as already completed.
  const syncPromiseRef = useRef<Promise<void> | null>(null);
  const automaticRetryAt = useRef(0);
  const automaticRetryDelay = useRef(2000);
  const knownNoticeIds = useRef<Set<number> | null>(null);
  const pushRegistrationKey = useRef("");
  const [unreadNoticeIds, setUnreadNoticeIds] = useState<number[]>([]);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const cloudSchoolQuery = trpc.schoolSync.get.useQuery(undefined, {
    enabled: isAuthenticated && !isLoading,
    // Keep every signed-in device aligned with the shared school workspace.
    // Background polling pauses when the app is not active; focus/resume refreshes it.
    // Refresh the shared school register every five seconds while the app is active.
    // A foreground refresh also runs when the user returns to the app.
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    // Render Free may take time to wake after inactivity. Retry transient
    // cold-start/network failures so the school register can recover itself.
    retry: (failureCount) => failureCount < 4,
    retryDelay: (attempt) => Math.min(2000 * 2 ** attempt, 15000),
  });
  const cloudSchoolUpsert = trpc.schoolSync.upsert.useMutation();
  const workspaceIdentityUpdate = trpc.schoolWorkspaces.updateIdentity.useMutation();
  const schoolAccessQuery = trpc.schoolAccess.me.useQuery(undefined, {
    enabled: isAuthenticated && !isLoading,
    refetchOnWindowFocus: false,
    // Workspace access can fail transiently while the free API instance wakes.
    retry: (failureCount) => failureCount < 4,
    retryDelay: (attempt) => Math.min(2000 * 2 ** attempt, 15000),
  });
  const assignSchoolAccess = trpc.schoolAccess.assignTeacher.useMutation();
  const removeSchoolAccess = trpc.schoolAccess.removeTeacher.useMutation();
  const schoolAttendanceSave = trpc.schoolAttendance.save.useMutation();
  const schoolProxySaveBatch = trpc.schoolProxy.saveBatch.useMutation();
  const schoolProxyRemove = trpc.schoolProxy.remove.useMutation();
  const schoolStudentCreate = trpc.schoolStudents.create.useMutation();
  const schoolStudentUpdate = trpc.schoolStudents.updateDetails.useMutation();
  const schoolStudentArchive = trpc.schoolStudents.archive.useMutation();
  const schoolStudentBulkUpdate = trpc.schoolStudents.bulkUpdateDetails.useMutation();
  const schoolMarksSave = trpc.schoolMarks.save.useMutation();
  const schoolAssessmentSave = trpc.schoolAssessment.save.useMutation();
  const schoolAssessmentBatchSave = trpc.schoolAssessment.saveBatch.useMutation();
  const registerNoticeDevice = trpc.schoolNotices.registerDevice.useMutation();
  const schoolNoticesQuery = trpc.schoolNotices.list.useQuery(undefined, {
    enabled: isAuthenticated && !isLoading,
    refetchInterval: 8000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    retry: false,
  });

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const refreshSchoolAccessRef = useRef(schoolAccessQuery.refetch);
  const refreshCloudSchoolRef = useRef(cloudSchoolQuery.refetch);
  refreshSchoolAccessRef.current = schoolAccessQuery.refetch;
  refreshCloudSchoolRef.current = cloudSchoolQuery.refetch;
  const activeWorkspaceKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    let mounted = true;
    const refreshWorkspace = (workspaceKey: string | null) => {
      const previousWorkspaceKey = activeWorkspaceKeyRef.current;
      activeWorkspaceKeyRef.current = workspaceKey;

      // The first persisted workspace selection is initialization, not a
      // switch. Never erase the restored school register for null -> key.
      // Only a change from one known workspace to another resets the view.
      if (previousWorkspaceKey !== null && previousWorkspaceKey !== workspaceKey) {
        stateRef.current = EMPTY_SCHOOL_STATE;
        setState(EMPTY_SCHOOL_STATE);
        lastSyncedFingerprint.current = "";
      }
      void refreshSchoolAccessRef.current();
      void refreshCloudSchoolRef.current();
    };
    void loadActiveWorkspaceKey().then((workspaceKey) => {
      if (!mounted) return;
      // If a selection event arrived while storage was loading, keep the
      // event's newer key rather than replacing it with the initial read.
      if (activeWorkspaceKeyRef.current === null) activeWorkspaceKeyRef.current = workspaceKey;
      void refreshSchoolAccessRef.current();
      void refreshCloudSchoolRef.current();
    });
    const unsubscribe = subscribeActiveWorkspace(refreshWorkspace);
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [isLoading]);

  useEffect(() => {
    let isMounted = true;

    async function loadSchoolData() {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        const loaded = stored ? parseSchoolState(JSON.parse(stored)) : EMPTY_SCHOOL_STATE;
        const tombstones = new Set(
          (loaded.syncTombstones ?? []).map((tombstone) => `${tombstone.entityType}:${tombstone.recordId}`),
        );
        let next = loaded;
        if (loaded.studentImportVersion !== STUDENT_IMPORT_VERSION) {
          next = {
            ...next,
            students: [
              ...next.students,
              ...INITIAL_STUDENTS.filter(
                (student) =>
                  !next.students.some((existing) => existing.id === student.id) &&
                  !tombstones.has(`student:${student.id}`),
              ),
            ],
            studentImportVersion: STUDENT_IMPORT_VERSION,
          };
        }
        if (loaded.routineImportVersion !== ROUTINE_IMPORT_VERSION) {
          next = {
            ...next,
            teachers: [
              ...next.teachers,
              ...INITIAL_ROUTINE_TEACHERS.filter(
                (teacher) =>
                  !next.teachers.some((existing) => existing.id === teacher.id) &&
                  !tombstones.has(`teacher:${teacher.id}`),
              ),
            ],
            routineEntries: mergeVerifiedRoutineEntries(next.routineEntries).filter(
              (entry) => !tombstones.has(`routine:${entry.id}`),
            ),
            routineImportVersion: ROUTINE_IMPORT_VERSION,
          };
        }
        if (loaded.examSubjectImportVersion !== EXAM_SUBJECT_IMPORT_VERSION) {
          next = {
            ...next,
            examSubjects: mergeCurriculumSubjects(next.examSubjects).filter(
              (subject) => !tombstones.has(`exam-subject:${subject.id}`),
            ),
            examSubjectImportVersion: EXAM_SUBJECT_IMPORT_VERSION,
          };
        }
        stateRef.current = next;
        if (isMounted) setState(next);
        if (
          loaded.studentImportVersion !== STUDENT_IMPORT_VERSION ||
          loaded.routineImportVersion !== ROUTINE_IMPORT_VERSION ||
          loaded.examSubjectImportVersion !== EXAM_SUBJECT_IMPORT_VERSION
        ) {
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        }
      } catch {
        stateRef.current = EMPTY_SCHOOL_STATE;
        if (isMounted) setState(EMPTY_SCHOOL_STATE);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void loadSchoolData();
    return () => {
      isMounted = false;
    };
  }, []);

  const notices = (schoolNoticesQuery.data ?? []) as SchoolNoticeItem[];

  const registerPushNotifications = useCallback(async () => {
    const access = schoolAccessQuery.data;
    if (!isAuthenticated || !access?.email) {
      setPushStatus("Sign in to the school account first, then register this phone for notifications.");
      return;
    }
    const assignedHomeClass = access.teacherId
      ? stateRef.current.teachers.find((teacher) => teacher.id === access.teacherId)?.homeClass
      : undefined;
    const registrationKey = getSchoolPushRegistrationKey({ ...access, homeClass: assignedHomeClass });
    if (pushRegistrationKey.current === registrationKey) {
      await scheduleAttendanceReminder(access.role === "guardian" || access.role === "principal" ? undefined : assignedHomeClass);
      setPushStatus("Push notifications are enabled.");
      return;
    }
    setPushStatus("Registering this phone for push notifications…");
    try {
      const device = await registerForSchoolNoticePush();
      if (!device) {
        setPushStatus("Notifications are off or unavailable. Enable permission in system settings and try again.");
        return;
      }
      await registerNoticeDevice.mutateAsync(device);
      await scheduleAttendanceReminder(access.role === "guardian" || access.role === "principal" ? undefined : assignedHomeClass);
      pushRegistrationKey.current = registrationKey;
      setPushStatus("Push notifications are enabled.");
    } catch (error) {
      console.warn("[School push] registration failed", error);
      setPushStatus(error instanceof Error ? error.message : "Push registration failed. Check notification permission and app project configuration.");
      throw error;
    }
  }, [isAuthenticated, registerNoticeDevice, schoolAccessQuery.data, state.teachers]);

  useEffect(() => {
    if (!isAuthenticated || !schoolAccessQuery.data?.email) {
      pushRegistrationKey.current = "";
      return;
    }
    void registerPushNotifications().catch(() => undefined);
  }, [isAuthenticated, registerPushNotifications, schoolAccessQuery.data?.email]);

  useEffect(() => {
    const currentIds = new Set(notices.map((notice) => notice.id));
    if (!knownNoticeIds.current) {
      knownNoticeIds.current = currentIds;
      return;
    }
    const newIds = notices.filter((notice) => !knownNoticeIds.current?.has(notice.id)).map((notice) => notice.id);
    if (newIds.length) setUnreadNoticeIds((previous) => Array.from(new Set([...newIds, ...previous])));
    knownNoticeIds.current = currentIds;
  }, [notices]);

  const commit = useCallback((updater: (previous: SchoolState) => SchoolState) => {
    setState((previous) => {
      const next = updater(previous);
      stateRef.current = next;
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const syncNow = useCallback(async () => {
    if (!isAuthenticated) {
      await startOAuthLogin();
      return;
    }
    if (isLoading) return;

    // A foreground refresh may already be syncing when a fee receipt is saved.
    // Wait for it, then run one more pass if that save was not part of the
    // state snapshot confirmed by the active request.
    const activeSync = syncPromiseRef.current;
    if (activeSync) {
      await activeSync;
      const latestFingerprint = getSchoolStateFingerprint(stateRef.current);
      if (
        latestFingerprint !== lastSyncedFingerprint.current &&
        Date.now() >= automaticRetryAt.current
      ) {
        await syncNow();
      }
      return;
    }

    syncInProgress.current = true;
    setIsSyncing(true);
    setSyncError(null);

    const syncTask = (async () => {
      try {
        const accessResponse = await schoolAccessQuery.refetch({ throwOnError: true, cancelRefetch: false });
        const role = accessResponse.data?.role;
        if (!role) throw new Error("School workspace access has not been assigned.");
        const response = await cloudSchoolQuery.refetch({ throwOnError: true, cancelRefetch: false });
        const localState = stateRef.current;
        const remoteState = response.data?.state ? parseSchoolState(response.data.state) : null;
        const accountingFields = {
          feeHeads: localState.feeHeads ?? [],
          classFeeStructures: localState.classFeeStructures ?? [],
          studentFeeAdjustments: localState.studentFeeAdjustments ?? [],
          feePayments: localState.feePayments ?? [],
        };
        const mergedState = role === "admin" && remoteState
          ? mergeSchoolStates(localState, remoteState)
          : role === "accountant"
            ? { ...(remoteState ?? EMPTY_SCHOOL_STATE), ...accountingFields }
            : remoteState ?? localState;
        const mergedFingerprint = getSchoolStateFingerprint(mergedState);
        const remoteFingerprint = remoteState ? getSchoolStateFingerprint(remoteState) : "";
        let confirmedState = mergedState;

        const localAccountingFingerprint = JSON.stringify(accountingFields);
        const remoteAccountingFingerprint = JSON.stringify({
          feeHeads: remoteState?.feeHeads ?? [],
          classFeeStructures: remoteState?.classFeeStructures ?? [],
          studentFeeAdjustments: remoteState?.studentFeeAdjustments ?? [],
          feePayments: remoteState?.feePayments ?? [],
        });
        if ((role === "admin" && (!remoteState || mergedFingerprint !== remoteFingerprint)) ||
            (role === "accountant" && (!remoteState || localAccountingFingerprint !== remoteAccountingFingerprint))) {
          const result = await cloudSchoolUpsert.mutateAsync({
            state: mergedState,
            stateUpdatedAt: now(),
          });
          confirmedState = mergeSchoolStates(mergedState, parseSchoolState(result.state));
        }

        // Remember the exact state confirmed by the server, not any newer local
        // edits made while the network request was in flight. The waiting caller
        // above will initiate another pass for those newer edits.
        const confirmedFingerprint = getSchoolStateFingerprint(confirmedState);
        const latestLocalState = stateRef.current;
        const reconciledState = role === "admin"
          ? mergeSchoolStates(latestLocalState, confirmedState)
          : confirmedState;
        if (getSchoolStateFingerprint(reconciledState) !== getSchoolStateFingerprint(latestLocalState)) {
          stateRef.current = reconciledState;
          setState(reconciledState);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(reconciledState));
        }
        lastSyncedFingerprint.current = confirmedFingerprint;
        automaticRetryAt.current = 0;
        automaticRetryDelay.current = 2000;
      } catch (error) {
        const cancellation = error as { name?: string; message?: string };
        const cancellationName = cancellation?.name?.toLowerCase() ?? "";
        const cancellationMessage = cancellation?.message?.toLowerCase() ?? "";
        if (cancellationName.includes("cancel") || cancellationName === "aborterror" || cancellationMessage.includes("cancelled") || cancellationMessage.includes("canceled")) {
          // Keep local data and let the next foreground/polling sync retry quietly.
          return;
        }
        automaticRetryAt.current = Date.now() + automaticRetryDelay.current;
        automaticRetryDelay.current = Math.min(automaticRetryDelay.current * 2, 60_000);
        const message = error instanceof Error ? error.message : "Cloud sync could not be completed.";
        setSyncError(
          message.includes("not been added") || message.includes("not been assigned")
            ? "This Gmail has not been added by the school administrator."
            : `Cloud sync failed: ${message}. Your updates remain saved on this device.`,
        );
      } finally {
        syncInProgress.current = false;
        setIsSyncing(false);
      }
    })();

    syncPromiseRef.current = syncTask;
    try {
      await syncTask;
    } finally {
      if (syncPromiseRef.current === syncTask) syncPromiseRef.current = null;
    }
  }, [cloudSchoolQuery, cloudSchoolUpsert, isAuthenticated, isLoading, schoolAccessQuery]);

  const retrySchoolAccess = useCallback(async () => {
    const result = await schoolAccessQuery.refetch({ throwOnError: true, cancelRefetch: false });
    if (!result.data?.role) throw new Error("The signed-in account has no assigned school role.");
    await syncNow();
  }, [schoolAccessQuery.refetch, syncNow]);

  const schoolFingerprint = useMemo(() => getSchoolStateFingerprint(state), [state]);
  const workspaceIdentity: SchoolIdentity = schoolAccessQuery.data?.workspaceName
    ? { ...(state.schoolIdentity ?? DEFAULT_SCHOOL_IDENTITY), name: schoolAccessQuery.data.workspaceName, address: schoolAccessQuery.data.workspaceAddress ?? "", logoUrl: schoolAccessQuery.data.workspaceLogoUrl ?? state.schoolIdentity?.logoUrl }
    : state.schoolIdentity ?? DEFAULT_SCHOOL_IDENTITY;
  const accessRole = isAuthenticated ? schoolAccessQuery.data?.role ?? "unassigned" : "local";
  const isSharedGuest = schoolAccessQuery.data?.sharedGuest === true;
  const displayState = useMemo(() => {
    if (isSharedGuest) return sharedGuestDisplayState(state);
    // Never render a previous account's full register while the newly signed-in
    // member's school role is still loading.
    if (isAuthenticated && !schoolAccessQuery.data) {
      return { ...EMPTY_SCHOOL_STATE, schoolIdentity: state.schoolIdentity };
    }
    if (accessRole === "accountant") {
      return {
        ...EMPTY_SCHOOL_STATE,
        schoolIdentity: state.schoolIdentity,
        academicYear: state.academicYear,
        students: state.students.map((student) => ({ ...student, dateOfBirth: "", parentNames: "", guardianName: student.guardianName ?? "", guardianPhone: "", address: undefined, notes: undefined })),
        feeHeads: state.feeHeads ?? [],
        classFeeStructures: state.classFeeStructures ?? [],
        studentFeeAdjustments: state.studentFeeAdjustments ?? [],
        feePayments: state.feePayments ?? [],
      };
    }
    if (accessRole === "class_teacher" || accessRole === "attendance_class_teacher") {
      return classTeacherDisplayState(state, schoolAccessQuery.data?.teacherId);
    }
    return state;
  }, [accessRole, isAuthenticated, isSharedGuest, schoolAccessQuery.data, state]);
  const isAdministrator = accessRole === "admin";
  const canManageSchool = !isAuthenticated || isAdministrator;
  const canRecordAttendance = useCallback(
    (classNumber: SchoolClass, term: string, day: RoutineDay) => {
      if (!isAuthenticated || isAdministrator || accessRole === "principal") return true;
      if (
        accessRole !== "class_teacher" &&
        accessRole !== "attendance_class_teacher" &&
        accessRole !== "attendance_teacher"
      ) return false;
      if (!schoolAccessQuery.data?.teacherId) return false;
      return state.teachers.some(
        (teacher) => teacher.id === schoolAccessQuery.data?.teacherId && teacher.homeClass === classNumber,
      );
    },
    [accessRole, isAdministrator, isAuthenticated, schoolAccessQuery.data?.teacherId, state.routineEntries, state.teachers],
  );
  const canEditStudentDetails = useCallback(
    (classNumber: SchoolClass) => {
      if (isSharedGuest) return false;
      if (!isAuthenticated || isAdministrator) return true;
      if (accessRole !== "class_teacher" && accessRole !== "attendance_class_teacher" || !schoolAccessQuery.data?.teacherId) return false;
      return state.teachers.some((teacher) => teacher.id === schoolAccessQuery.data?.teacherId && teacher.homeClass === classNumber);
    },
    [accessRole, isAdministrator, isAuthenticated, isSharedGuest, schoolAccessQuery.data?.teacherId, state.teachers],
  );

  // Apply updates written by other signed-in devices to this device's local view.
  // Admins merge by each record's updatedAt so concurrent/offline edits are retained;
  // restricted staff/guardian accounts take the server-projected workspace state.
  useEffect(() => {
    const role = schoolAccessQuery.data?.role;
    const remoteValue = cloudSchoolQuery.data?.state;
    if (!isAuthenticated || isLoading || !role || !remoteValue || syncInProgress.current) return;

    const remoteState = parseSchoolState(remoteValue);
    const localState = stateRef.current;
    const accountantLocalState = {
      ...EMPTY_SCHOOL_STATE,
      schoolIdentity: remoteState.schoolIdentity,
      academicYear: remoteState.academicYear,
      students: remoteState.students,
      feeHeads: localState.feeHeads ?? [],
      classFeeStructures: localState.classFeeStructures ?? [],
      studentFeeAdjustments: localState.studentFeeAdjustments ?? [],
      feePayments: localState.feePayments ?? [],
    };
    const nextState = role === "admin"
      ? mergeSchoolStates(localState, remoteState)
      : role === "accountant"
        ? mergeSchoolStates(accountantLocalState, remoteState)
        : remoteState;

    if (getSchoolStateFingerprint(nextState) === getSchoolStateFingerprint(localState)) return;

    stateRef.current = nextState;
    setState(nextState);
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextState)).catch((error) => {
      console.warn("[School sync] Could not cache refreshed cloud state locally:", error);
    });
  }, [
    cloudSchoolQuery.data,
    cloudSchoolQuery.dataUpdatedAt,
    isAuthenticated,
    isLoading,
    schoolAccessQuery.data?.role,
  ]);

  useEffect(() => {
    if (!isAuthenticated) {
      lastSyncedFingerprint.current = "";
      automaticRetryAt.current = 0;
      automaticRetryDelay.current = 2000;
      return;
    }
    if (isLoading || isSyncing || schoolFingerprint === lastSyncedFingerprint.current) return;
    const remainingBackoff = Math.max(0, automaticRetryAt.current - Date.now());
    const timeout = setTimeout(() => void syncNow(), Math.max(650, remainingBackoff));
    return () => clearTimeout(timeout);
  }, [isAuthenticated, isLoading, isSyncing, schoolFingerprint, syncNow]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && isAuthenticated) void syncNow();
    });
    return () => subscription.remove();
  }, [isAuthenticated, syncNow]);

  const value = useMemo<SchoolDataContextValue>(
    () => ({
      state: displayState,
       schoolIdentity: workspaceIdentity,
      updateSchoolIdentity: (input) => {
        if (!isAdministrator) return;
        const name = input.name.trim();
        const address = input.address.trim();
        if (!name || !address) return;
        const logoUrl = input.logoUrl?.trim() || undefined;
        const identity = { name, address, logoUrl, academicYear: input.academicYear?.trim() || undefined, examinationDate: input.examinationDate?.trim() || undefined, principalName: input.principalName?.trim() || undefined, classTeacherName: input.classTeacherName?.trim() || undefined, principalSignatureUrl: input.principalSignatureUrl?.trim() || undefined, classTeacherSignatureUrl: input.classTeacherSignatureUrl?.trim() || undefined };
        commit((previous) => ({
          ...previous,
          schoolIdentity: identity,
        }));
        if (isAuthenticated) void workspaceIdentityUpdate.mutateAsync({ schoolName: name, address, logoUrl }).catch(() => undefined);
      },
      isLoading,
      addStudent: async (input) => {
        if (isAuthenticated) {
          const result = await schoolStudentCreate.mutateAsync(input);
          const confirmed = parseSchoolState(result.state);
          stateRef.current = confirmed;
          setState(confirmed);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(confirmed));
          return;
        }
        commit((previous) => {
          const timestamp = now();
          return {
            ...previous,
            students: [...previous.students, { ...input, id: makeId("student"), createdAt: timestamp, updatedAt: timestamp }],
            activityEntries: appendActivity(previous, { category: "student", message: `Added student ${input.fullName} in Class ${input.classNumber}.`, actorEmail: user?.email ?? undefined }),
          };
        });
      },
      updateStudent: (id, input) => {
        commit((previous) => ({
          ...previous,
          students: previous.students.map((student) =>
            student.id === id ? { ...student, ...input, updatedAt: now() } : student,
          ),
          activityEntries: appendActivity(previous, {
            category: "student",
            message: `Updated student ${input.fullName} in Class ${input.classNumber}.`,
            actorEmail: user?.email ?? undefined,
          }),
        }));
        if (isAuthenticated && (accessRole === "class_teacher" || accessRole === "attendance_class_teacher")) {
          void schoolStudentUpdate.mutateAsync({ studentId: id, patch: input }).then(async (result) => {
            const confirmed = parseSchoolState(result.state);
            stateRef.current = confirmed;
            setState(confirmed);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(confirmed));
          }).catch(() => setSyncError("Student details were saved on this device, but the secure class update could not be completed."));
        }
      },
      bulkUpdateStudents: (ids, patch) => {
        commit((previous) => {
          const selected = new Set(ids);
          const timestamp = now();
          const changed = previous.students.filter((student) => selected.has(student.id));
          if (!changed.length || !Object.keys(patch).length) return previous;
          return {
            ...previous,
            students: previous.students.map((student) => selected.has(student.id) ? { ...student, ...patch, updatedAt: timestamp } : student),
            activityEntries: appendActivity(previous, {
              category: "student",
              message: `Bulk updated ${changed.length} student${changed.length === 1 ? "" : "s"}.`,
              actorEmail: user?.email ?? undefined,
            }),
          };
        });
        if (isAuthenticated && (accessRole === "class_teacher" || accessRole === "attendance_class_teacher")) {
          void schoolStudentBulkUpdate.mutateAsync({ studentIds: ids, patch }).then(async (result) => {
            const confirmed = parseSchoolState(result.state);
            stateRef.current = confirmed;
            setState(confirmed);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(confirmed));
          }).catch(() => setSyncError("The bulk student update could not be synchronized to the shared workspace."));
        }
      },
      deleteStudent: async (id) => {
        if (isAuthenticated) {
          const result = await schoolStudentArchive.mutateAsync({ studentId: id });
          const confirmed = parseSchoolState(result.state);
          stateRef.current = confirmed;
          setState(confirmed);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(confirmed));
          return;
        }
        commit((previous) => ({ ...previous, students: previous.students.map((student) => student.id === id ? { ...student, isActive: false, updatedAt: now() } : student) }));
      },
      addTeacher: (input) => {
        const timestamp = now();
        const teacher = { ...input, id: makeId("teacher"), createdAt: timestamp, updatedAt: timestamp };
        commit((previous) => ({
          ...previous,
          teachers: [...previous.teachers, teacher],
          activityEntries: appendActivity(previous, {
            category: "student",
            message: `Added teacher ${input.fullName}.`,
            actorEmail: user?.email ?? undefined,
          }),
        }));
        return teacher;
      },
      updateTeacher: (id, input) => {
        const existing = stateRef.current.teachers.find((teacher) => teacher.id === id);
        if (!existing) throw new Error("Teacher record was not found.");
        const teacher = { ...existing, ...input, updatedAt: now() };
        commit((previous) => ({
          ...previous,
          teachers: previous.teachers.map((item) => (item.id === id ? teacher : item)),
          activityEntries: appendActivity(previous, {
            category: "student",
            message: `Updated teacher ${input.fullName}.`,
            actorEmail: user?.email ?? undefined,
          }),
        }));
        return teacher;
      },
      deleteTeacher: (id) =>
        commit((previous) => {
          const deletedAt = now();
          const removedProxyIds = previous.proxyAssignments
            .filter((assignment) => assignment.absentTeacherId === id || assignment.coverTeacherId === id)
            .map((assignment) => assignment.id);
          const removedProxyIdSet = new Set(removedProxyIds);
          return {
            ...previous,
            teachers: previous.teachers.filter((teacher) => teacher.id !== id),
            activityEntries: appendActivity(previous, {
              category: "student",
              message: "Removed a teacher and related proxy records.",
              actorEmail: user?.email ?? undefined,
            }),
            proxyAssignments: previous.proxyAssignments.filter((assignment) => !removedProxyIdSet.has(assignment.id)),
            attendanceRecords: previous.attendanceRecords.map((record) => {
              const proxyAssignments = record.proxyAssignments?.filter((assignment) => !removedProxyIdSet.has(assignment.id));
              return proxyAssignments?.length !== record.proxyAssignments?.length
                ? { ...record, proxyAssignments, updatedAt: deletedAt }
                : record;
            }),
            syncTombstones: appendTombstones(previous, [
              { entityType: "teacher", recordId: id, deletedAt },
              ...removedProxyIds.map((recordId) => ({ entityType: "proxy" as const, recordId, deletedAt })),
            ]),
          };
        }),
      saveAttendance: async (classNumber, date, marks, routine, absenceReasons = {}) => {
        if (!canRecordAttendance(classNumber, routine?.term ?? "Term 1", routine?.day ?? "All days")) {
          throw new Error("You may record attendance only for your assigned Home Class.");
        }
        const existing = stateRef.current.attendanceRecords.find(
          (record) => record.classNumber === classNumber && record.date === date,
        );
        const nextRecord: AttendanceRecord = {
          id: existing?.id ?? makeId("attendance"),
          classNumber,
          date,
          marks,
          absenceReasons: Object.fromEntries(Object.entries(absenceReasons).filter(([studentId, reason]) => marks[studentId] === "absent" && reason.trim()).map(([studentId, reason]) => [studentId, reason.trim()])),
          proxyAssignments: stateRef.current.proxyAssignments.filter(
            (assignment) => assignment.classNumber === classNumber && assignment.date === date,
          ),
          updatedByName: user?.name ?? undefined,
          updatedByEmail: user?.email ?? undefined,
          updatedAt: now(),
        };
        commit((previous) => ({
          ...previous,
          attendanceRecords: existing
            ? previous.attendanceRecords.map((record) => (record.id === existing.id ? nextRecord : record))
            : [...previous.attendanceRecords, nextRecord],
          activityEntries: appendActivity(previous, {
            category: "attendance",
            message: `${existing ? "Updated" : "Recorded"} attendance for Class ${classNumber} on ${date}.`,
            actorEmail: user?.email ?? undefined,
          }),
        }));
        if (isAuthenticated && (accessRole === "attendance_teacher" || accessRole === "attendance_class_teacher" || accessRole === "class_teacher" || accessRole === "principal")) {
          if (!routine) throw new Error("Choose the routine term and day before saving attendance.");
          try {
            const result = await schoolAttendanceSave.mutateAsync({
              classNumber,
              date,
              marks,
              absenceReasons,
              term: routine.term,
              day: routine.day,
            });
            const confirmedState = parseSchoolState(result.state);
            stateRef.current = confirmedState;
            setState(confirmedState);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(confirmedState));
            lastSyncedFingerprint.current = getSchoolStateFingerprint(confirmedState);
          } catch (error) {
            setSyncError("Attendance remains saved on this device, but the secure shared-register update was not completed.");
            throw error;
          }
        }
        return nextRecord;
      },
      mergeCloudAttendance: (records) =>
        commit((previous) => ({
          ...previous,
          attendanceRecords: mergeCloudAttendanceRecords(previous.attendanceRecords, records),
        })),
      saveRoutineEntry: (input) =>
        commit((previous) => {
          const existing = previous.routineEntries.find(
            (entry) =>
              entry.classNumber === input.classNumber &&
              entry.term === input.term &&
              entry.day === input.day &&
              entry.period === input.period,
          );
          const nextEntry: RoutineEntry = {
            ...input,
            id: existing?.id ?? makeId("routine"),
            createdAt: existing?.createdAt ?? now(),
            updatedAt: now(),
          };
          return {
            ...previous,
            routineEntries: existing
              ? previous.routineEntries.map((entry) => (entry.id === existing.id ? nextEntry : entry))
              : [...previous.routineEntries, nextEntry],
            activityEntries: appendActivity(previous, {
              category: "routine",
              message: `${existing ? "Updated" : "Added"} routine for Class ${input.classNumber}, Period ${input.period} (${input.term}, ${input.day}).`,
              actorEmail: user?.email ?? undefined,
            }),
          };
        }),
      saveRoutineEntriesBulk: (inputs) =>
        commit((previous) => {
          const routineEntries = [...previous.routineEntries];
          let added = 0;
          let updated = 0;
          for (const input of inputs) {
            const index = routineEntries.findIndex((entry) =>
              entry.classNumber === input.classNumber &&
              entry.term === input.term &&
              entry.day === input.day &&
              entry.period === input.period,
            );
            const existing = index >= 0 ? routineEntries[index] : undefined;
            const timestamp = now();
            const nextEntry: RoutineEntry = {
              ...input,
              id: existing?.id ?? makeId("routine"),
              createdAt: existing?.createdAt ?? timestamp,
              updatedAt: timestamp,
            };
            if (index >= 0) {
              routineEntries[index] = nextEntry;
              updated += 1;
            } else {
              routineEntries.push(nextEntry);
              added += 1;
            }
          }
          return {
            ...previous,
            routineEntries,
            activityEntries: appendActivity(previous, {
              category: "routine",
              message: `Bulk imported ${inputs.length} routine periods (${added} new, ${updated} updated).`,
              actorEmail: user?.email ?? undefined,
            }),
          };
        }),
      deleteRoutineEntry: (id) =>
        commit((previous) => {
          const deletedAt = now();
          return {
            ...previous,
            routineEntries: previous.routineEntries.filter((entry) => entry.id !== id),
            activityEntries: appendActivity(previous, {
              category: "routine",
              message: `Removed routine entry ${id}.`,
              actorEmail: user?.email ?? undefined,
            }),
            syncTombstones: appendTombstones(previous, [{ entityType: "routine", recordId: id, deletedAt }]),
          };
        }),
      saveProxyAssignments: async (input) => {
        if (isAuthenticated) {
          const result = await schoolProxySaveBatch.mutateAsync(input);
          const confirmed = parseSchoolState(result.state);
          stateRef.current = confirmed;
          setState(confirmed);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(confirmed));
          return result.savedCount;
        }
        commit((previous) => {
          const timestamp = now();
          const proxyAssignments = [...previous.proxyAssignments];
          for (const item of input.assignments) {
            const existingIndex = proxyAssignments.findIndex((assignment) =>
              assignment.date === input.date && assignment.classNumber === item.classNumber && assignment.period === item.period,
            );
            const existing = existingIndex >= 0 ? proxyAssignments[existingIndex] : undefined;
            const nextAssignment: ProxyAssignment = {
              ...item,
              id: existing?.id ?? makeId("proxy"),
              date: input.date,
              absentTeacherId: input.absentTeacherId,
              routineTerm: input.term,
              routineDay: input.day,
              createdAt: existing?.createdAt ?? timestamp,
              updatedAt: timestamp,
            };
            if (existingIndex >= 0) proxyAssignments[existingIndex] = nextAssignment;
            else proxyAssignments.push(nextAssignment);
          }
          return {
            ...previous,
            proxyAssignments,
            activityEntries: appendActivity(previous, {
              category: "proxy",
              message: `Saved ${input.assignments.length} proxy period(s) for ${input.absentTeacherId} on ${input.date}.`,
              actorEmail: user?.email ?? undefined,
            }),
          };
        });
        return input.assignments.length;
      },
      removeProxyAssignmentSecure: async (id) => {
        if (isAuthenticated) {
          const result = await schoolProxyRemove.mutateAsync({ assignmentId: id });
          const confirmed = parseSchoolState(result.state);
          stateRef.current = confirmed;
          setState(confirmed);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(confirmed));
          return;
        }
        commit((previous) => ({
          ...previous,
          proxyAssignments: previous.proxyAssignments.filter((assignment) => assignment.id !== id),
          activityEntries: appendActivity(previous, {
            category: "proxy",
            message: `Removed proxy assignment ${id}.`,
            actorEmail: user?.email ?? undefined,
          }),
          attendanceRecords: previous.attendanceRecords.map((record) => ({
            ...record,
            proxyAssignments: record.proxyAssignments?.filter((assignment) => assignment.id !== id),
          })),
        }));
      },
      addProxyAssignment: (input) =>
        commit((previous) => {
          const timestamp = now();
          const nextAssignment = { ...input, id: makeId("proxy"), createdAt: timestamp, updatedAt: timestamp };
          return {
            ...previous,
            proxyAssignments: [...previous.proxyAssignments, nextAssignment],
            activityEntries: appendActivity(previous, {
              category: "proxy",
              message: `Assigned proxy coverage for Class ${nextAssignment.classNumber}, Period ${nextAssignment.period} on ${nextAssignment.date}.`,
              actorEmail: user?.email ?? undefined,
            }),
            attendanceRecords: previous.attendanceRecords.map((record) =>
              record.classNumber === nextAssignment.classNumber && record.date === nextAssignment.date
                ? {
                    ...record,
                    proxyAssignments: [...(record.proxyAssignments ?? []), nextAssignment],
                    updatedAt: timestamp,
                  }
                : record,
            ),
          };
        }),
      deleteProxyAssignment: (id) =>
        commit((previous) => {
          const deletedAt = now();
          return {
            ...previous,
            proxyAssignments: previous.proxyAssignments.filter((assignment) => assignment.id !== id),
            activityEntries: appendActivity(previous, {
              category: "proxy",
              message: `Removed proxy assignment ${id}.`,
              actorEmail: user?.email ?? undefined,
            }),
            attendanceRecords: previous.attendanceRecords.map((record) => ({
              ...record,
              proxyAssignments: record.proxyAssignments?.filter((assignment) => assignment.id !== id),
              updatedAt: record.proxyAssignments?.some((assignment) => assignment.id === id) ? deletedAt : record.updatedAt,
            })),
            syncTombstones: appendTombstones(previous, [{ entityType: "proxy", recordId: id, deletedAt }]),
          };
        }),
      recordActivity: (entry) =>
        commit((previous) => ({
          ...previous,
          activityEntries: appendActivity(previous, { ...entry, actorEmail: user?.email ?? undefined }),
        })),
      addExamSubject: (input) =>
        commit((previous) => {
          const timestamp = now();
          return {
            ...previous,
            examSubjects: [...previous.examSubjects, { ...input, id: makeId("exam-subject"), createdAt: timestamp, updatedAt: timestamp }],
          };
        }),
      updateExamSubject: (id, input) =>
        commit((previous) => ({
          ...previous,
          examSubjects: previous.examSubjects.map((subject) =>
            subject.id === id ? { ...subject, ...input, updatedAt: now() } : subject,
          ),
        })),
      deleteExamSubject: (id) =>
        commit((previous) => {
          const deletedAt = now();
          return {
            ...previous,
            examSubjects: previous.examSubjects.filter((subject) => subject.id !== id),
            examRecords: previous.examRecords.map((record) => {
              const { [id]: removedMark, ...marks } = record.marks;
              return removedMark === undefined ? record : { ...record, marks, updatedAt: deletedAt };
            }),
            syncTombstones: appendTombstones(previous, [{ entityType: "exam-subject", recordId: id, deletedAt }]),
          };
        }),
      saveExamMarks: (studentId, classNumber, term, marks, components) => {
        const existing = stateRef.current.examRecords.find(
          (record) => record.studentId === studentId && record.term === term,
        );
        const nextRecord: ExamRecord = {
          ...(existing ?? {}),
          id: existing?.id ?? makeId("exam-record"),
          studentId,
          classNumber,
          term,
          marks,
          externalMarks: {},
          finalMarks: {},
          ...components,
          updatedAt: now(),
        };
        commit((previous) => ({
          ...previous,
          examRecords: existing
            ? previous.examRecords.map((record) => (record.id === existing.id ? nextRecord : record))
            : [...previous.examRecords, nextRecord],
        }));
        return nextRecord;
      },
      saveSubjectMarks: async (classNumber, term, subjectId, marksByStudent, component = "external") => {
        if (!canManageSchool) {
          if (!isAuthenticated) throw new Error("Sign in is required before saving marks.");
          const currentState = stateRef.current;
          const teacher = currentState.teachers.find((item) => item.id === schoolAccessQuery.data?.teacherId);
          const subject = currentState.examSubjects.find((item) => item.id === subjectId && item.classNumber === classNumber);
          if (!canTeacherEditMarks(currentState.marksPermissions ?? [], schoolAccessQuery.data?.teacherId ?? undefined, classNumber, term, subjectId, teacher, subject?.name)) throw new Error("You may enter marks only for your own subject in your Home Class or a subject explicitly assigned by the administrator.");
        }
        const timestamp = now();
        commit((previous) => {
          const updatedStudentIds = new Set(Object.keys(marksByStudent));
          const existingStudentIds = new Set<string>();
          const examRecords = previous.examRecords.flatMap((record) => {
            if (record.classNumber !== classNumber || record.term !== term || !updatedStudentIds.has(record.studentId)) {
              return [record];
            }
            existingStudentIds.add(record.studentId);
            const mark = marksByStudent[record.studentId];
            const field = component === "internal" ? "internalMarks" : component === "participation" ? "participationMarks" : component === "project" ? "projectMarks" : component === "practical" ? "practicalMarks" : component === "projectPractical" ? "projectPracticalMarks" : component === "internalExam" ? "internalExamMarks" : component === "final" ? "finalMarks" : "externalMarks";
            const nextComponent = { ...(record[field] ?? {}) };
            if (mark === null) delete nextComponent[subjectId]; else nextComponent[subjectId] = mark;
            const nextMarks = { ...record.marks };
            if (component === "external" || component === "final") {
              if (mark === null) delete nextMarks[subjectId]; else nextMarks[subjectId] = mark;
            }
            const nextRecord = { ...record, [field]: nextComponent, ...(component === "external" || component === "final" ? { marks: nextMarks } : {}), updatedAt: timestamp };
            if (["participation", "project", "practical", "projectPractical", "internalExam"].includes(component)) {
              const combined = nextRecord.projectPracticalMarks?.[subjectId];
              const activityParts = classNumber <= 8 && Number.isFinite(combined)
                ? [nextRecord.participationMarks?.[subjectId], combined, nextRecord.internalExamMarks?.[subjectId]]
                : classNumber <= 8
                  ? [nextRecord.participationMarks?.[subjectId], nextRecord.practicalMarks?.[subjectId], nextRecord.projectMarks?.[subjectId], nextRecord.internalExamMarks?.[subjectId]]
                  : [nextRecord.participationMarks?.[subjectId], nextRecord.projectMarks?.[subjectId], nextRecord.internalExamMarks?.[subjectId]];
              const internalMarks = { ...(nextRecord.internalMarks ?? {}) };
              delete internalMarks[subjectId];
              if (activityParts.every((value) => Number.isFinite(value))) internalMarks[subjectId] = activityParts.reduce<number>((a, b) => a + (b ?? 0), 0);
              nextRecord.internalMarks = internalMarks;
            }
            return [nextRecord];
          });
          Object.entries(marksByStudent).forEach(([studentId, mark]) => {
            if (existingStudentIds.has(studentId) || mark === null) return;
            examRecords.push({
              id: makeId("exam-record"),
              studentId,
              classNumber,
              term,
              marks: component === "external" || component === "final" ? { [subjectId]: mark } : {},
              [component === "internal" ? "internalMarks" : component === "participation" ? "participationMarks" : component === "project" ? "projectMarks" : component === "practical" ? "practicalMarks" : component === "projectPractical" ? "projectPracticalMarks" : component === "internalExam" ? "internalExamMarks" : component === "final" ? "finalMarks" : "externalMarks"]: { [subjectId]: mark },
              updatedAt: timestamp,
            });
          });
          return { ...previous, examRecords };
        });
        if (!canManageSchool) {
          const result = await schoolMarksSave.mutateAsync({ classNumber, term, subjectId, marksByStudent, component });
          const synced = parseSchoolState(result.state);
          stateRef.current = synced;
          setState(synced);
          await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
        }
      },
      saveContinuousAssessment: async (input) => {
        if (!isAuthenticated || isSharedGuest || accessRole === "guardian") throw new Error("Only school staff can save continuous assessment.");
        if (!canManageSchool && !canTeacherEditAssessment(stateRef.current.assessmentPermissions ?? [], schoolAccessQuery.data?.teacherId ?? undefined, input.classNumber, input.term ?? "Yearly", input.area)) {
          throw new Error("You are not assigned to enter assessment for this class, subject, and examination term.");
        }
        const timestamp = now();
        const matchingOutcome = (stateRef.current.continuousAssessments ?? []).filter((record) =>
          record.studentId === input.studentId &&
          record.classNumber === input.classNumber &&
          record.framework === input.framework &&
          normalizeAssessmentSubject(record.area) === normalizeAssessmentSubject(input.area) &&
          (record.lesson ?? "") === (input.lesson ?? "") &&
          record.indicator === input.indicator &&
          (record.term ?? "Yearly") === (input.term ?? "Yearly")
        );
        const existing = matchingOutcome.find((record) => record.phase === input.phase && record.assessedDate === input.assessedDate);
        if (!existing && input.phase === "regular" && matchingOutcome.some((record) => record.phase === "regular")) {
          throw new Error("यो सिकाइ उपलब्धिको नियमित मूल्याङ्कन पहिले नै भइसकेको छ। दोहोर्‍याएर नभर्नुहोस्।");
        }
        if (input.phase === "after_support" && !matchingOutcome.some((record) => record.phase === "regular" || record.phase === "after_support")) {
          throw new Error("पुनर्मूल्याङ्कन गर्नुअघि नियमित मूल्याङ्कन सुरक्षित हुनुपर्छ।");
        }
        const nextRecord: ContinuousAssessmentRecord = { ...input, id: existing?.id ?? makeId("assessment"), createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp };
        commit((previous) => ({
          ...previous,
          continuousAssessments: existing ? (previous.continuousAssessments ?? []).map((record) => record.id === existing.id ? nextRecord : record) : [...(previous.continuousAssessments ?? []), nextRecord],
        }));
        if (isAuthenticated) {
          try {
            const result = await schoolAssessmentSave.mutateAsync(input);
            const synced = parseSchoolState(result.state);
            stateRef.current = synced;
            setState(synced);
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
            return result.record as ContinuousAssessmentRecord;
          } catch (error) {
            throw error;
          }
        }
        return nextRecord;
      },
      saveContinuousAssessmentsBulk: async (inputs) => {
        if (!inputs.length) return [];
        if (inputs.length > 100) throw new Error("एकपटकमा बढीमा १०० जना विद्यार्थीको मूल्याङ्कन सुरक्षित गर्न सकिन्छ।");
        if (!isAuthenticated || isSharedGuest || accessRole === "guardian") throw new Error("Only school staff can save continuous assessment.");
        const permissions = stateRef.current.assessmentPermissions ?? [];
        for (const input of inputs) {
          if (!canManageSchool && !canTeacherEditAssessment(permissions, schoolAccessQuery.data?.teacherId ?? undefined, input.classNumber, input.term ?? "Yearly", input.area)) {
            throw new Error("You are not assigned to enter assessment for this class, subject, and examination term.");
          }
          const matching = (stateRef.current.continuousAssessments ?? []).filter((record) =>
            record.studentId === input.studentId &&
            record.classNumber === input.classNumber &&
            record.framework === input.framework &&
            normalizeAssessmentSubject(record.area) === normalizeAssessmentSubject(input.area) &&
            (record.lesson ?? "") === (input.lesson ?? "") &&
            record.indicator === input.indicator &&
            (record.term ?? "Yearly") === (input.term ?? "Yearly")
          );
          const existing = matching.find((record) => record.phase === input.phase && record.assessedDate === input.assessedDate);
          if (!existing && input.phase === "regular" && matching.some((record) => record.phase === "regular")) {
            throw new Error("यो सिकाइ उपलब्धिको नियमित मूल्याङ्कन पहिले नै भइसकेको छ। दोहोर्‍याएर नभर्नुहोस्।");
          }
          if (input.phase === "after_support" && !matching.some((record) => record.phase === "regular" || record.phase === "after_support")) {
            throw new Error("पुनर्मूल्याङ्कन गर्नुअघि नियमित मूल्याङ्कन सुरक्षित हुनुपर्छ।");
          }
        }
        const result = await schoolAssessmentBatchSave.mutateAsync(inputs);
        const synced = parseSchoolState(result.state);
        stateRef.current = synced;
        setState(synced);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(synced));
        return result.records as ContinuousAssessmentRecord[];
      },
      saveExtraCurricularSelections: (classNumber, activity, academicYear, studentIds) => {
        if (!canManageSchool) throw new Error("अतिरिक्त क्रियाकलापको विद्यार्थी छनोट व्यवस्थापकले मात्र गर्न सक्छ।");
        const validStudentIds = new Set(stateRef.current.students.filter((student) => student.isActive !== false && student.classNumber === classNumber).map((student) => student.id));
        const selectedIds = new Set(studentIds.filter((id) => validStudentIds.has(id)));
        const timestamp = now();
        commit((previous) => {
          const existing = new Map((previous.extraCurricularSelections ?? []).map((item) => [
            `${item.studentId}:${item.classNumber}:${item.activity}:${item.academicYear}`, item,
          ]));
          for (const studentId of validStudentIds) {
            const key = `${studentId}:${classNumber}:${activity}:${academicYear.trim()}`;
            const old = existing.get(key);
            existing.set(key, {
              id: old?.id ?? makeId("extra-curricular"),
              studentId,
              classNumber,
              activity,
              academicYear: academicYear.trim(),
              selected: selectedIds.has(studentId),
              updatedAt: timestamp,
            });
          }
          return { ...previous, extraCurricularSelections: [...existing.values()] };
        });
      },
      assignMarksPermission: (input) => {
        if (!isAdministrator) throw new Error("Only the administrator can assign marks-entry access.");
        const timestamp = now();
        commit((previous) => ({ ...previous, marksPermissions: [...(previous.marksPermissions ?? []).filter((item) => !(item.teacherId === input.teacherId && item.classNumber === input.classNumber && item.subjectId === input.subjectId && item.term === input.term)), { ...input, id: makeId("marks-permission"), createdAt: timestamp, updatedAt: timestamp }] }));
      },
      assignMarksPermissionsBulk: (inputs) => {
        if (!isAdministrator) throw new Error("Only the administrator can assign marks-entry access.");
        const timestamp = now();
        const uniqueInputs = inputs.filter((input, index, all) => all.findIndex((item) => item.teacherId === input.teacherId && item.classNumber === input.classNumber && item.subjectId === input.subjectId && item.term === input.term) === index);
        if (!uniqueInputs.length) return 0;
        commit((previous) => ({
          ...previous,
          marksPermissions: [
            ...(previous.marksPermissions ?? []).filter((existing) => !uniqueInputs.some((input) => existing.teacherId === input.teacherId && existing.classNumber === input.classNumber && existing.subjectId === input.subjectId && existing.term === input.term)),
            ...uniqueInputs.map((input) => ({ ...input, id: makeId("marks-permission"), createdAt: timestamp, updatedAt: timestamp })),
          ],
        }));
        return uniqueInputs.length;
      },
      removeMarksPermission: (id) => {
        if (!isAdministrator) throw new Error("Only the administrator can remove marks-entry access.");
        commit((previous) => ({ ...previous, marksPermissions: (previous.marksPermissions ?? []).filter((item) => item.id !== id) }));
      },
      canEditMarks: (classNumber, term, subjectId) => {
        if (canManageSchool) return true;
        const teacher = state.teachers.find((item) => item.id === schoolAccessQuery.data?.teacherId);
        const subject = state.examSubjects.find((item) => item.id === subjectId && item.classNumber === classNumber);
        return canTeacherEditMarks(state.marksPermissions ?? [], schoolAccessQuery.data?.teacherId ?? undefined, classNumber, term, subjectId, teacher, subject?.name);
      },
      assignAssessmentPermissionsBulk: (inputs) => {
        if (!isAdministrator) throw new Error("Only the administrator can assign assessment-entry access.");
        const timestamp = now();
        const uniqueInputs = inputs.filter((input, index, all) => all.findIndex((item) => item.teacherId === input.teacherId && item.classNumber === input.classNumber && item.subject === input.subject && item.term === input.term) === index);
        if (!uniqueInputs.length) return 0;
        commit((previous) => ({
          ...previous,
          assessmentPermissions: [
            ...(previous.assessmentPermissions ?? []).filter((existing) => !uniqueInputs.some((input) => existing.teacherId === input.teacherId && existing.classNumber === input.classNumber && existing.subject === input.subject && existing.term === input.term)),
            ...uniqueInputs.map((input) => ({ ...input, id: makeId("assessment-permission"), createdAt: timestamp, updatedAt: timestamp })),
          ],
        }));
        return uniqueInputs.length;
      },
      removeAssessmentPermission: (id) => {
        if (!isAdministrator) throw new Error("Only the administrator can remove assessment-entry access.");
        commit((previous) => ({ ...previous, assessmentPermissions: (previous.assessmentPermissions ?? []).filter((item) => item.id !== id) }));
      },
      canEditAssessment: (classNumber, term, subject) => canManageSchool || canTeacherEditAssessment(state.assessmentPermissions ?? [], schoolAccessQuery.data?.teacherId ?? undefined, classNumber, term, subject),
      promoteStudents: (fromYear, toYear, retainedStudentIds) => {
        if (!canManageSchool) throw new Error("Only the administrator can promote students.");
        const timestamp = now();
        commit((previous) => promoteSchoolState(previous, {
          fromYear,
          toYear,
          retainedStudentIds,
          actorEmail: user?.email ?? undefined,
          now: timestamp,
          makeId,
        }));
      },
      replaceState: (next) => {
        if (!canManageSchool) throw new Error("Only the administrator can restore a school backup.");
        commit(() => {
          const restored = parseSchoolState(next);
          return {
            ...restored,
            activityEntries: appendActivity(restored, {
              category: "backup",
              message: "Restored a validated school register backup.",
              actorEmail: user?.email ?? undefined,
            }),
          };
        });
      },
      saveAccountingData: async (input) => {
        if (!isAdministrator && accessRole !== "accountant") {
          throw new Error("Only the administrator or assigned accountant can manage fee records.");
        }
        const previous = stateRef.current;
        const accountingBase = accessRole === "accountant"
          ? {
              ...EMPTY_SCHOOL_STATE,
              schoolIdentity: previous.schoolIdentity,
              academicYear: previous.academicYear,
              students: previous.students.map((student) => ({ ...student, dateOfBirth: "", parentNames: "", guardianName: student.guardianName ?? "", guardianPhone: "", address: undefined, notes: undefined })),
              feeHeads: previous.feeHeads ?? [],
              classFeeStructures: previous.classFeeStructures ?? [],
              studentFeeAdjustments: previous.studentFeeAdjustments ?? [],
              feePayments: previous.feePayments ?? [],
            }
          : previous;
        const next = parseSchoolState({ ...accountingBase, ...input });
        stateRef.current = next;
        setState(next);
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        if (isAuthenticated) {
          await syncNow();
          if (lastSyncedFingerprint.current !== getSchoolStateFingerprint(stateRef.current)) {
            throw new Error("Fee records are saved on this device, but Cloud sync is not confirmed yet. Sync successfully before printing the official receipt.");
          }
        }
        return stateRef.current;
      },
      assignTeacherAccess: async (teacher) => {
        if (!isAdministrator || !teacher.loginEmail || !teacher.accessRole) return;
        await assignSchoolAccess.mutateAsync({
          email: teacher.loginEmail,
          role: teacher.accessRole,
          teacherId: teacher.accessRole === "attendance_teacher" || teacher.accessRole === "class_teacher" || teacher.accessRole === "attendance_class_teacher" ? teacher.id : undefined,
        });
      },
      removeTeacherAccess: async (email) => {
        if (!isAdministrator || !email) return;
        await removeSchoolAccess.mutateAsync({ email });
      },
      access: { email: schoolAccessQuery.data?.email ?? user?.email ?? undefined, teacherId: schoolAccessQuery.data?.teacherId ?? undefined, teacherName: state.teachers.find((teacher) => teacher.id === schoolAccessQuery.data?.teacherId)?.fullName, homeClass: state.teachers.find((teacher) => teacher.id === schoolAccessQuery.data?.teacherId)?.homeClass, workspaceKey: schoolAccessQuery.data?.workspaceKey, pushStatus, registerPushNotifications, role: accessRole, sharedGuest: isSharedGuest, isAdministrator, canManageSchool, canManageAccounting: isAdministrator || accessRole === "accountant", isAccountant: accessRole === "accountant", canRecordAttendance, canEditStudentDetails, canEditMarks: (classNumber, term, subjectId) => canManageSchool || canTeacherEditMarks(state.marksPermissions ?? [], schoolAccessQuery.data?.teacherId ?? undefined, classNumber, term, subjectId), canEditAssessment: (classNumber, term, subject) => canManageSchool || canTeacherEditAssessment(state.assessmentPermissions ?? [], schoolAccessQuery.data?.teacherId ?? undefined, classNumber, term, subject) },
      notices: {
        items: notices,
        unreadCount: unreadNoticeIds.filter((id) => notices.some((notice) => notice.id === id)).length,
        isUnread: (id) => unreadNoticeIds.includes(id),
        activeAlert: notices.find((notice) => unreadNoticeIds.includes(notice.id)),
        dismissActiveAlert: () => setUnreadNoticeIds((previous) => previous.slice(1)),
        markAllAsRead: () => setUnreadNoticeIds([]),
      },
      cloudSync: {
        isAuthenticated,
        isSyncing,
        accessLoading: isAuthenticated && schoolAccessQuery.isLoading,
        accessError: schoolAccessQuery.error instanceof Error ? schoolAccessQuery.error.message : undefined,
        retryAccess: retrySchoolAccess,
        status: authLoading
          ? "local"
          : !isAuthenticated
            ? "sign-in"
            : isSyncing
              ? "syncing"
              : syncError
                ? "error"
                : "synced",
        detail: authLoading
          ? "Checking cloud access…"
          : !isAuthenticated
            ? "Sign in with your assigned Gmail to join the shared school workspace."
            : accessRole === "unassigned"
              ? "This Gmail has not been assigned to the school workspace yet."
              : accessRole === "viewer"
                ? "Viewer access: school records are read-only on this device."
                : accessRole === "accountant"
                  ? "Accountant access: fee records only. Student contact details, attendance, marks, staff, and school settings are restricted."
                : accessRole === "attendance_class_teacher"
                  ? `Attendance + class teacher access: record first-period attendance and update student details in ${state.teachers.find((teacher) => teacher.id === schoolAccessQuery.data?.teacherId)?.homeClass ? `Class ${state.teachers.find((teacher) => teacher.id === schoolAccessQuery.data?.teacherId)?.homeClass}` : "your home class"}.`
                  : accessRole === "attendance_teacher"
                    ? "Attendance teacher access: record attendance for your first-period routine class."
                    : accessRole === "class_teacher"
                      ? `Class teacher access: update student details in ${state.teachers.find((teacher) => teacher.id === schoolAccessQuery.data?.teacherId)?.homeClass ? `Class ${state.teachers.find((teacher) => teacher.id === schoolAccessQuery.data?.teacherId)?.homeClass}` : "your home class"}.`
                  : accessRole === "principal"
                    ? "Principal access: record attendance in all classes, manage proxy assignments, and post homework. Staff-account and admin settings remain restricted."
                    : accessRole === "guardian"
                    ? isSharedGuest
                      ? "Shared guardian access: read-only class lists, teachers, proxy schedule, homework, and attendance. Student contact details and marks are hidden."
                      : "Guardian access: view linked student updates, routine, homework, proxy information, and attendance."
                    : syncError ?? `Administrator access: all school records are shared with ${user?.name ?? "this school account"}.`,
        syncNow,
      },
    }),
    [accessRole, assignSchoolAccess, authLoading, canEditStudentDetails, canManageSchool, canRecordAttendance, commit, displayState, isAdministrator, isAuthenticated, isLoading, isSharedGuest, isSyncing, notices, pushStatus, registerPushNotifications, removeSchoolAccess, retrySchoolAccess, schoolAccessQuery.data?.email, schoolAccessQuery.data?.teacherId ?? undefined, schoolAccessQuery.data?.workspaceKey, schoolAccessQuery.error, schoolAccessQuery.isLoading, schoolAttendanceSave, schoolAssessmentBatchSave, schoolAssessmentSave, schoolMarksSave, schoolProxySaveBatch, schoolProxyRemove, schoolStudentArchive, schoolStudentBulkUpdate, schoolStudentCreate, schoolStudentUpdate, state, syncError, syncNow, unreadNoticeIds, user?.email, user?.name, workspaceIdentity, workspaceIdentityUpdate],
  );

  return <SchoolDataContext.Provider value={value}>{children}</SchoolDataContext.Provider>;
}

export function useSchoolData() {
  const context = useContext(SchoolDataContext);
  if (!context) throw new Error("useSchoolData must be used inside SchoolDataProvider");
  return context;
}
