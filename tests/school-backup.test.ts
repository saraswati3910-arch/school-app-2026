import { describe, expect, it } from "vitest";

import { createSchoolBackup, parseSchoolBackup } from "../lib/school-backup-core";
import { EMPTY_SCHOOL_STATE } from "../lib/school-data";

describe("school backup", () => {
  it("round-trips the complete school state", () => {
    const state = {
      ...EMPTY_SCHOOL_STATE,
      students: [{ id: "s1", fullName: "Anil Karki", classNumber: 2 as const, dateOfBirth: "2078-02-10", parentNames: "Ramesh Karki", guardianName: "Sita Karki", guardianPhone: "9800000000", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }],
    };
    const restored = parseSchoolBackup(createSchoolBackup(state, "Shree Saraswati Secondary School", "Kanakai-2, Jamunabari, Jhapa"));
    expect(restored).toMatchObject(state);
    expect(restored.schoolIdentity).toEqual({ name: "Shree Saraswati Secondary School", address: "Kanakai-2, Jamunabari, Jhapa" });
    expect(restored.marksPermissions).toEqual([]);
  });

  it("rejects invalid JSON and incompatible versions", () => {
    expect(() => parseSchoolBackup("not-json")).toThrow("valid JSON");
    expect(() => parseSchoolBackup(JSON.stringify({ backupVersion: 2, state: EMPTY_SCHOOL_STATE }))).toThrow("incompatible");
  });
});
