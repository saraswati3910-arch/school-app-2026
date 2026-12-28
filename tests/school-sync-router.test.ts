import { describe, beforeEach, expect, it, vi } from "vitest";

const dbMocks = vi.hoisted(() => ({
  INITIAL_ADMIN_EMAIL: "saraswati3910@gmail.com",
  getCloudSchoolState: vi.fn(),
  getOrBootstrapSchoolWorkspaceAccess: vi.fn(),
  getSchoolWorkspaceState: vi.fn(),
  upsertSchoolWorkspaceMember: vi.fn(),
  upsertSchoolWorkspaceState: vi.fn(),
  removeSchoolWorkspaceMember: vi.fn(),
  listSchoolWorkspaceMembers: vi.fn(),
  recordSchoolLoginActivity: vi.fn(),
  listSchoolNotices: vi.fn(),
  createSchoolNotice: vi.fn(),
  createSchoolNoticeAttachment: vi.fn(),
  deleteSchoolNotice: vi.fn(),
  getSchoolNoticeAttachment: vi.fn(),
  upsertSchoolNoticeDevice: vi.fn(),
  listSchoolNoticeDevices: vi.fn(),
  listSchoolNoticeDevicesForAudience: vi.fn(),
  createSchoolAdminMessage: vi.fn(),
  listSchoolAdminMessages: vi.fn(),
  markSchoolAdminMessageRead: vi.fn(),
  createSchoolAuditLog: vi.fn(),
  listSchoolAuditLogs: vi.fn(),
  createSchoolLeaveRequest: vi.fn(),
  listSchoolLeaveRequests: vi.fn(),
  getSchoolLeaveRequest: vi.fn(),
  reviewSchoolLeaveRequest: vi.fn(),
  cancelSchoolLeaveRequest: vi.fn(),
  createSchoolWorkspaceBackup: vi.fn(),
  listSchoolWorkspaceBackups: vi.fn(),
  getSchoolWorkspaceBackup: vi.fn(),
  replaceSchoolWorkspaceState: vi.fn(),
}));

const storageMocks = vi.hoisted(() => ({ storagePut: vi.fn(), storageGetSignedUrl: vi.fn() }));

vi.mock("../server/db", () => dbMocks);
vi.mock("../server/storage", () => storageMocks);

import { appRouter } from "../server/routers";
import type { TrpcContext } from "../server/_core/context";

const workspace = { id: 24, workspaceKey: "shree-saraswati-secondary-school", schoolName: "Shree Saraswati Secondary School", createdAt: new Date(), updatedAt: new Date() };
const emptyState = { students: [], teachers: [], attendanceRecords: [], proxyAssignments: [], routineEntries: [], examSubjects: [], examRecords: [] };
const stateUpdatedAt = new Date("2026-08-27T09:00:00.000Z");

function access(role: "admin" | "viewer" | "attendance_teacher" | "class_teacher" | "attendance_class_teacher" | "accountant", teacherId?: string) {
  return { workspace, member: { id: 1, workspaceId: workspace.id, email: "member@gmail.com", role, teacherId: teacherId ?? null, createdAt: new Date(), updatedAt: new Date() } };
}

function authenticatedContext(email = "member@gmail.com") {
  return {
    user: { id: 1, openId: "account-open-id", email, name: "School staff", loginMethod: "manus", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} },
    res: { clearCookie: vi.fn() },
  } as unknown as TrpcContext;
}

describe("shared school workspace router", () => {
  beforeEach(() => {
    dbMocks.getCloudSchoolState.mockReset();
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockReset();
    dbMocks.getSchoolWorkspaceState.mockReset();
    dbMocks.upsertSchoolWorkspaceMember.mockReset();
    dbMocks.upsertSchoolWorkspaceState.mockReset();
    dbMocks.removeSchoolWorkspaceMember.mockReset();
    dbMocks.listSchoolWorkspaceMembers.mockReset();
    dbMocks.recordSchoolLoginActivity.mockReset();
    dbMocks.listSchoolNotices.mockReset();
    dbMocks.createSchoolNotice.mockReset();
    dbMocks.createSchoolNoticeAttachment.mockReset();
    dbMocks.deleteSchoolNotice.mockReset();
    dbMocks.getSchoolNoticeAttachment.mockReset();
    dbMocks.upsertSchoolNoticeDevice.mockReset();
    dbMocks.listSchoolNoticeDevices.mockReset();
    dbMocks.listSchoolNoticeDevicesForAudience.mockReset();
    dbMocks.createSchoolAdminMessage.mockReset();
    dbMocks.listSchoolAdminMessages.mockReset();
    dbMocks.markSchoolAdminMessageRead.mockReset();
    dbMocks.createSchoolAuditLog.mockReset();
    dbMocks.listSchoolAuditLogs.mockReset();
    dbMocks.createSchoolLeaveRequest.mockReset();
    dbMocks.listSchoolLeaveRequests.mockReset();
    dbMocks.getSchoolLeaveRequest.mockReset();
    dbMocks.reviewSchoolLeaveRequest.mockReset();
    dbMocks.cancelSchoolLeaveRequest.mockReset();
    dbMocks.createSchoolWorkspaceBackup.mockReset();
    dbMocks.listSchoolWorkspaceBackups.mockReset();
    dbMocks.getSchoolWorkspaceBackup.mockReset();
    dbMocks.replaceSchoolWorkspaceState.mockReset();
    storageMocks.storagePut.mockReset();
    storageMocks.storageGetSignedUrl.mockReset();
    dbMocks.getSchoolWorkspaceState.mockResolvedValue(undefined);
    dbMocks.getCloudSchoolState.mockResolvedValue(undefined);
    dbMocks.upsertSchoolWorkspaceState.mockImplementation(async (_workspaceId, input) => ({ workspaceId: workspace.id, stateJson: input.stateJson, stateUpdatedAt: input.stateUpdatedAt, createdAt: new Date(), updatedAt: new Date() }));
    dbMocks.listSchoolNoticeDevices.mockResolvedValue([]);
    dbMocks.listSchoolNoticeDevicesForAudience.mockResolvedValue([]);
  });

  it("limits an attendance class teacher to creating and archiving students in their home class", async () => {
    const teacher = { id: "teacher-4", fullName: "Class Teacher", subject: "All", homeClass: 4, accessRole: "attendance_class_teacher" as const, isAvailable: true, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
    const homeStudent = { id: "student-home", fullName: "Asha Rai", classNumber: 4, dateOfBirth: "2074-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", isActive: true };
    const otherStudent = { ...homeStudent, id: "student-other", fullName: "Bina Rai", classNumber: 5 };
    const state = { ...emptyState, teachers: [teacher], students: [homeStudent, otherStudent] };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("attendance_class_teacher", teacher.id));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({ stateJson: JSON.stringify(state), stateUpdatedAt, workspaceId: workspace.id });
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(caller.schoolStudents.create({
      fullName: "New Pupil", classNumber: 4, dateOfBirth: "2075-02-02", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9811111111",
    })).resolves.toMatchObject({ student: { fullName: "New Pupil", classNumber: 4, isActive: true } });

    await expect(caller.schoolStudents.create({
      fullName: "Outside Class", classNumber: 5, dateOfBirth: "2075-02-02", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9811111112",
    })).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(caller.schoolStudents.archive({ studentId: homeStudent.id })).resolves.toMatchObject({
      state: { students: expect.arrayContaining([expect.objectContaining({ id: homeStudent.id, isActive: false })]) },
    });
    await expect(caller.schoolStudents.archive({ studentId: otherStudent.id })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("projects all student details and staff-visible timetable data to class teachers", async () => {
    const teacher = { id: "teacher-4", fullName: "Class Teacher", subject: "All", homeClass: 4, isAvailable: true, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
    const students = [
      { id: "student-4", fullName: "Student 4", classNumber: 4, dateOfBirth: "", parentNames: "", guardianName: "", guardianPhone: "", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
      { id: "student-5", fullName: "Student 5", classNumber: 5, dateOfBirth: "", parentNames: "", guardianName: "", guardianPhone: "", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
    ];
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("attendance_class_teacher", teacher.id));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({
      stateJson: JSON.stringify({ ...emptyState, teachers: [teacher], students }),
      stateUpdatedAt,
      workspaceId: workspace.id,
    });
    const caller = appRouter.createCaller(authenticatedContext());
    const result = await caller.schoolSync.get();

    expect(result.state?.students.map((student) => student.id)).toEqual(["student-4", "student-5"]);
    expect(result.state?.teachers.map((item) => item.id)).toEqual(["teacher-4"]);
  });

  it("allows attendance class teachers to save attendance only for their own home class", async () => {
    const teacher = { id: "teacher-4", fullName: "Class Teacher", subject: "All", homeClass: 4, accessRole: "attendance_class_teacher" as const, isAvailable: true, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
    const state = {
      ...emptyState,
      teachers: [teacher],
      students: [
        { id: "student-4", fullName: "Class 4 student", classNumber: 4, dateOfBirth: "", parentNames: "", guardianName: "", guardianPhone: "", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
        { id: "student-5", fullName: "Class 5 student", classNumber: 5, dateOfBirth: "", parentNames: "", guardianName: "", guardianPhone: "", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" },
      ],
    };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("attendance_class_teacher", teacher.id));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({ stateJson: JSON.stringify(state), stateUpdatedAt, workspaceId: workspace.id });
    dbMocks.listSchoolWorkspaceMembers.mockResolvedValue([]);
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(caller.schoolAttendance.save({
      classNumber: 4, date: "2026-12-15", term: "First Term", day: "All days", marks: { "student-4": "present" },
    })).resolves.toMatchObject({ record: { classNumber: 4, marks: { "student-4": "present" } } });

    await expect(caller.schoolAttendance.save({
      classNumber: 5, date: "2026-12-15", term: "First Term", day: "All days", marks: { "student-4": "present" },
    })).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(caller.schoolAttendance.save({
      classNumber: 4, date: "2026-12-15", term: "First Term", day: "All days", marks: { "student-5": "present" },
    })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("exposes administrator workspace access for the configured initial Gmail", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    const caller = appRouter.createCaller(authenticatedContext("saraswati3910@gmail.com"));

    await expect(caller.schoolAccess.me()).resolves.toMatchObject({ role: "admin", workspaceName: "Shree Saraswati Secondary School" });
    expect(dbMocks.getOrBootstrapSchoolWorkspaceAccess).toHaveBeenCalledWith("saraswati3910@gmail.com");
  });

  it("does not expose shared school records to an uninvited Gmail", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(undefined);
    const caller = appRouter.createCaller(authenticatedContext("not-invited@gmail.com"));

    await expect(caller.schoolSync.get()).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(dbMocks.getSchoolWorkspaceState).not.toHaveBeenCalled();
  });

  it("allows the administrator to synchronize fee data and Nepali-month receipt details", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue(undefined);
    const caller = appRouter.createCaller(authenticatedContext("saraswati3910@gmail.com"));
    const timestamp = stateUpdatedAt.toISOString();
    const student = {
      id: "student-billing",
      fullName: "Billing Test Student",
      classNumber: 4,
      dateOfBirth: "",
      parentNames: "Parent Name",
      guardianName: "Guardian Name",
      guardianPhone: "9800000000",
      createdAt: timestamp,
      updatedAt: timestamp,
      isActive: true,
    };
    const billState: Parameters<typeof caller.schoolSync.upsert>[0]["state"] = {
      ...emptyState,
      academicYear: "2083",
      students: [student],
      feeHeads: [{
        id: "fee-monthly",
        name: "Monthly Tuition",
        isActive: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      }],
      classFeeStructures: [{
        id: "fee-structure-4",
        classNumber: 4,
        academicYear: "2083",
        items: [{ feeHeadId: "fee-monthly", amount: 1000, frequency: "monthly" as const, periods: 12 }],
        isActive: true,
        createdAt: timestamp,
        updatedAt: timestamp,
      }],
      feePayments: [{
        id: "fee-payment-1",
        receiptNumber: "FEE-2083-000001",
        studentId: student.id,
        academicYear: "2083",
        paidAt: timestamp,
        method: "cash",
        amount: 1000,
        coveredMonths: ["Baisakh", "Jestha"],
        receivedBy: "admin@example.com",
        updatedAt: timestamp,
      }],
    };
    await expect(caller.schoolSync.upsert({
      state: billState,
      stateUpdatedAt: timestamp,
    })).resolves.toMatchObject({
      state: {
        feePayments: [expect.objectContaining({
          receiptNumber: "FEE-2083-000001",
          coveredMonths: ["Baisakh", "Jestha"],
          amount: 1000,
        })],
      },
    });

    expect(dbMocks.upsertSchoolWorkspaceState).toHaveBeenCalledTimes(1);
    const stored = dbMocks.upsertSchoolWorkspaceState.mock.calls[0]?.[1];
    expect(JSON.parse(stored.stateJson).feePayments[0].coveredMonths).toEqual(["Baisakh", "Jestha"]);
  });

  it("allows accountants to add fee payments without replacing the school register", async () => {
    const timestamp = stateUpdatedAt.toISOString();
    const student = {
      id: "student-accountant",
      fullName: "Accountant Test Student",
      classNumber: 4,
      dateOfBirth: "2075-01-01",
      parentNames: "Private Parent",
      guardianName: "Guardian",
      guardianPhone: "9800000000",
      createdAt: timestamp,
      updatedAt: timestamp,
      isActive: true,
    };
    const feeHead = { id: "fee-monthly", name: "Monthly Tuition", isActive: true, createdAt: timestamp, updatedAt: timestamp };
    const feeStructure = {
      id: "fee-structure-4",
      classNumber: 4,
      academicYear: "2083",
      items: [{ feeHeadId: feeHead.id, amount: 1000, frequency: "one_time" as const, periods: 1 }],
      isActive: true,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const existingState = {
      ...emptyState,
      students: [student],
      teachers: [{ id: "teacher-1", fullName: "Existing Teacher", subject: "Science", homeClass: 4, isAvailable: true, createdAt: timestamp, updatedAt: timestamp }],
      feeHeads: [feeHead],
      classFeeStructures: [feeStructure],
      studentFeeAdjustments: [],
      feePayments: [],
    };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("accountant"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({
      stateJson: JSON.stringify(existingState),
      stateUpdatedAt,
      workspaceId: workspace.id,
    });
    const caller = appRouter.createCaller(authenticatedContext());
    const accountantState: Parameters<typeof caller.schoolSync.upsert>[0]["state"] = {
      ...emptyState,
      students: [{ ...student, dateOfBirth: "", parentNames: "", guardianName: "Guardian", guardianPhone: "" }],
      feeHeads: [feeHead],
      classFeeStructures: [feeStructure],
      studentFeeAdjustments: [],
      feePayments: [{
        id: "accountant-payment-1",
        receiptNumber: "FEE-2083-000001",
        studentId: student.id,
        academicYear: "2083",
        paidAt: timestamp,
        method: "cash",
        amount: 500,
        receivedBy: "accountant@gmail.com",
        updatedAt: timestamp,
      }],
    };

    await caller.schoolSync.upsert({ state: accountantState, stateUpdatedAt: timestamp });

    const stored = JSON.parse(dbMocks.upsertSchoolWorkspaceState.mock.calls[0]?.[1].stateJson);
    expect(stored.students).toEqual([student]);
    expect(stored.teachers).toEqual(existingState.teachers);
    expect(stored.feePayments).toMatchObject([{ id: "accountant-payment-1", amount: 500, receivedBy: "member@gmail.com" }]);
  });

  it("prevents accountants from changing or deleting a posted receipt", async () => {
    const timestamp = stateUpdatedAt.toISOString();
    const student = {
      id: "student-accountant",
      fullName: "Accountant Test Student",
      classNumber: 4,
      dateOfBirth: "",
      parentNames: "",
      guardianName: "Guardian",
      guardianPhone: "",
      createdAt: timestamp,
      updatedAt: timestamp,
      isActive: true,
    };
    const feePayment = {
      id: "posted-payment",
      receiptNumber: "FEE-2083-000001",
      studentId: student.id,
      academicYear: "2083",
      paidAt: timestamp,
      method: "cash",
      amount: 500,
      receivedBy: "member@gmail.com",
      updatedAt: timestamp,
    };
    const existingState = { ...emptyState, students: [student], feePayments: [feePayment] };
    const editedState: Parameters<typeof appRouter.createCaller(authenticatedContext()).schoolSync.upsert>[0]["state"] = {
      ...existingState,
      feePayments: [{ ...feePayment, amount: 400 }],
    };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("accountant"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({
      stateJson: JSON.stringify(existingState),
      stateUpdatedAt,
      workspaceId: workspace.id,
    });
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(caller.schoolSync.upsert({ state: editedState, stateUpdatedAt: timestamp }))
      .rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(dbMocks.upsertSchoolWorkspaceState).not.toHaveBeenCalled();
  });

  it("allows a viewer to read but not upload the school register", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("viewer"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({ stateJson: JSON.stringify(emptyState), stateUpdatedAt, workspaceId: workspace.id });
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(caller.schoolSync.get()).resolves.toMatchObject({ state: emptyState });
    await expect(caller.schoolSync.upsert({ state: emptyState, stateUpdatedAt: stateUpdatedAt.toISOString() })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(dbMocks.upsertSchoolWorkspaceState).not.toHaveBeenCalled();
  });

  it("lets only an administrator invite, change, and revoke school staff access", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.upsertSchoolWorkspaceMember.mockResolvedValue({ email: "teacher@gmail.com", role: "attendance_teacher", teacherId: "teacher-1" });
    const caller = appRouter.createCaller(authenticatedContext("saraswati3910@gmail.com"));

    await caller.schoolAccess.assignTeacher({ email: "teacher@gmail.com", role: "attendance_teacher", teacherId: "teacher-1" });
    await caller.schoolAccess.assignTeacher({ email: "accountant@gmail.com", role: "accountant" });
    await caller.schoolAccess.removeTeacher({ email: "teacher@gmail.com" });
    await expect(caller.schoolAccess.assignTeacher({ email: "saraswati3910@gmail.com", role: "viewer" })).rejects.toMatchObject({ code: "BAD_REQUEST" });

    expect(dbMocks.upsertSchoolWorkspaceMember).toHaveBeenCalledWith({ workspaceId: workspace.id, email: "teacher@gmail.com", role: "attendance_teacher", teacherId: "teacher-1" });
    expect(dbMocks.upsertSchoolWorkspaceMember).toHaveBeenCalledWith({ workspaceId: workspace.id, email: "accountant@gmail.com", role: "accountant", teacherId: undefined });
    expect(dbMocks.removeSchoolWorkspaceMember).toHaveBeenCalledWith(workspace.id, "teacher@gmail.com");
  });

  it("allows every invited staff role to publish notices while keeping removal administrator-only", async () => {
    const notice = { id: 9, workspaceId: workspace.id, title: "Staff meeting", body: "Meet after school.", authorEmail: "saraswati3910@gmail.com", createdAt: new Date(), updatedAt: new Date() };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.createSchoolNotice.mockResolvedValue(notice);
    const adminCaller = appRouter.createCaller(authenticatedContext("saraswati3910@gmail.com"));

    await expect(adminCaller.schoolNotices.create({ title: "Staff meeting", body: "Meet after school." })).resolves.toMatchObject({ id: 9, title: "Staff meeting" });
    expect(dbMocks.createSchoolNotice).toHaveBeenCalledWith({ workspaceId: workspace.id, title: "Staff meeting", body: "Meet after school.", authorEmail: "member@gmail.com", audience: "all" });

    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("viewer"));
    dbMocks.listSchoolNotices.mockResolvedValue([notice]);
    dbMocks.upsertSchoolNoticeDevice.mockResolvedValue({ id: 1, workspaceId: workspace.id, email: "member@gmail.com", expoPushToken: "ExponentPushToken[test-device]", platform: "android", createdAt: new Date(), updatedAt: new Date() });
    const viewerCaller = appRouter.createCaller(authenticatedContext("viewer@gmail.com"));

    await expect(viewerCaller.schoolNotices.list()).resolves.toEqual([notice]);
    await expect(viewerCaller.schoolNotices.create({ title: "Class update", body: "Please submit attendance by 10 AM." })).resolves.toMatchObject({ id: 9, title: "Staff meeting" });
    await expect(viewerCaller.schoolNotices.delete({ id: 9 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(viewerCaller.schoolNotices.registerDevice({ expoPushToken: "ExponentPushToken[test-device]", platform: "android" })).resolves.toMatchObject({ platform: "android" });
  });

  it("sends an administrator test push only to that administrator's registered device", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.listSchoolNoticeDevices.mockResolvedValue([
      { id: 1, workspaceId: workspace.id, email: "member@gmail.com", expoPushToken: "ExponentPushToken[android-device]", platform: "android" },
      { id: 2, workspaceId: workspace.id, email: "teacher@gmail.com", expoPushToken: "ExponentPushToken[other-device]", platform: "android" },
    ]);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ status: "ok" }] }), { status: 200, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    const caller = appRouter.createCaller(authenticatedContext("member@gmail.com"));

    await expect(caller.schoolNotices.testPush()).resolves.toEqual({ devices: 1, tickets: 1 });
    expect(fetchMock).toHaveBeenCalledWith("https://exp.host/--/api/v2/push/send", expect.objectContaining({ body: expect.stringContaining("android-device") }));
    expect(fetchMock.mock.calls[0]?.[1]?.body).not.toContain("other-device");
    vi.unstubAllGlobals();
  });

  it("rejects the test push when the current administrator has no registered device", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.listSchoolNoticeDevices.mockResolvedValue([]);
    const caller = appRouter.createCaller(authenticatedContext("member@gmail.com"));

    await expect(caller.schoolNotices.testPush()).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("stores validated notice attachments and gives only invited users a signed download link", async () => {
    const notice = { id: 12, workspaceId: workspace.id, title: "Circular", body: "See attachment.", authorEmail: "member@gmail.com", createdAt: new Date(), updatedAt: new Date() };
    const attachment = { id: 4, workspaceId: workspace.id, noticeId: notice.id, storageKey: "school-notices/24/circular.pdf", fileName: "circular.pdf", mimeType: "application/pdf", byteSize: 4, createdAt: new Date(), updatedAt: new Date() };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("viewer"));
    dbMocks.createSchoolNotice.mockResolvedValue(notice);
    dbMocks.createSchoolNoticeAttachment.mockResolvedValue(attachment);
    dbMocks.getSchoolNoticeAttachment.mockResolvedValue(attachment);
    dbMocks.listSchoolNotices.mockResolvedValue([{ ...notice, attachment }]);
    storageMocks.storagePut.mockResolvedValue({ key: attachment.storageKey, url: "/manus-storage/hidden" });
    storageMocks.storageGetSignedUrl.mockResolvedValue("https://signed.example/circular.pdf");
    const caller = appRouter.createCaller(authenticatedContext("viewer@gmail.com"));

    await expect(caller.schoolNotices.create({ title: "Circular", body: "See attachment.", attachment: { fileName: "circular.pdf", mimeType: "application/pdf", byteSize: 4, base64: "UEZERg==" } })).resolves.toMatchObject({ attachment: { id: 4, fileName: "circular.pdf" } });
    await expect(caller.schoolNotices.attachmentUrl({ id: 4 })).resolves.toMatchObject({ url: "https://signed.example/circular.pdf", fileName: "circular.pdf" });
    expect(dbMocks.createSchoolNoticeAttachment).toHaveBeenCalledWith(expect.objectContaining({ workspaceId: workspace.id, noticeId: notice.id, mimeType: "application/pdf" }));
  });

  it("allows only the assigned Gmail-linked teacher to save the assigned subject marks", async () => {
    const marksState = {
      ...emptyState,
      students: [{ id: "student-1", fullName: "Student One", classNumber: 4, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() }],
      teachers: [{ id: "teacher-1", fullName: "Teacher One", subject: "English", homeClass: 4, isAvailable: true, createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() }],
      examSubjects: [
        { id: "subject-1", classNumber: 4, name: "English", fullMarks: 100, passMarks: 35, createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() },
        { id: "subject-2", classNumber: 4, name: "Mathematics", fullMarks: 100, passMarks: 35, createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() },
      ],
      marksPermissions: [],
    };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("attendance_teacher", "teacher-1"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({ stateJson: JSON.stringify(marksState), stateUpdatedAt, workspaceId: workspace.id });
    const caller = appRouter.createCaller(authenticatedContext("teacher@gmail.com"));
    await expect(caller.schoolMarks.save({ classNumber: 4, term: "First Term", subjectId: "subject-1", marksByStudent: { "student-1": 45 } })).resolves.toMatchObject({ state: { examRecords: [{ marks: { "subject-1": 45 } }] } });
    await expect(caller.schoolMarks.save({ classNumber: 4, term: "First Term", subjectId: "subject-2", marksByStudent: { "student-1": 45 } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({
      stateJson: JSON.stringify({
        ...marksState,
        marksPermissions: [{ id: "permission-2", teacherId: "teacher-1", classNumber: 4, subjectId: "subject-2", term: "First Term", createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() }],
      }),
      stateUpdatedAt,
      workspaceId: workspace.id,
    });
    await expect(caller.schoolMarks.save({ classNumber: 4, term: "First Term", subjectId: "subject-2", marksByStudent: { "student-1": 45 } })).resolves.toMatchObject({ state: { examRecords: [{ marks: { "subject-2": 45 } }] } });
    await expect(caller.schoolMarks.save({ classNumber: 4, term: "First Term", subjectId: "subject-1", marksByStudent: { "student-1": 101 } })).rejects.toMatchObject({ code: "BAD_REQUEST" });

    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("viewer", "teacher-2"));
    await expect(caller.schoolMarks.save({ classNumber: 4, term: "First Term", subjectId: "subject-1", marksByStudent: { "student-1": 45 } })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("authorizes attendance teachers only for their assigned Home Class", async () => {
    const routineState = {
      ...emptyState,
      teachers: [
        { id: "teacher-1", fullName: "Attendance teacher", subject: "All", homeClass: 4, isAvailable: true, createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() },
      ],
      students: [
        { id: "student-1", fullName: "Attendance test pupil", classNumber: 4, dateOfBirth: "", parentNames: "", guardianName: "", guardianPhone: "", createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString(), isActive: true },
        { id: "student-2", fullName: "Other class pupil", classNumber: 5, dateOfBirth: "", parentNames: "", guardianName: "", guardianPhone: "", createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString(), isActive: true },
      ],
      routineEntries: [
        { id: "term-1", classNumber: 4, term: "Term 1", day: "All days", period: "1", subject: "English", teacherIds: ["other-teacher"], createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() },
        { id: "term-2-tuesday", classNumber: 4, term: "Term 2", day: "Tuesday", period: "1", subject: "Mathematics", teacherIds: ["teacher-1"], createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() },
      ],
    };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("attendance_teacher", "teacher-1"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({ stateJson: JSON.stringify(routineState), stateUpdatedAt, workspaceId: workspace.id });
    dbMocks.listSchoolWorkspaceMembers.mockResolvedValue([]);
    dbMocks.listSchoolNoticeDevices.mockResolvedValue([]);
    const caller = appRouter.createCaller(authenticatedContext("teacher@gmail.com"));
    const marks = { "student-1": "present" as const };

    await expect(caller.schoolAttendance.save({ classNumber: 4, date: "2083-05-10", term: "Term 2", day: "Tuesday", marks })).resolves.toMatchObject({ record: { classNumber: 4, date: "2083-05-10", marks } });
    await expect(caller.schoolAttendance.save({ classNumber: 4, date: "2083-05-11", term: "Term 1", day: "All days", marks })).resolves.toMatchObject({ record: { classNumber: 4, date: "2083-05-11", marks } });
    await expect(caller.schoolAttendance.save({ classNumber: 5, date: "2083-05-12", term: "Term 1", day: "All days", marks: { "student-2": "present" } })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("allows a linked teacher to request leave and blocks overlapping pending or approved dates", async () => {
    const teacher = { id: "teacher-2", fullName: "Teacher Two", subject: "Science", isAvailable: true, createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString() };
    const leave = { id: 14, workspaceId: workspace.id, teacherId: teacher.id, teacherName: teacher.fullName, teacherEmail: "member@gmail.com", leaveType: "casual", startDate: "2083-09-01", endDate: "2083-09-02", reason: "Family matter", status: "pending", reviewerEmail: null, reviewNote: null, createdAt: new Date(), updatedAt: new Date() };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("attendance_teacher", teacher.id));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({ stateJson: JSON.stringify({ ...emptyState, teachers: [teacher] }), stateUpdatedAt, workspaceId: workspace.id });
    dbMocks.listSchoolLeaveRequests.mockResolvedValue([]);
    dbMocks.createSchoolLeaveRequest.mockResolvedValue(leave);
    dbMocks.createSchoolAuditLog.mockResolvedValue({ id: 1, createdAt: new Date() });
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(caller.schoolLeave.create({ leaveType: "casual", startDate: "2083-09-01", endDate: "2083-09-02", reason: "Family matter" }))
      .resolves.toMatchObject({ id: 14, teacherId: teacher.id, status: "pending" });
    expect(dbMocks.createSchoolLeaveRequest).toHaveBeenCalledWith(expect.objectContaining({
      workspaceId: workspace.id,
      teacherId: teacher.id,
      teacherEmail: "member@gmail.com",
      startDate: "2083-09-01",
      endDate: "2083-09-02",
    }));

    dbMocks.listSchoolLeaveRequests.mockResolvedValue([leave]);
    await expect(caller.schoolLeave.create({ leaveType: "personal", startDate: "2083-09-02", endDate: "2083-09-03", reason: "Another event" }))
      .rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("lets administrators approve a pending teacher leave request", async () => {
    const leave = { id: 15, workspaceId: workspace.id, teacherId: "teacher-2", teacherName: "Teacher Two", teacherEmail: "teacher@gmail.com", leaveType: "sick", startDate: "2083-09-03", endDate: "2083-09-03", reason: "Illness", status: "pending", reviewerEmail: null, reviewNote: null, createdAt: new Date(), updatedAt: new Date() };
    const approved = { ...leave, status: "approved", reviewerEmail: "member@gmail.com", reviewNote: "Approved", updatedAt: new Date() };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.getSchoolLeaveRequest.mockResolvedValue(leave);
    dbMocks.reviewSchoolLeaveRequest.mockResolvedValue(approved);
    dbMocks.createSchoolAuditLog.mockResolvedValue({ id: 2, createdAt: new Date() });
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(caller.schoolLeave.review({ id: leave.id, status: "approved", reviewNote: "Approved" }))
      .resolves.toMatchObject({ id: leave.id, status: "approved", reviewerEmail: "member@gmail.com" });
  });

  it("preserves the current register before an exact administrator backup restore", async () => {
    const student = { id: "student-current", fullName: "Current Pupil", classNumber: 4, dateOfBirth: "2075-01-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString(), isActive: true };
    const currentState = { ...emptyState, students: [student] };
    const existingRecord = { workspaceId: workspace.id, stateJson: JSON.stringify(currentState), stateUpdatedAt };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue(existingRecord);
    dbMocks.createSchoolWorkspaceBackup.mockResolvedValue({ id: 88, createdAt: new Date(), backupType: "pre-restore" });
    dbMocks.replaceSchoolWorkspaceState.mockImplementation(async (_workspaceId, input) => ({
      workspaceId: workspace.id,
      stateJson: input.stateJson,
      stateUpdatedAt: input.stateUpdatedAt,
    }));
    dbMocks.createSchoolAuditLog.mockResolvedValue({ id: 3, createdAt: new Date() });
    const caller = appRouter.createCaller(authenticatedContext());

    const restored = { ...emptyState, students: [] };
    const result = await caller.schoolBackups.restore({ state: restored });
    expect(result.state.students).toEqual([]);
    expect(dbMocks.createSchoolWorkspaceBackup).toHaveBeenCalledWith(expect.objectContaining({
      workspaceId: workspace.id,
      backupType: "pre-restore",
      createdByEmail: "member@gmail.com",
    }));
    const preRestoreBackup = dbMocks.createSchoolWorkspaceBackup.mock.calls[0][0];
    expect(JSON.parse(preRestoreBackup.stateJson).students).toEqual([student]);
    expect(dbMocks.replaceSchoolWorkspaceState).toHaveBeenCalledWith(workspace.id, expect.objectContaining({
      stateUpdatedAt: expect.any(Date),
    }));
    const restoredCall = dbMocks.replaceSchoolWorkspaceState.mock.calls[0][1];
    expect(JSON.parse(restoredCall.stateJson).students).toEqual([]);
  });

  it("creates manual cloud backups from the latest server-side register", async () => {
    const student = { id: "student-cloud", fullName: "Cloud Current", classNumber: 7, dateOfBirth: "2073-05-01", parentNames: "Parent", guardianName: "Guardian", guardianPhone: "9800000000", createdAt: stateUpdatedAt.toISOString(), updatedAt: stateUpdatedAt.toISOString(), isActive: true };
    const serverState = { ...emptyState, students: [student] };
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("admin"));
    dbMocks.getSchoolWorkspaceState.mockResolvedValue({
      workspaceId: workspace.id,
      stateJson: JSON.stringify(serverState),
      stateUpdatedAt,
    });
    dbMocks.createSchoolWorkspaceBackup.mockResolvedValue({ id: 91, createdAt: new Date(), backupType: "manual" });
    dbMocks.createSchoolAuditLog.mockResolvedValue({ id: 4, createdAt: new Date() });
    const caller = appRouter.createCaller(authenticatedContext());

    await expect(caller.schoolBackups.create()).resolves.toMatchObject({ id: 91, backupType: "manual" });
    const snapshot = dbMocks.createSchoolWorkspaceBackup.mock.calls[0][0];
    expect(snapshot).toMatchObject({ workspaceId: workspace.id, backupType: "manual", stateUpdatedAt });
    expect(JSON.parse(snapshot.stateJson).students).toEqual([student]);
  });

  it("keeps the durable audit trail administrator-only", async () => {
    dbMocks.getOrBootstrapSchoolWorkspaceAccess.mockResolvedValue(access("viewer", "teacher-2"));
    const caller = appRouter.createCaller(authenticatedContext());
    await expect(caller.schoolAudit.list({ limit: 50 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

});
