import { CLASS_NUMBERS, type ExamSubject, type SchoolClass } from "./school-data";

export const EXAM_SUBJECT_IMPORT_VERSION = "exam-subjects-nepal-cdc-2083-v2";
export const EXAM_SUBJECT_SEED_TIMESTAMP = "2026-01-01T00:00:00.000Z";

const SUBJECTS_BY_BAND: Record<"1-3" | "4-5" | "6-8" | "9-10", string[]> = {
  "1-3": [
    "Nepali (नेपाली)",
    "English (अंग्रेजी)",
    "Mathematics (गणित)",
    "Our Surroundings (हाम्रो सेरोफेरो)",
    "Creative Arts (सिर्जनात्मक कला)",
    "Health and Physical Education (स्वास्थ्य तथा शारीरिक शिक्षा)",
    "Mother Tongue / Local Subject (मातृभाषा/स्थानीय विषय)",
    "Practical Activities (व्यावहारिक क्रियाकलाप)",
  ],
  "4-5": [
    "Nepali (नेपाली)",
    "English (अंग्रेजी)",
    "Mathematics (गणित)",
    "Science and Technology (विज्ञान तथा प्रविधि)",
    "Social Studies and Human Value Education (सामाजिक तथा मानव मूल्य शिक्षा)",
    "Health, Physical and Creative Arts (स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला)",
    "Mother Tongue / Local Subject (मातृभाषा/स्थानीय विषय)",
    "Local Curriculum (स्थानीय पाठ्यक्रम)",
  ],
  "6-8": [
    "Nepali (नेपाली)",
    "English (अंग्रेजी)",
    "Mathematics (गणित)",
    "Science and Technology (विज्ञान तथा प्रविधि)",
    "Social Studies and Human Values (सामाजिक तथा मानव मूल्य)",
    "Health, Physical and Creative Arts (स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला)",
    "Computer / Local Curriculum (कम्प्युटर/स्थानीय पाठ्यक्रम)",
    "Optional Subject (ऐच्छिक विषय)",
  ],
  "9-10": [
    "Compulsory Nepali (अनिवार्य नेपाली)",
    "Compulsory English (अनिवार्य अंग्रेजी)",
    "Compulsory Mathematics (अनिवार्य गणित)",
    "Science and Technology (विज्ञान तथा प्रविधि)",
    "Social Studies (सामाजिक अध्ययन)",
    "Health, Physical and Creative Arts (स्वास्थ्य, शारीरिक तथा सिर्जनात्मक कला)",
    "Optional Mathematics / Computer Science (ऐच्छिक गणित/कम्प्युटर विज्ञान)",
    "Local / Optional Subject (स्थानीय/ऐच्छिक विषय)",
  ],
};

function bandForClass(classNumber: SchoolClass) {
  if (classNumber <= 3) return "1-3";
  if (classNumber <= 5) return "4-5";
  if (classNumber <= 8) return "6-8";
  return "9-10";
}

export const INITIAL_EXAM_SUBJECTS: ExamSubject[] = CLASS_NUMBERS.flatMap((classNumber) =>
  SUBJECTS_BY_BAND[bandForClass(classNumber)].map((name, index) => ({
    id: `exam-subject-${classNumber}-${index + 1}`,
    classNumber,
    name,
    fullMarks: 100,
    passMarks: 35,
    createdAt: EXAM_SUBJECT_SEED_TIMESTAMP,
    updatedAt: EXAM_SUBJECT_SEED_TIMESTAMP,
  })),
);

/** Updates only untouched defaults; teacher-edited subjects and their marks are retained. */
export function mergeCurriculumSubjects(existing: ExamSubject[]) {
  const defaults = new Map(INITIAL_EXAM_SUBJECTS.map((subject) => [subject.id, subject]));
  const merged = existing.map((subject) => {
    const replacement = defaults.get(subject.id);
    return replacement && subject.updatedAt === EXAM_SUBJECT_SEED_TIMESTAMP
      ? { ...replacement, createdAt: subject.createdAt }
      : subject;
  });
  const existingIds = new Set(merged.map((subject) => subject.id));
  return [...merged, ...INITIAL_EXAM_SUBJECTS.filter((subject) => !existingIds.has(subject.id))];
}
