import type { AttendanceRecord, AttendanceStatus, ProxyAssignment, Student, Teacher } from "@/lib/school-data";

export type AttendanceReportRow = {
  studentName: string;
  guardianName: string;
  guardianPhone: string;
  status: AttendanceStatus;
  absenceReason?: string;
};

export type AttendanceReport = {
  schoolName: string;
  schoolAddress: string;
  classNumber: number;
  date: string;
  rows: AttendanceReportRow[];
  totals: Record<AttendanceStatus, number>;
  proxyCoverage: {
    period: string;
    absentTeacher: string;
    coverTeacher: string;
  }[];
};

export function createAttendanceReport({
  schoolName,
  schoolAddress,
  classNumber,
  date,
  record,
  students,
  teachers,
  proxyAssignments,
}: {
  schoolName: string;
  schoolAddress: string;
  classNumber: number;
  date: string;
  record?: AttendanceRecord;
  students: Student[];
  teachers: Teacher[];
  proxyAssignments: ProxyAssignment[];
}): AttendanceReport {
  const rows = students
    .filter((student) => student.classNumber === classNumber)
    .sort((left, right) => left.fullName.localeCompare(right.fullName))
    .map((student) => ({
      studentName: student.fullName,
      guardianName: student.guardianName || "Not recorded",
      guardianPhone: student.guardianPhone || "Not recorded",
      status: record?.marks[student.id] ?? "present",
      absenceReason: record?.absenceReasons?.[student.id] ?? "",
    }));

  const totals: Record<AttendanceStatus, number> = { present: 0, absent: 0, late: 0 };
  rows.forEach((row) => {
    totals[row.status] += 1;
  });

  const teacherName = (teacherId: string) => teachers.find((teacher) => teacher.id === teacherId)?.fullName ?? "Removed teacher";
  const relatedProxyAssignments = record?.proxyAssignments ?? proxyAssignments;
  const proxyCoverage = relatedProxyAssignments
    .filter((assignment) => assignment.classNumber === classNumber && assignment.date === date)
    .sort((left, right) => Number(left.period) - Number(right.period))
    .map((assignment) => ({
      period: assignment.period,
      absentTeacher: teacherName(assignment.absentTeacherId),
      coverTeacher: teacherName(assignment.coverTeacherId),
    }));

  return {
    schoolName,
    schoolAddress,
    classNumber,
    date,
    rows,
    totals,
    proxyCoverage,
  };
}

const escapeHtml = (value: string) => value.replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character] ?? character);

export function attendanceReportHtml(report: AttendanceReport) {
  const rows = report.rows
    .map((row, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(row.studentName)}</td><td>${escapeHtml(row.guardianName)}</td><td>${escapeHtml(row.guardianPhone)}</td><td class="${row.status}">${row.status.toUpperCase()}</td><td>${row.status === "absent" ? escapeHtml(row.absenceReason || "Reason not recorded") : "—"}</td></tr>`)
    .join("");
  const proxyRows = report.proxyCoverage.length
    ? report.proxyCoverage.map((coverage) => `<tr><td>Period ${escapeHtml(coverage.period)}</td><td>${escapeHtml(coverage.absentTeacher)}</td><td>${escapeHtml(coverage.coverTeacher)}</td></tr>`).join("")
    : "<tr><td colspan=\"3\">No proxy teacher coverage is recorded for this class on this date.</td></tr>";

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>@page{margin:22px}body{font-family:Arial,sans-serif;color:#102A43;font-size:11px}h1{font-size:21px;margin:0}h2{font-size:15px;margin:24px 0 8px}.address,.meta{color:#486581;margin:4px 0}.totals{display:flex;gap:10px;margin:16px 0}.total{background:#F1F5F9;border-radius:8px;padding:8px 12px}.total b{display:block;font-size:16px}table{border-collapse:collapse;width:100%}th{background:#1D4ED8;color:#fff;text-align:left}th,td{border:1px solid #D9E2EF;padding:7px}.present{color:#15803D;font-weight:bold}.absent{color:#B91C1C;font-weight:bold}.late{color:#B45309;font-weight:bold}</style></head><body><h1>${escapeHtml(report.schoolName)}</h1><p class="address">${escapeHtml(report.schoolAddress)}</p><h2>Daily Attendance Report</h2><p class="meta">Class ${report.classNumber} · B.S. ${escapeHtml(report.date)}</p><div class="totals"><div class="total"><b>${report.totals.present}</b>Present</div><div class="total"><b>${report.totals.absent}</b>Absent</div><div class="total"><b>${report.totals.late}</b>Late</div></div><table><thead><tr><th>#</th><th>Student</th><th>Guardian</th><th>Phone</th><th>Status</th><th>Absence reason</th></tr></thead><tbody>${rows}</tbody></table><h2>Proxy Teacher Coverage</h2><table><thead><tr><th>Period</th><th>Absent teacher</th><th>Cover teacher</th></tr></thead><tbody>${proxyRows}</tbody></table></body></html>`;
}
