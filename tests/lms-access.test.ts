import { describe, expect, it } from "vitest";
import { LMS_CLASS_LEVELS, canManageLmsContent, isAllowedLmsExternalUrl, isLmsClassLevel } from "../lib/lms-access";

describe("LMS class levels", () => {
  it("supports Nursery, KG and every grade from 1 through 10", () => {
    expect(LMS_CLASS_LEVELS).toEqual(["nursery", "kg", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    for (const level of LMS_CLASS_LEVELS) expect(isLmsClassLevel(level)).toBe(true);
  });
  it("rejects unsupported class codes", () => {
    expect(isLmsClassLevel("11")).toBe(false);
    expect(isLmsClassLevel("kindergarten")).toBe(false);
    expect(isLmsClassLevel("-1")).toBe(false);
  });
});

describe("LMS authorisation rules", () => {
  it("allows administrators to manage any course", () => {
    expect(canManageLmsContent("admin", "admin@school.test", "teacher@school.test")).toBe(true);
  });
  it("allows an assigned teacher but not a different teacher", () => {
    expect(canManageLmsContent("class_teacher", "TEACHER@school.test", "teacher@school.test")).toBe(true);
    expect(canManageLmsContent("class_teacher", "other@school.test", "teacher@school.test")).toBe(false);
  });
  it("does not allow guardians, viewers or accountants to edit", () => {
    for (const role of ["guardian", "viewer", "accountant"]) {
      expect(canManageLmsContent(role, "teacher@school.test", "teacher@school.test")).toBe(false);
    }
  });
});

describe("LMS external resource links", () => {
  it("requires HTTPS", () => {
    expect(isAllowedLmsExternalUrl("http://example.com/video", "video", "external")).toBe(false);
    expect(isAllowedLmsExternalUrl("https://example.com/lesson", "link", "external")).toBe(true);
  });
  it("requires YouTube hosts for resources labelled as YouTube videos", () => {
    expect(isAllowedLmsExternalUrl("https://youtu.be/abc123", "video", "youtube")).toBe(true);
    expect(isAllowedLmsExternalUrl("https://www.youtube.com/watch?v=abc123", "video", "youtube")).toBe(true);
    expect(isAllowedLmsExternalUrl("https://example.com/fake-youtube", "video", "youtube")).toBe(false);
  });
  it("rejects malformed URLs", () => {
    expect(isAllowedLmsExternalUrl("not a URL", "link", "external")).toBe(false);
  });
});
