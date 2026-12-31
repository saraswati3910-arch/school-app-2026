import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";
import * as XLSX from "xlsx";
import type { AssessmentFramework, ContinuousAssessmentRecord, ExamTerm, Student } from "@/lib/school-data";
import { calculateSubjectAchievementGrades, gradeAchievementPercentage } from "./assessment-grade-data";
export { getFinalAssessedOutcomes } from "./assessment-grade-data";

function esc(value: unknown) { return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c)); }
export function assessmentGrade(rating: number) {
  if (rating >= 4) return "उच्च उपलब्धि / Advanced";
  if (rating >= 3) return "अपेक्षित उपलब्धि / Proficient";
  if (rating >= 2) return "आंशिक उपलब्धि / Basic";
  return "सुधारात्मक सहयोग चाहिने / Below basic";
}

export function buildAssessmentReportHtml(schoolName: string, schoolAddress: string, student: Student, records: ContinuousAssessmentRecord[]) {
  const rows = records.slice().sort((a, b) => a.area.localeCompare(b.area) || a.indicator.localeCompare(b.indicator)).map((r) => `<tr><td>${esc(r.lesson || r.area)}</td><td>${esc(r.area)}</td><td>${esc(r.indicator)}</td><td>${esc(r.assessmentMethod || "—")}</td><td><b>स्तर ${r.rating}</b></td><td>${esc(assessmentGrade(r.rating))}</td><td>${r.phase === "after_support" ? "सहयोगपछि पुनर्मूल्याङ्कन" : "नियमित"}</td><td>${esc(r.assessedDate)}</td><td>${esc(r.evidence)}</td><td>${esc(r.nextStep)}</td></tr>`).join("");
  return `<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>${esc(student.fullName)} - प्रगति विवरण</title><style>body{font-family:Arial,sans-serif;color:#16263d;padding:28px}h1{margin:0 0 4px;color:#123c6b}h2{margin:22px 0 8px;color:#1d4ed8}p{margin:4px 0;color:#52657d}.meta{border:1px solid #d8e1ec;border-radius:8px;padding:12px;margin:18px 0;background:#f7faff}table{border-collapse:collapse;width:100%;font-size:11px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left;vertical-align:top}th{background:#eaf2ff}.print-note{margin-top:24px;font-size:11px;color:#64748b}@media print{.print-note{display:none}}</style></head><body><h1>${esc(schoolName)}</h1><p>${esc(schoolAddress)}</p><h2>विद्यार्थीको निरन्तर मूल्याङ्कन प्रगति विवरण</h2><div class="meta"><b>विद्यार्थी:</b> ${esc(student.fullName)} &nbsp; <b>कक्षा:</b> ${student.classNumber} &nbsp; <b>अभिभावक:</b> ${esc(student.guardianName)}</div><table><thead><tr><th>Lesson/Theme</th><th>विषय/क्षेत्र</th><th>Learning outcome / सूचक</th><th>मूल्याङ्कन विधि</th><th>उपलब्धि स्तर</th><th>Grade</th><th>चरण</th><th>मिति (वि.सं.)</th><th>प्रमाण/टिप्पणी</th><th>अर्को कदम</th></tr></thead><tbody>${rows || '<tr><td colspan="10">अहिलेसम्म मूल्याङ्कन अभिलेख छैन।</td></tr>'}</tbody></table><p class="print-note">यो CDC achievement-level report हो: स्तर १ = सुधारात्मक सहयोग चाहिने, २ = आधारभूत, ३ = अपेक्षित उपलब्धि, ४ = उच्च उपलब्धि। यस report मा GPA समावेश गरिएको छैन।</p></body></html>`;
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
  const sections = students.map(({ student, records }) => `<section><h2>${esc(student.fullName)} · कक्षा ${student.classNumber}</h2><table><thead><tr><th>Lesson/Theme</th><th>विषय</th><th>Learning outcome / सूचक</th><th>मूल्याङ्कन विधि</th><th>स्तर</th><th>Grade</th><th>चरण</th><th>मिति</th></tr></thead><tbody>${records.map((r) => `<tr><td>${esc(r.lesson || r.area)}</td><td>${esc(r.area)}</td><td>${esc(r.indicator)}</td><td>${esc(r.assessmentMethod || "—")}</td><td>${r.rating}</td><td>${esc(assessmentGrade(r.rating))}</td><td>${r.phase === "after_support" ? "सहयोगपछि पुनर्मूल्याङ्कन" : "नियमित"}</td><td>${esc(r.assessedDate)}</td></tr>`).join("") || '<tr><td colspan="8">अभिलेख छैन।</td></tr>'}</tbody></table></section>`).join("");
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


export function buildStudentSubjectGradeSheetHtml(input: {
  schoolName: string;
  schoolAddress: string;
  student: Student;
  framework: AssessmentFramework;
  term?: ExamTerm;
  records: ContinuousAssessmentRecord[];
  subjectAreas: string[];
}) {
  const summaries = calculateSubjectAchievementGrades(input.records, input.student.classNumber, input.term);
  const byArea = new Map(summaries.map((row) => [row.area, row]));
  const areas = [...input.subjectAreas, ...summaries.map((row) => row.area).filter((area) => !input.subjectAreas.includes(area))];
  const rows = areas.map((area, index) => {
    const item = byArea.get(area);
    return `<tr><td>${index + 1}</td><td>${esc(area)}</td><td class="center">${item?.outcomesAssessed ?? 0}</td><td class="center">${item?.percentage === null || item?.percentage === undefined ? "—" : item.percentage.toFixed(2) + "%"}</td><td class="center grade">${esc(item?.grade ?? "—")}</td><td class="center">${item?.gradePoint === null || item?.gradePoint === undefined ? "—" : item.gradePoint.toFixed(1)}</td><td>${esc(item?.descriptor ?? "मूल्याङ्कन बाँकी")}</td></tr>`;
  }).join("");
  const totalOutcomes = summaries.reduce((sum, item) => sum + item.outcomesAssessed, 0);
  const frameworkLabel = input.framework === "grades-1-3" ? "कक्षा १–३" : "कक्षा ४–५";
  return `<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>${esc(input.student.fullName)} - विषयगत उपलब्धि ग्रेडसिट</title><style>
    @page{size:A4 portrait;margin:16mm}body{font-family:Arial,sans-serif;color:#172b45;margin:0;padding:22px}
    h1{font-size:20px;color:#153c68;margin:0 0 4px}h2{font-size:16px;margin:20px 0 8px;color:#1c4e80}
    p{margin:4px 0;color:#53677f;font-size:12px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;border:1px solid #d6e0ec;background:#f7faff;padding:12px;margin:16px 0}
    table{width:100%;border-collapse:collapse;font-size:11px;margin-top:14px}th,td{border:1px solid #b9c8da;padding:8px;text-align:left;vertical-align:middle}
    th{background:#eaf2ff;color:#163e68}.center{text-align:center}.grade{font-size:14px;font-weight:700}
    .foot{margin-top:15px;background:#f7faff;border:1px solid #d6e0ec;padding:10px;font-size:11px;line-height:1.6}
    .sign{display:flex;justify-content:space-between;margin-top:48px;font-size:11px}.sign span{border-top:1px solid #52657d;padding-top:6px;width:30%;text-align:center}
    @media print{body{padding:0}.no-print{display:none}}
  </style></head><body>
    <h1>${esc(input.schoolName)}</h1><p>${esc(input.schoolAddress)}</p>
    <h2>विद्यार्थीको विषयगत समग्र उपलब्धि ग्रेडसिट</h2>
    <div class="meta"><div><b>विद्यार्थी:</b> ${esc(input.student.fullName)}</div><div><b>कक्षा:</b> ${input.student.classNumber}</div>
      <div><b>अभिभावक:</b> ${esc(input.student.guardianName)}</div><div><b>मूल्याङ्कन समूह:</b> ${frameworkLabel}</div>
      <div><b>अवधि:</b> ${esc(input.term ?? "समग्र (सबै term)")}</div><div><b>मूल्याङ्कन भएका सिकाइ उपलब्धि:</b> ${totalOutcomes}</div>
    </div>
    <table><thead><tr><th>क्र.सं.</th><th>विषय / विषयक्षेत्र</th><th>मूल्याङ्कन गरिएका उपलब्धि</th><th>उपलब्धि प्रतिशत</th><th>ग्रेड</th><th>GP</th><th>उपलब्धि स्तर</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="foot"><b>गणना विधि:</b> (मूल्याङ्कन गरिएका सिकाइ उपलब्धिका स्तरको जम्मा ÷ (४ × मूल्याङ्कन गरिएका सिकाइ उपलब्धिको सङ्ख्या)) × १००। मूल्याङ्कन नभएका उपलब्धि शून्य मानिएको छैन। सहयोगपछि पुनर्मूल्याङ्कन गरिएको भए सोही उपलब्धिको पछिल्लो सहयोगपछिको स्तर मात्र गणना गरिएको छ।<br/>
    <b>ग्रेड आधार:</b> लेटर ग्रेडिङ निर्देशिका २०८३ को अनुसूची–१ (A+ ९०+, A ८०+, B+ ७०+, B ६०+, C+ ५०+, C ४०+, D ३५+, NG ३५% भन्दा कम) अनुसार। यो निरन्तर मूल्याङ्कनको विषयगत उपलब्धि प्रतिवेदन हो; यसबाट GPA निकालिएको छैन।</div>
    <div class="sign"><span>कक्षा शिक्षक</span><span>प्रधानाध्यापक</span><span>मिति</span></div>
    <p class="no-print">Print वा Save as PDF गर्न ब्राउजरको print प्रयोग गर्नुहोस्।</p>
  </body></html>`;
}

export async function printStudentSubjectGradeSheet(input: {
  schoolName: string;
  schoolAddress: string;
  student: Student;
  framework: AssessmentFramework;
  term?: ExamTerm;
  records: ContinuousAssessmentRecord[];
  subjectAreas: string[];
}) {
  const html = buildStudentSubjectGradeSheetHtml(input);
  const fileName = `subject-grade-sheet-class-${input.student.classNumber}-${input.student.fullName.replace(/[^a-zA-Z0-9-]/g, "-")}.html`;
  if (Platform.OS === "web") {
    const popup = window.open("", "_blank");
    if (!popup) throw new Error("Please allow pop-ups to print the subject grade sheet.");
    popup.document.write(html); popup.document.close(); popup.focus();
    setTimeout(() => popup.print(), 300);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Report sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or share subject grade sheet", mimeType: "text/html" });
}

export async function printBulkStudentSubjectGradeSheets(
  schoolName: string,
  schoolAddress: string,
  reports: Array<{ student: Student; framework: AssessmentFramework; term?: ExamTerm; records: ContinuousAssessmentRecord[]; subjectAreas: string[] }>,
) {
  if (!reports.length) throw new Error("Select at least one student to print subject grade sheets.");
  const sections = reports.map((report) => {
    const html = buildStudentSubjectGradeSheetHtml({ schoolName, schoolAddress, ...report });
    return html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>"));
  }).join('<div style="break-after:page"></div>');
  const html = `<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>Bulk subject grade sheets</title><style>@page{size:A4 portrait;margin:16mm}body{font-family:Arial,sans-serif;color:#172b45;margin:0;padding:22px}h1{font-size:20px;color:#153c68;margin:0 0 4px}h2{font-size:16px;margin:20px 0 8px;color:#1c4e80}p{margin:4px 0;color:#53677f;font-size:12px}.meta{display:grid;grid-template-columns:1fr 1fr;gap:8px;border:1px solid #d6e0ec;background:#f7faff;padding:12px;margin:16px 0}table{width:100%;border-collapse:collapse;font-size:11px;margin-top:14px}th,td{border:1px solid #b9c8da;padding:8px;text-align:left;vertical-align:middle}th{background:#eaf2ff;color:#163e68}.center{text-align:center}.grade{font-size:14px;font-weight:700}.foot{margin-top:15px;background:#f7faff;border:1px solid #d6e0ec;padding:10px;font-size:11px;line-height:1.6}.sign{display:flex;justify-content:space-between;margin-top:48px;font-size:11px}.sign span{border-top:1px solid #52657d;padding-top:6px;width:30%;text-align:center}@media print{body{padding:0}}</style></head><body>${sections}</body></html>`;
  if (Platform.OS === "web") {
    const popup = window.open("", "_blank");
    if (!popup) throw new Error("Please allow pop-ups to print selected subject grade sheets.");
    popup.document.write(html); popup.document.close(); popup.focus();
    setTimeout(() => popup.print(), 300);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}selected-student-subject-grade-sheets.html`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("Report sharing is not available on this device.");
  await Sharing.shareAsync(uri, { dialogTitle: "Print or share selected subject grade sheets", mimeType: "text/html" });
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
  return gradeAchievementPercentage(average / 4 * 100).grade;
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


export async function printClassAssessmentArchive(input: {
  schoolName: string;
  schoolAddress: string;
  classLabel: string;
  academicYear?: string;
  students: Student[];
  records: ContinuousAssessmentRecord[];
}) {
  const studentsById = new Map(input.students.map((student) => [student.id, student]));
  const latest = (items: ContinuousAssessmentRecord[]) => [...items].sort((a, b) =>
    (b.assessedDate || "").localeCompare(a.assessedDate || "") ||
    (b.updatedAt || "").localeCompare(a.updatedAt || "")
  )[0];
  const subjects = [...new Set(input.records.map((record) => record.area))].sort((a, b) => a.localeCompare(b, "ne"));
  const subjectSections = subjects.map((subject, subjectIndex) => {
    const subjectRecords = input.records.filter((record) => record.area === subject);
    const groupKeys = [...new Set(subjectRecords.map((record) => JSON.stringify([record.term ?? "Yearly", record.lesson || "पाठ उल्लेख छैन", record.indicator])))].sort((a, b) => a.localeCompare(b, "ne"));
    const groups = groupKeys.map((key, groupIndex) => {
      const [term, lesson, indicator] = JSON.parse(key) as [string, string, string];
      const matching = subjectRecords.filter((record) => (record.term ?? "Yearly") === term && (record.lesson || "पाठ उल्लेख छैन") === lesson && record.indicator === indicator);
      const rows = input.students.map((student, studentIndex) => {
        const own = matching.filter((record) => record.studentId === student.id);
        if (!own.length) return "";
        const regular = latest(own.filter((record) => record.phase === "regular"));
        const reassessment = latest(own.filter((record) => record.phase === "after_support"));
        const finalRecord = reassessment ?? regular;
        return `<tr><td class="center">${studentIndex + 1}</td><td>${esc(student.fullName)}</td><td class="center">${esc(regular ? String(regular.rating) : "—")}</td><td class="center">${esc(regular?.assessedDate ?? "—")}</td><td class="center">${esc(reassessment ? String(reassessment.rating) : "—")}</td><td class="center">${esc(reassessment?.assessedDate ?? "—")}</td><td class="center strong">${esc(finalRecord ? String(finalRecord.rating) : "—")}</td><td>${esc(finalRecord?.nextStep || regular?.nextStep || "—")}</td></tr>`;
      }).join("");
      return `<div class="outcome-block"><div class="outcome-heading"><span>उपलब्धि ${groupIndex + 1}</span><b>${esc(indicator)}</b></div><p class="submeta">अवधि: ${esc(term)} &nbsp; | &nbsp; पाठ / अध्याय: ${esc(lesson)}</p><table><thead><tr><th>क्र.सं.</th><th>विद्यार्थीको नाम</th><th>नियमित स्तर</th><th>नियमित मिति</th><th>सहयोगपछिको स्तर</th><th>पुनर्मूल्याङ्कन मिति</th><th>अन्तिम स्तर</th><th>सुधार / कैफियत</th></tr></thead><tbody>${rows || '<tr><td colspan="8">अभिलेख छैन।</td></tr>'}</tbody></table></div>`;
    }).join("");
    return `<section class="subject-section"><div class="subject-title"><span>विषय ${subjectIndex + 1}</span><h2>${esc(subject)}</h2></div>${groups}</section>`;
  }).join("");
  const assessedCount = input.records.length;
  const html = `<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>${esc(input.classLabel)} - निरन्तर मूल्याङ्कन स्थायी अभिलेख</title><style>
    @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}body{font-family:Arial,"Noto Sans Devanagari",sans-serif;color:#172b45;margin:0;font-size:10px;line-height:1.45}
    .cover{text-align:center;border:2px solid #1d4268;padding:18px;margin-bottom:16px}.school{font-size:20px;font-weight:800;color:#153c68}.address{font-size:11px;margin:3px 0 12px}.main-title{font-size:17px;font-weight:800;margin:6px 0}.cover-meta{display:flex;justify-content:center;gap:28px;margin-top:10px;font-size:12px;font-weight:700}
    .guide{border:1px solid #b9c8da;background:#f5f8fc;padding:9px;margin:10px 0 16px;font-size:10px}.subject-section{break-before:page;page-break-before:always}.subject-title{display:flex;align-items:center;gap:12px;border-bottom:2px solid #244d78;padding:8px 0;margin-bottom:10px}.subject-title span{font-weight:700;color:#fff;background:#244d78;padding:5px 10px}.subject-title h2{font-size:17px;margin:0;color:#153c68}
    .outcome-block{margin:10px 0 16px;break-inside:avoid;page-break-inside:avoid}.outcome-heading{background:#eaf2fb;border:1px solid #b9c8da;padding:7px;display:flex;gap:10px}.outcome-heading span{font-weight:800;color:#244d78}.outcome-heading b{font-size:11px}.submeta{margin:4px 0 6px;color:#52657d;font-weight:700}
    table{width:100%;border-collapse:collapse;table-layout:auto;font-size:9px}th,td{border:1px solid #aebed0;padding:5px 6px;text-align:left;vertical-align:middle}th{background:#dce8f5;color:#173c62;font-weight:800}.center{text-align:center}.strong{font-weight:800;font-size:12px}
    .legend{margin-top:14px;border:1px solid #b9c8da;padding:8px;background:#fafcff}.signatures{display:flex;justify-content:space-between;margin:30px 8px 10px}.signatures span{border-top:1px solid #52657d;width:22%;text-align:center;padding-top:5px;font-size:10px}
    .empty{padding:20px;text-align:center;border:1px solid #b9c8da}@media print{.subject-section{break-before:page}.outcome-block{break-inside:avoid}thead{display:table-header-group}tr{break-inside:avoid}}
  </style></head><body>
    <header class="cover"><div class="school">${esc(input.schoolName)}</div><div class="address">${esc(input.schoolAddress)}</div><div class="main-title">निरन्तर मूल्याङ्कन — विषयगत तथा पाठगत स्थायी अभिलेख</div><div>CDC उपलब्धि अभिलेख · कक्षा शिक्षक तथा विद्यालय अभिलेख प्रयोजनका लागि</div><div class="cover-meta"><span>कक्षा: ${esc(input.classLabel)}</span><span>शैक्षिक सत्र: ${esc(input.academicYear || "........................")}</span><span>जम्मा अभिलेख: ${assessedCount}</span></div></header>
    <div class="guide"><b>अभिलेख हेर्ने तरिका:</b> विषयअनुसार छुट्याइएको छ। प्रत्येक विषयभित्र अवधि, पाठ/अध्याय र सिकाइ उपलब्धि क्रमसँग छन्। प्रत्येक विद्यार्थीको नियमित स्तर र सहयोगपछिको पुनर्मूल्याङ्कन छुट्टाछुट्टै देखिन्छ। “अन्तिम स्तर” मा पछिल्लो पुनर्मूल्याङ्कन भए त्यसलाई, नभए नियमित स्तरलाई देखाइएको छ।<br/><b>स्तर:</b> १ = अझै सहयोग चाहिन्छ · २ = आंशिक उपलब्धि · ३ = अपेक्षित उपलब्धि · ४ = उच्च उपलब्धि। “—” को अर्थ सो चरणको अभिलेख छैन।</div>
    ${subjectSections || '<div class="empty">यस कक्षाको निरन्तर मूल्याङ्कन अभिलेख उपलब्ध छैन।</div>'}
    <div class="legend"><b>विद्यालय अभिलेख प्रमाणीकरण:</b> यो विवरण उपलब्ध सुरक्षित डिजिटल अभिलेखका आधारमा तयार गरिएको हो। कुनै मूल्याङ्कन नभएको स्थानलाई शून्य मानिएको छैन। आवश्यक परे मूल डिजिटल अभिलेखसँग रुजु गर्नुहोस्.</div>
    <div class="signatures"><span>विषय शिक्षक</span><span>कक्षा शिक्षक</span><span>प्रधानाध्यापक</span><span>प्रिन्ट मिति: ....................</span></div>
  </body></html>`;
  const fileName = `continuous-assessment-archive-class-${input.classLabel.replace(/[^a-zA-Z0-9-]/g, "-")}.html`;
  if (Platform.OS === "web") {
    const popup = window.open("", "_blank");
    if (!popup) throw new Error("अभिलेख प्रिन्ट गर्न नयाँ ट्याब खोल्ने अनुमति दिनुहोस्।");
    popup.document.write(html); popup.document.close(); popup.focus();
    setTimeout(() => popup.print(), 350);
    return;
  }
  const uri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(uri, html, { encoding: FileSystem.EncodingType.UTF8 });
  if (!(await Sharing.isAvailableAsync())) throw new Error("यस उपकरणमा प्रिन्ट वा शेयर सुविधा उपलब्ध छैन।");
  await Sharing.shareAsync(uri, { dialogTitle: "कक्षाको निरन्तर मूल्याङ्कन स्थायी अभिलेख", mimeType: "text/html" });
}
