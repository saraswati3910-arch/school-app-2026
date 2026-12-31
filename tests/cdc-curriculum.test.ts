import { describe, expect, it } from "vitest";
import { CDC_CURRICULUM, getCdcLessons, getCdcOutcomes } from "../lib/cdc-curriculum";
import { ASSESSMENT_AREAS_4_5 } from "../lib/school-data";

describe("CDC curriculum catalog", () => {
  it("provides the Grade 1–3 CDC subject selectors", () => {
    expect(CDC_CURRICULUM["grades-1-3"].map((item) => item.subject)).toEqual([
      "English", "नेपाली भाषा", "गणित", "हाम्रो सेरोफेरो",
    ]);
    expect(getCdcLessons("grades-1-3", "English").length).toBeGreaterThan(0);
    expect(getCdcOutcomes("grades-1-3", "English", "Alphabet")).toContain("Identify and discriminate sounds");
  });

  it("provides the Grade 4–5 CDC subject selectors", () => {
    expect(ASSESSMENT_AREAS_4_5).toEqual([
      "नेपाली", "English", "गणित", "विज्ञान तथा प्रविधि", "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा", "स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला", "मातृभाषा/स्थानीय विषय",
    ]);
    expect(getCdcLessons("grades-4-5", "विज्ञान तथा प्रविधि").length).toBeGreaterThan(0);
    expect(getCdcLessons("grades-4-5", "सामाजिक अध्ययन तथा मानवमूल्य शिक्षा").length).toBeGreaterThan(0);
    expect(getCdcLessons("grades-4-5", "स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला").length).toBeGreaterThan(0);
    expect(getCdcLessons("grades-4-5", "मातृभाषा/स्थानीय विषय")).toEqual([]);
    expect(getCdcOutcomes("grades-4-5", "गणित", "ज्यामिति र मापन")).toContain("परिमाप र क्षेत्रफल निकाल्न");
  });
});
