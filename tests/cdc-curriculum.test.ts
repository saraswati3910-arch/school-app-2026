import { describe, expect, it } from "vitest";
import { CDC_CURRICULUM, getCdcLessons, getCdcOutcomes } from "../lib/cdc-curriculum";

describe("CDC curriculum catalog", () => {
  it("provides the Grade 1–3 CDC subject selectors", () => {
    expect(CDC_CURRICULUM["grades-1-3"].map((item) => item.subject)).toEqual([
      "English", "नेपाली भाषा", "गणित", "हाम्रो सेरोफेरो",
    ]);
    expect(getCdcLessons("grades-1-3", "English").length).toBeGreaterThan(0);
    expect(getCdcOutcomes("grades-1-3", "English", "Alphabet")).toContain("Identify and discriminate sounds");
  });

  it("provides the Grade 4–5 CDC subject selectors", () => {
    expect(CDC_CURRICULUM["grades-4-5"].map((item) => item.subject)).toEqual([
      "नेपाली", "English", "गणित", "विज्ञान तथा प्रविधि", "सामाजिक अध्ययन", "स्वास्थ्य/शारीरिक/सिर्जनात्मक",
    ]);
    expect(getCdcLessons("grades-4-5", "विज्ञान तथा प्रविधि").length).toBeGreaterThan(0);
    expect(getCdcOutcomes("grades-4-5", "गणित", "ज्यामिति र मापन")).toContain("परिमाप र क्षेत्रफल निकाल्न");
  });
});
