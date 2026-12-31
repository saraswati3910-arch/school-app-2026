import type { ContinuousAssessmentRecord, ExamTerm } from "@/lib/school-data";

export function normalizeAssessmentSubject(area: string) {
  if (area === "सामाजिक अध्ययन") return "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा";
  if (area === "स्वास्थ्य/शारीरिक/सिर्जनात्मक") return "स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला";
  return area;
}

export type SubjectAchievementGrade = {
  area: string;
  outcomesAssessed: number;
  totalLevel: number;
  possibleLevel: number;
  percentage: number | null;
  grade: string;
  gradePoint: number | null;
  descriptor: string;
};

const LETTER_GRADE_BANDS = [
  { min: 90, grade: "A+", gradePoint: 4.0, descriptor: "सर्वोत्तम / Outstanding" },
  { min: 80, grade: "A", gradePoint: 3.6, descriptor: "अत्युत्तम / Excellent" },
  { min: 70, grade: "B+", gradePoint: 3.2, descriptor: "उत्कृष्ट / Very Good" },
  { min: 60, grade: "B", gradePoint: 2.8, descriptor: "उत्तम / Good" },
  { min: 50, grade: "C+", gradePoint: 2.4, descriptor: "सन्तोषजनक / Satisfactory" },
  { min: 40, grade: "C", gradePoint: 2.0, descriptor: "ग्राह्य / Acceptable" },
  { min: 35, grade: "D", gradePoint: 1.6, descriptor: "आधारभूत / Basic" },
] as const;

export function gradeAchievementPercentage(percentage: number | null) {
  if (percentage === null || !Number.isFinite(percentage)) {
    return { grade: "—", gradePoint: null, descriptor: "मूल्याङ्कन नभएको" };
  }
  const band = LETTER_GRADE_BANDS.find((item) => percentage >= item.min);
  return band
    ? { grade: band.grade, gradePoint: band.gradePoint, descriptor: band.descriptor }
    : { grade: "NG", gradePoint: null, descriptor: "अवर्गीकृत / Not Graded" };
}

function isLaterAssessment(candidate: ContinuousAssessmentRecord, previous: ContinuousAssessmentRecord) {
  if (candidate.assessedDate !== previous.assessedDate) return candidate.assessedDate > previous.assessedDate;
  if (candidate.phase !== previous.phase) return candidate.phase === "after_support";
  return candidate.updatedAt > previous.updatedAt;
}

/**
 * One final rating per learning outcome is counted. An after-support rating
 * is used for the same-date tie; the outcome is never counted twice.
 * When the same outcome is assessed again in a later term, each term remains
 * a separate assessment record.
 */
export function getFinalAssessedOutcomes(records: ContinuousAssessmentRecord[], term?: ExamTerm) {
  const selected = new Map<string, ContinuousAssessmentRecord>();
  for (const record of records) {
    const recordTerm = record.term ?? "Yearly";
    if (term && recordTerm !== term) continue;
    const key = [term ? recordTerm : "all-terms", record.framework, record.classNumber, record.area, record.lesson ?? "", record.indicator].join("::");
    const previous = selected.get(key);
    if (!previous || isLaterAssessment(record, previous)) selected.set(key, record);
  }
  return [...selected.values()].sort((a, b) => a.area.localeCompare(b.area) || (a.lesson ?? "").localeCompare(b.lesson ?? "") || a.indicator.localeCompare(b.indicator));
}

export function calculateSubjectAchievementGrades(
  records: ContinuousAssessmentRecord[],
  classNumber: number,
  term?: ExamTerm,
): SubjectAchievementGrade[] {
  const effective = getFinalAssessedOutcomes(records, term).filter((record) => record.classNumber === classNumber);
  const byArea = new Map<string, ContinuousAssessmentRecord[]>();
  for (const record of effective) {
    const area = normalizeAssessmentSubject(record.area);
    byArea.set(area, [...(byArea.get(area) ?? []), record]);
  }
  return [...byArea.entries()].map(([area, items]) => {
    const totalLevel = items.reduce((sum, item) => sum + item.rating, 0);
    const outcomesAssessed = items.length;
    const possibleLevel = outcomesAssessed * 4;
    const percentage = possibleLevel ? totalLevel / possibleLevel * 100 : null;
    return { area, outcomesAssessed, totalLevel, possibleLevel, percentage, ...gradeAchievementPercentage(percentage) };
  }).sort((a, b) => a.area.localeCompare(b.area));
}

