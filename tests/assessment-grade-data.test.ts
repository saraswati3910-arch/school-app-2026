import { describe, expect, it } from "vitest";

import { calculateSubjectAchievementGrades, getFinalAssessedOutcomes, gradeAchievementPercentage } from "../lib/assessment-grade-data";
import { getAssessmentRatingLabel, type ContinuousAssessmentRecord } from "../lib/school-data";

function assessment(input: Partial<ContinuousAssessmentRecord> & Pick<ContinuousAssessmentRecord, "id" | "rating" | "phase" | "assessedDate">): ContinuousAssessmentRecord {
  return {
    id: input.id,
    studentId: input.studentId ?? "student-1",
    classNumber: input.classNumber ?? 3,
    framework: input.framework ?? "grades-1-3",
    term: input.term ?? "First Term",
    lesson: input.lesson ?? "Theme 1",
    area: input.area ?? "गणित",
    indicator: input.indicator ?? input.id,
    assessmentMethod: input.assessmentMethod ?? "कक्षा कार्य",
    rating: input.rating,
    phase: input.phase,
    assessedDate: input.assessedDate,
    createdAt: input.createdAt ?? "2026-01-01T00:00:00.000Z",
    updatedAt: input.updatedAt ?? input.assessedDate,
  };
}

describe("CDC continuous assessment grade calculation", () => {
  it("calculates a subject grade from however many unique learning outcomes have been assessed", () => {
    const records = [
      assessment({ id: "lo-1", indicator: "LO 1", rating: 4, phase: "regular", assessedDate: "2083-04-01" }),
      assessment({ id: "lo-2", indicator: "LO 2", rating: 3, phase: "regular", assessedDate: "2083-04-02" }),
      assessment({ id: "lo-3", indicator: "LO 3", rating: 2, phase: "regular", assessedDate: "2083-04-03" }),
    ];
    expect(calculateSubjectAchievementGrades(records, 3, "First Term")).toMatchObject([
      { area: "गणित", outcomesAssessed: 3, totalLevel: 9, possibleLevel: 12, percentage: 75, grade: "B+", gradePoint: 3.2 },
    ]);
  });

  it("counts one learning outcome once and uses the after-support rating instead of adding it twice", () => {
    const records = [
      assessment({ id: "regular", indicator: "LO 1", rating: 1, phase: "regular", assessedDate: "2083-04-01" }),
      assessment({ id: "support", indicator: "LO 1", rating: 3, phase: "after_support", assessedDate: "2083-04-01" }),
    ];
    expect(getFinalAssessedOutcomes(records, "First Term")).toHaveLength(1);
    expect(calculateSubjectAchievementGrades(records, 3, "First Term")).toMatchObject([
      { outcomesAssessed: 1, totalLevel: 3, percentage: 75, grade: "B+" },
    ]);
  });

  it("uses the latest assessment of a repeated learning outcome for the cumulative year sheet", () => {
    const records = [
      assessment({ id: "term-1", indicator: "LO 1", rating: 2, phase: "regular", assessedDate: "2083-04-01", term: "First Term" }),
      assessment({ id: "term-2", indicator: "LO 1", rating: 4, phase: "regular", assessedDate: "2083-08-01", term: "Second Term" }),
    ];
    expect(getFinalAssessedOutcomes(records)).toHaveLength(1);
    expect(calculateSubjectAchievementGrades(records, 3)).toMatchObject([
      { outcomesAssessed: 1, totalLevel: 4, percentage: 100, grade: "A+" },
    ]);
    expect(calculateSubjectAchievementGrades(records, 3, "First Term")).toMatchObject([
      { outcomesAssessed: 1, totalLevel: 2, percentage: 50, grade: "C+" },
    ]);
  });

  it("uses the same 2083 letter-grading schedule for both CDC groups", () => {
    const grade4Records = [
      assessment({ id: "class4-a", classNumber: 4, framework: "grades-4-5", rating: 1, phase: "regular", assessedDate: "2083-04-01", area: "नेपाली", indicator: "पठन" }),
      assessment({ id: "class4-b", classNumber: 4, framework: "grades-4-5", rating: 4, phase: "regular", assessedDate: "2083-04-02", area: "नेपाली", indicator: "लेखन" }),
    ];
    expect(calculateSubjectAchievementGrades(grade4Records, 4)).toMatchObject([
      { area: "नेपाली", outcomesAssessed: 2, totalLevel: 5, possibleLevel: 8, percentage: 62.5, grade: "B", gradePoint: 2.8 },
    ]);
  });

  it("does not assign a grade before any outcome is assessed and applies the 2083 NG and D cutoffs", () => {
    expect(calculateSubjectAchievementGrades([], 1)).toEqual([]);
    expect(gradeAchievementPercentage(34.99)).toMatchObject({ grade: "NG", gradePoint: null });
    expect(gradeAchievementPercentage(35)).toMatchObject({ grade: "D", gradePoint: 1.6 });
    expect(gradeAchievementPercentage(90)).toMatchObject({ grade: "A+", gradePoint: 4 });
  });

  it("merges legacy and official subject labels for the same learning outcome", () => {
    const records = [
      assessment({ id: "legacy", area: "सामाजिक अध्ययन", indicator: "LO 1", rating: 2, phase: "regular", assessedDate: "2083-04-01" }),
      assessment({ id: "official", area: "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा", indicator: "LO 1", rating: 4, phase: "regular", assessedDate: "2083-04-02" }),
    ];
    expect(getFinalAssessedOutcomes(records)).toHaveLength(1);
    expect(calculateSubjectAchievementGrades(records, 3)).toMatchObject([
      { area: "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा", outcomesAssessed: 1, totalLevel: 4, percentage: 100, grade: "A+" },
    ]);
  });

  it("applies every 2083 letter-grade boundary exactly", () => {
    expect(gradeAchievementPercentage(89.99).grade).toBe("A");
    expect(gradeAchievementPercentage(79.99).grade).toBe("B+");
    expect(gradeAchievementPercentage(69.99).grade).toBe("B");
    expect(gradeAchievementPercentage(59.99).grade).toBe("C+");
    expect(gradeAchievementPercentage(49.99).grade).toBe("C");
    expect(gradeAchievementPercentage(39.99).grade).toBe("D");
    expect(gradeAchievementPercentage(34.99).grade).toBe("NG");
  });


  it("shows the correct CDC level descriptors for each grade group", () => {
    expect(getAssessmentRatingLabel("grades-1-3", 1)).toContain("कमजोर");
    expect(getAssessmentRatingLabel("grades-1-3", 3)).toContain("राम्रो");
    expect(getAssessmentRatingLabel("grades-4-5", 1)).toContain("आधारभूतभन्दा कम");
    expect(getAssessmentRatingLabel("grades-4-5", 3)).toContain("दक्ष");
  });
});
