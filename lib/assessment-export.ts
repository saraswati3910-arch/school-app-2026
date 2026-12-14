import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import * as XLSX from "xlsx";
import type { ContinuousAssessmentRecord, Student } from "@/lib/school-data";

function esc(value: unknown) { return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c)); }
export function assessmentGrade(rating: number) {
  if (rating >= 4) return "उच्च उपलब्धि / Advanced";
  if (rating >= 3) return "अपेक्षित उपलब्धि / Proficient";
  if (rating >= 2) return "आंशिक उपलब्धि / Basic";
  return "सुधारात्मक सहयोग चाहिने / Below basic";
}

export function buildAssessmentReportHtml(schoolName: string, schoolAddress: string, student: Student, records: ContinuousAssessmentRecord[]) {
  const rows = records.slice().sort((a, b) => a.area.localeCompare(b.area) || a.indicator.localeCompare(b.indicator)).map((r) => `<tr><td>${esc(r.lesson || r.area)}</td><td>${esc(r.area)}</td><td>${esc(r.indicator)}</td><td><b>स्तर ${r.rating}</b></td><td>${esc(assessmentGrade(r.rating))}</td><td>${r.phase === "after_support" ? "सहयोगपछि पुनर्मूल्याङ्कन" : "नियमित"}</td><td>${esc(r.assessedDate)}</td><td>${esc(r.evidence)}</td><td>${esc(r.nextStep)}</td></tr>`).join("");
  return `<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>${esc(student.fullName)} - प्रगति विवरण</title><style>body{font-family:Arial,sans-serif;color:#16263d;padding:28px}h1{margin:0 0 4px;color:#123c6b}h2{margin:22px 0 8px;color:#1d4ed8}p{margin:4px 0;color:#52657d}.meta{border:1px solid #d8e1ec;border-radius:8px;padding:12px;margin:18px 0;background:#f7faff}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left;vertical-align:top}th{background:#eaf2ff}.print-note{margin-top:24px;font-size:11px;color:#64748b}@media print{.print-note{display:none}}</style></head><body><h1>${esc(schoolName)}</h1><p>${esc(schoolAddress)}</p><h2>विद्यार्थीको निरन्तर मूल्याङ्कन प्रगति विवरण</h2><div class="meta"><b>विद्यार्थी:</b> ${esc(student.fullName)} &nbsp; <b>कक्षा:</b> ${student.classNumber} &nbsp; <b>अभिभावक:</b> ${esc(student.guardianName)}</div><table><thead><tr><th>Lesson/Theme</th><th>विषय/क्षेत्र</th><th>Learning outcome / सूचक</th><th>उपलब्धि स्तर</th><th>Grade</th><th>चरण</th><th>मिति (वि.सं.)</th><th>प्रमाण/टिप्पणी</th><th>अर्को कदम</th></tr></thead><tbody>${rows || '<tr><td colspan="9">अहिलेसम्म मूल्याङ्कन अभिलेख छैन।</td></tr>'}</tbody></table><p class="print-note">यो CDC achievement-level report हो: स्तर १ = सुधारात्मक सहयोग चाहिने, २ = आधारभूत, ३ = अपेक्षित उपलब्धि, ४ = उच्च उपलब्धि। यस report मा GPA समावेश गरिएको छैन।</p></body></html>`;
}

export async function printAssessmentReport(schoolName: string, schoolAddress: string, student: Student, records: ContinuousAssessmentRecord[]) {
  const html = buildAssessmentReportHtml(schoolName, schoolAddress, student, records);
  const fileName = `continuous-assessment-${student.fullName.replace(/[^a-zA-Z0-9-]/g, "-")}.html`;
  if (Platform.OS === "web") {
    const popup = window.open("", "_blank");
    if (!popup) throw new Error("Please allow pop-ups to print the progress report.");
    popup.document.write(html); popup.document.close(); popup.focus();
    setTimeout(() => popup.print(), 250);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Report sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or share progress report", mimeType: "text/html" });
}

export async function printMonthlyAssessmentSummary(
  schoolName: string,
  schoolAddress: string,
  classLabel: string,
  month: string,
  summary: Array<{ student: Student; average: number | null; records: number; lowCount: number; nextSteps: string[] }>,
) {
  const rows = summary.map((item) => `<tr><td>${esc(item.student.fullName)}</td><td>${item.average === null ? "—" : item.average.toFixed(1)}</td><td>${item.records}</td><td>${item.lowCount}</td><td>${esc(item.nextSteps.join("; "))}</td></tr>`).join("");
  const html = `<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>Monthly assessment summary</title><style>body{font-family:Arial,sans-serif;color:#16263d;padding:28px}h1{margin:0 0 4px;color:#123c6b}h2{margin:22px 0 8px;color:#1d4ed8}p{margin:4px 0;color:#52657d}table{border-collapse:collapse;width:100%;font-size:12px}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left;vertical-align:top}th{background:#eaf2ff}.note{margin-top:20px;font-size:11px;color:#64748b}</style></head><body><h1>${esc(schoolName)}</h1><p>${esc(schoolAddress)}</p><h2>मासिक निरन्तर मूल्याङ्कन सारांश</h2><p><b>कक्षा:</b> ${esc(classLabel)} &nbsp; <b>महिना:</b> ${esc(month)}</p><table><thead><tr><th>विद्यार्थी</th><th>औसत स्तर</th><th>अभिलेख</th><th>कम rating</th><th>सुधार योजना</th></tr></thead><tbody>${rows || '<tr><td colspan="5">यस महिनाको मूल्याङ्कन अभिलेख छैन।</td></tr>'}</tbody></table><p class="note">Rating १ वा २ भएका विद्यार्थीलाई remedial support, follow-up र सहयोगपछि पुनर्मूल्याङ्कन आवश्यक हुन्छ।</p></body></html>`;
  const fileName = `monthly-assessment-${classLabel.replace(/[^a-zA-Z0-9-]/g, "-")}-${month}.html`;
  if (Platform.OS === "web") {
    const popup = window.open("", "_blank");
    if (!popup) throw new Error("Please allow pop-ups to print the monthly summary.");
    popup.document.write(html); popup.document.close(); popup.focus();
    setTimeout(() => popup.print(), 250);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Report sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or share monthly summary", mimeType: "text/html" });
}

export async function printBulkAssessmentReports(
  schoolName: string,
  schoolAddress: string,
  students: Array<{ student: Student; records: ContinuousAssessmentRecord[] }>,
) {
  const sections = students.map(({ student, records }) => `<section><h2>${esc(student.fullName)} · कक्षा ${student.classNumber}</h2><table><thead><tr><th>Lesson/Theme</th><th>विषय</th><th>Learning outcome / सूचक</th><th>स्तर</th><th>Grade</th><th>चरण</th><th>मिति</th></tr></thead><tbody>${records.map((r) => `<tr><td>${esc(r.lesson || r.area)}</td><td>${esc(r.area)}</td><td>${esc(r.indicator)}</td><td>${r.rating}</td><td>${esc(assessmentGrade(r.rating))}</td><td>${r.phase === "after_support" ? "सहयोगपछि पुनर्मूल्याङ्कन" : "नियमित"}</td><td>${esc(r.assessedDate)}</td></tr>`).join("") || '<tr><td colspan="7">अभिलेख छैन।</td></tr>'}</tbody></table></section>`).join("");
  const html = `<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>Bulk CDC assessment reports</title><style>body{font-family:Arial,sans-serif;color:#16263d;padding:24px}h1{color:#123c6b}h2{color:#1d4ed8;margin-top:28px}table{border-collapse:collapse;width:100%;font-size:10px}th,td{border:1px solid #cbd5e1;padding:5px;text-align:left;vertical-align:top}th{background:#eaf2ff}section{break-after:page}.note{font-size:11px;color:#64748b}</style></head><body><h1>${esc(schoolName)}</h1><p>${esc(schoolAddress)}</p><p class="note">CDC achievement-level report; GPA समावेश गरिएको छैन।</p>${sections}</body></html>`;
  const fileName = `bulk-cdc-assessment-reports.html`;
  if (Platform.OS === "web") {
    const popup = window.open("", "_blank");
    if (!popup) throw new Error("Please allow pop-ups to print the selected reports.");
    popup.document.write(html); popup.document.close(); popup.focus();
    setTimeout(() => popup.print(), 250);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Report sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or share selected reports", mimeType: "text/html" });
}

export type ClassAssessmentAverageRow = {
  student: Student;
  average: number | null;
  records: number;
  lowCount: number;
  grade: string;
};

export function assessmentAverageGrade(average: number | null) {
  if (average === null) return "Pending";
  if (average >= 3.5) return "Advanced";
  if (average >= 2.5) return "Proficient";
  if (average >= 1.5) return "Basic";
  return "Below basic";
}

function summaryBase64(schoolName: string, schoolAddress: string, classLabel: string, frameworkLabel: string, rows: ClassAssessmentAverageRow[]) {
  const workbook = XLSX.utils.book_new();
  const sheetRows = [
    [schoolName],
    [schoolAddress],
    [],
    ["Class-wise average achievement summary"],
    ["Class", classLabel],
    ["Assessment framework", frameworkLabel],
    [],
    ["S.N.", "Student name", "Guardian name", "Average level / 4", "Equivalent %", "Achievement level", "Records", "Low ratings (1–2)"],
    ...rows.map((item, index) => [index + 1, item.student.fullName, item.student.guardianName, item.average === null ? "Pending" : item.average.toFixed(2), item.average === null ? "—" : `${Math.round(item.average / 4 * 100)}%`, item.grade, item.records, item.lowCount]),
    [],
    ["Note", "CDC Classes 1–3 and 4–5 report achievement level; GPA is not calculated in this pathway."],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(sheetRows);
  sheet["!cols"] = [{ wch: 7 }, { wch: 30 }, { wch: 25 }, { wch: 18 }, { wch: 14 }, { wch: 22 }, { wch: 12 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(workbook, sheet, "Average Summary");
  return XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
}

function base64ToBytes(base64: string) {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function exportClassAssessmentAverageExcel(input: { schoolName: string; schoolAddress: string; classLabel: string; frameworkLabel: string; rows: ClassAssessmentAverageRow[] }) {
  const fileName = `class-average-achievement-${input.classLabel.replace(/[^a-zA-Z0-9-]/g, "-")}.xlsx`;
  const base64 = summaryBase64(input.schoolName, input.schoolAddress, input.classLabel, input.frameworkLabel, input.rows);
  if (Platform.OS === "web") {
    const blob = new Blob([base64ToBytes(base64)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = fileName; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url); return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("File sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Save or share average achievement Excel", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function printClassAssessmentAverageSummary(input: { schoolName: string; schoolAddress: string; classLabel: string; frameworkLabel: string; rows: ClassAssessmentAverageRow[] }) {
  const rows = input.rows.map((item, index) => `<tr><td>${index + 1}</td><td>${esc(item.student.fullName)}</td><td>${esc(item.student.guardianName)}</td><td>${item.average === null ? "Pending" : item.average.toFixed(2)}</td><td>${item.average === null ? "—" : `${Math.round(item.average / 4 * 100)}%`}</td><td>${esc(item.grade)}</td><td>${item.records}</td><td>${item.lowCount}</td></tr>`).join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Average achievement summary</title><style>body{font-family:Arial,sans-serif;color:#16263d;padding:28px}h1{color:#123c6b;margin:0 0 4px}h2{color:#1d4ed8;margin:18px 0 6px}p{color:#52657d}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left}th{background:#eaf2ff}td:nth-child(1),td:nth-child(n+4){text-align:center}.note{margin-top:18px;font-size:11px}</style></head><body><h1>${esc(input.schoolName)}</h1><p>${esc(input.schoolAddress)}</p><h2>Class-wise average achievement summary</h2><p><b>Class:</b> ${esc(input.classLabel)} &nbsp; <b>Framework:</b> ${esc(input.frameworkLabel)}</p><table><thead><tr><th>S.N.</th><th>Student</th><th>Guardian</th><th>Average / 4</th><th>Equivalent %</th><th>Achievement level</th><th>Records</th><th>Low ratings</th></tr></thead><tbody>${rows || '<tr><td colspan="8">No assessment records yet.</td></tr>'}</tbody></table><p class="note">CDC Classes 1–3 and 4–5 report achievement level. GPA is not calculated in this continuous-assessment pathway.</p></body></html>`;
  if (Platform.OS === "web") {
    const popup = window.open("", "_blank"); if (!popup) throw new Error("Please allow pop-ups to print the summary."); popup.document.write(html); popup.document.close(); popup.focus(); setTimeout(() => popup.print(), 250); return;
  }
  const uri = `${FileSystem.cacheDirectory}class-average-achievement-summary.html`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Report sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or save average achievement summary as PDF", mimeType: "text/html" });
}
