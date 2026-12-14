import { describe, expect, it } from "vitest";

import { CLASS_ROUTINE, INITIAL_ROUTINE_TEACHERS, getRoutineEntry, getRoutineForTermDay, getRoutinePeriod } from "../lib/class-routine";
import { getRoutineAvailableTeachers, type ProxyAssignment } from "../lib/school-data";

describe("Routine 2083 proxy eligibility", () => {
  it("uses the selected class period to identify the scheduled absent teacher", () => {
    const lesson = getRoutineEntry(CLASS_ROUTINE, 1, "1", "Term 1", "All days");

    expect(lesson?.subject).toBe("Nepali");
    expect(lesson?.teacherIds).toEqual(["routine-chandra"]);
    expect(getRoutinePeriod("1")).toMatchObject({ label: "First", time: "10:11–10:50" });
  });

  it("uses the image-verified corrected lessons when determining routine conflicts", () => {
    expect(getRoutineEntry(CLASS_ROUTINE, 7, "2", "Term 1", "All days")).toMatchObject({
      subject: "Mathematics",
      teacherIds: ["routine-home"],
    });
    expect(getRoutineEntry(CLASS_ROUTINE, 10, "2", "Term 1", "All days")).toMatchObject({
      subject: "Science",
      teacherIds: ["routine-paras"],
    });
    const eligibleIds = getRoutineAvailableTeachers(
      INITIAL_ROUTINE_TEACHERS,
      [],
      CLASS_ROUTINE,
      "2083-05-11",
      10,
      "2",
      "routine-paras",
    ).map((teacher) => teacher.id);

    expect(eligibleIds).not.toContain("routine-home");
    expect(eligibleIds).not.toContain("routine-sandip");
    expect(eligibleIds).not.toContain("routine-surya");
    expect(eligibleIds).not.toContain("routine-paras");
  });

  it("excludes all staff assigned to lessons elsewhere in the same routine period", () => {
    const eligibleIds = getRoutineAvailableTeachers(
      INITIAL_ROUTINE_TEACHERS,
      [],
      CLASS_ROUTINE,
      "2083-05-11",
      1,
      "1",
      "routine-chandra",
    ).map((teacher) => teacher.id);

    expect(eligibleIds).toContain("routine-home");
    expect(eligibleIds).not.toContain("routine-chandra");
    expect(eligibleIds).not.toContain("routine-paras");
    expect(eligibleIds).not.toContain("routine-sumanta");
    expect(eligibleIds).not.toContain("routine-basanta");
  });

  it("removes an already assigned cover teacher from the same B.S. date and period", () => {
    const existingAssignment: ProxyAssignment = {
      id: "proxy-test-1",
      date: "2083-05-11",
      classNumber: 1,
      period: "1",
      absentTeacherId: "routine-chandra",
      coverTeacherId: "routine-home",
      createdAt: "2083-05-11T00:00:00.000+05:45",
    };

    const eligibleIds = getRoutineAvailableTeachers(
      INITIAL_ROUTINE_TEACHERS,
      [existingAssignment],
      CLASS_ROUTINE,
      "2083-05-11",
      2,
      "1",
      "routine-paras",
    ).map((teacher) => teacher.id);

    expect(eligibleIds).not.toContain("routine-home");
  });

  it("uses a weekday override instead of the all-days routine for proxy eligibility", () => {
    const mondayOverride = {
      ...CLASS_ROUTINE.find((entry) => entry.classNumber === 1 && entry.period === "1")!,
      id: "routine-term-1-monday-1-1",
      day: "Monday" as const,
      subject: "Mathematics",
      teacherIds: ["routine-home"],
    };
    const mondayRoutine = getRoutineForTermDay([...CLASS_ROUTINE, mondayOverride], "Term 1", "Monday");

    expect(getRoutineEntry(mondayRoutine, 1, "1", "Term 1", "Monday")?.teacherIds).toEqual(["routine-home"]);
    const eligibleIds = getRoutineAvailableTeachers(INITIAL_ROUTINE_TEACHERS, [], mondayRoutine, "2083-05-11", 1, "1", "routine-home").map((teacher) => teacher.id);
    expect(eligibleIds).toContain("routine-chandra");
    expect(eligibleIds).not.toContain("routine-home");
  });
});
