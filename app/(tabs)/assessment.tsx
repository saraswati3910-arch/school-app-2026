import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { useMemo, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenContainer } from "@/components/screen-container";
import { AppButton, AppModal, EmptyState, Field, PillSelector, SectionTitle, schoolStyles } from "@/components/school-ui";
import { assessmentAverageGrade, exportClassAssessmentAverageExcel, getFinalAssessedOutcomes, printAssessmentReport, printBulkAssessmentReports, printBulkStudentSubjectGradeSheets, printClassAssessmentAverageSummary, printClassAssessmentArchive, printMonthlyAssessmentSummary, printStudentSubjectGradeSheet } from "@/lib/assessment-export";
import { CDC_CUSTOM_LESSON, CDC_CUSTOM_OUTCOME, CDC_FRAMEWORK_DESCRIPTIONS, CDC_FRAMEWORK_LABELS, getCdcLessons, getCdcOutcomes } from "@/lib/cdc-curriculum";
import { ASSESSMENT_AREAS_1_3, ASSESSMENT_AREAS_4_5, ASSESSMENT_INDICATORS_1_3, ASSESSMENT_INDICATORS_4_5, getAssessmentRatingLabel, CLASS_NUMBERS, EXAM_TERMS, getClassLabel, getTodayKey, type AssessmentFramework, type AssessmentPhase, type AssessmentRating, type ExamTerm, type SchoolClass, type Student } from "@/lib/school-data";
import { useSchoolData } from "@/lib/school-store";

const classOptions = () => CLASS_NUMBERS.filter((n) => n >= 1 && n <= 5).map((value) => ({ label: getClassLabel(value), value }));
const ratingOptions = ([1, 2, 3, 4] as AssessmentRating[]).map((value) => ({ label: String(value), value }));
const gridRatingOptions = [{ label: "—", value: 0 }, { label: "१", value: 1 }, { label: "२", value: 2 }, { label: "३", value: 3 }, { label: "४", value: 4 }];
const assessmentMethodOptions = ["कक्षा कार्य", "मौखिक प्रश्नोत्तर", "लिखित कार्य / उपलब्धि परीक्षण", "परियोजना कार्य", "प्रयोगात्मक कार्य", "कार्यसम्पादन / प्रस्तुति", "व्यवहार तथा सहभागिता अवलोकन", "कार्यसञ्चयिका / पोर्टफोलियो", "स्व / सहपाठी मूल्याङ्कन", "अन्य"].map((value) => ({ label: value, value }));
const termOptions = EXAM_TERMS.map((value) => ({ label: value === "First Term" ? "पहिलो त्रैमासिक" : value === "Second Term" ? "दोस्रो त्रैमासिक" : "वार्षिक", value }));

export default function ContinuousAssessmentScreen() {
  const { state, schoolIdentity, access, saveContinuousAssessment, saveContinuousAssessmentsBulk } = useSchoolData();
  const [framework, setFramework] = useState<AssessmentFramework>("grades-1-3");
  const [classNumber, setClassNumber] = useState<SchoolClass>(1);
  const [selected, setSelected] = useState<Student | null>(null);
  const [hasUnsavedEntry, setHasUnsavedEntry] = useState(false);
  const [savingEntry, setSavingEntry] = useState(false);
  const [savingGrid, setSavingGrid] = useState(false);
  const [area, setArea] = useState<string>("");
  const [indicator, setIndicator] = useState<string>("");
  const [lesson, setLesson] = useState("");
  const [customLesson, setCustomLesson] = useState("");
  const [customOutcome, setCustomOutcome] = useState("");
  const [assessmentMethod, setAssessmentMethod] = useState("कक्षा कार्य");
  const [rating, setRating] = useState<AssessmentRating>(3);
  const [term, setTerm] = useState<ExamTerm>("First Term");
  const [phase, setPhase] = useState<AssessmentPhase>("regular");
  const [date, setDate] = useState(getTodayKey());
  const [evidence, setEvidence] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [month, setMonth] = useState(getTodayKey().slice(0, 7));
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [assessmentStudentIds, setAssessmentStudentIds] = useState<string[]>([]);
  const entryMode = "grid" as const;
  const [gridRatings, setGridRatings] = useState<Record<string, AssessmentRating>>({});
  const [quickFillRating, setQuickFillRating] = useState<AssessmentRating>(3);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showReports, setShowReports] = useState(false);

  const areas = framework === "grades-1-3" ? ASSESSMENT_AREAS_1_3 : ASSESSMENT_AREAS_4_5;
  const indicators = framework === "grades-1-3" ? ASSESSMENT_INDICATORS_1_3 : ASSESSMENT_INDICATORS_4_5;
  const cdcLessons = getCdcLessons(framework, area);
  const cdcOutcomes = getCdcOutcomes(framework, area, lesson);
  const lessonItems = cdcLessons.length ? cdcLessons.map((item) => ({ label: item.lesson, value: item.lesson })) : [{ label: CDC_CUSTOM_LESSON, value: CDC_CUSTOM_LESSON }];
  const outcomeItems = cdcOutcomes.length ? cdcOutcomes.map((value) => ({ label: value, value })) : [{ label: CDC_CUSTOM_OUTCOME, value: CDC_CUSTOM_OUTCOME }];
  const hasSubject = Boolean(area);
  const students = useMemo(() => hasSubject ? state.students.filter((s) => s.classNumber === classNumber && s.isActive !== false).sort((a, b) => a.fullName.localeCompare(b.fullName)) : [], [classNumber, hasSubject, state.students]);
  const classStudents = useMemo(() => state.students.filter((student) => student.classNumber === classNumber && student.isActive !== false), [classNumber, state.students]);
  const subjectAreas = framework === "grades-1-3" ? ASSESSMENT_AREAS_1_3 : ASSESSMENT_AREAS_4_5;
  const recordsFor = (studentId: string) => (state.continuousAssessments ?? []).filter((r) => r.studentId === studentId && r.classNumber === classNumber);
  const currentLesson = lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim();
  const currentOutcome = indicator === CDC_CUSTOM_OUTCOME ? customOutcome.trim() : indicator.trim();
  const monthlySummary = useMemo(() => students.map((student) => { const monthRecords = (state.continuousAssessments ?? []).filter((record) => record.studentId === student.id && record.assessedDate.startsWith(month)); const records = getFinalAssessedOutcomes(monthRecords); const low = records.filter((record) => record.rating <= 2); return { student, records, average: records.length ? records.reduce((sum, record) => sum + record.rating, 0) / records.length : null, lowCount: low.length, nextSteps: low.map((record) => record.nextStep).filter((value): value is string => Boolean(value)) }; }), [month, state.continuousAssessments, students]);
  const classAverageSummary = useMemo(() => students.map((student) => { const records = getFinalAssessedOutcomes((state.continuousAssessments ?? []).filter((record) => record.studentId === student.id && record.classNumber === classNumber)); const average = records.length ? records.reduce((sum, record) => sum + record.rating, 0) / records.length : null; return { student, average, records: records.length, lowCount: records.filter((record) => record.rating <= 2).length, grade: assessmentAverageGrade(average) }; }), [classNumber, state.continuousAssessments, students]);
  const selectedStudentDashboard = useMemo(() => selected ? subjectAreas.map((subject) => { const outcomes = getFinalAssessedOutcomes(recordsFor(selected.id).filter((record) => record.area === subject)); const achieved = outcomes.filter((record) => record.rating >= 3).length; const support = outcomes.filter((record) => record.rating <= 2).length; return { subject, assessed: outcomes.length, achieved, support, percent: outcomes.length ? Math.round(achieved / outcomes.length * 100) : null }; }) : [], [selected, state.continuousAssessments, classNumber, framework]);
  const classProgressDashboard = useMemo(() => { const rows = students.map((student) => getFinalAssessedOutcomes(recordsFor(student.id).filter((record) => record.area === area))); const assessed = rows.reduce((sum, records) => sum + records.length, 0); const achieved = rows.reduce((sum, records) => sum + records.filter((record) => record.rating >= 3).length, 0); const support = rows.reduce((sum, records) => sum + records.filter((record) => record.rating <= 2).length, 0); return { students: students.length, assessedStudents: rows.filter((records) => records.length > 0).length, assessed, achieved, support, percent: assessed ? Math.round(achieved / assessed * 100) : null }; }, [students, area, state.continuousAssessments, classNumber]);
  const termComparison = useMemo(() => EXAM_TERMS.map((comparisonTerm) => { const records = getFinalAssessedOutcomes((state.continuousAssessments ?? []).filter((record) => record.classNumber === classNumber), comparisonTerm); const average = records.length ? records.reduce((sum, record) => sum + record.rating, 0) / records.length : null; return { term: comparisonTerm, average, records: records.length, students: new Set(records.map((record) => record.studentId)).size }; }), [classNumber, state.continuousAssessments]);
  const remedialStudents = monthlySummary.filter((item) => item.lowCount > 0 || item.average !== null && item.average < 3);
  const loadDraftFor = (studentId: string, target: { area: string; lesson: string; indicator: string; term: ExamTerm; phase: AssessmentPhase; date: string }) => {
    const existing = recordsFor(studentId).find((record) =>
      record.framework === framework &&
      record.area === target.area &&
      (record.lesson ?? "") === target.lesson &&
      record.indicator === target.indicator &&
      record.phase === target.phase &&
      record.assessedDate === target.date &&
      (record.term ?? "Yearly") === target.term
    );
    setRating(existing?.rating ?? 3);
    setAssessmentMethod(existing?.assessmentMethod ?? "कक्षा कार्य");
    setEvidence(existing?.evidence ?? "");
    setNextStep(existing?.nextStep ?? "");
    setHasUnsavedEntry(false);
  };
  const canChangeAssessmentTarget = () => {
    if (!selected || !hasUnsavedEntry) return true;
    Alert.alert("पहिले सुरक्षित गर्नुहोस्", "अहिले भर्नुभएको मूल्याङ्कन सुरक्षित गरेपछि मात्र अर्को सिकाइ उपलब्धि वा Term छान्नुहोस्।");
    return false;
  };
  const openStudent = (student: Student) => {
    setSelected(student);
    loadDraftFor(student.id, {
      area,
      lesson: lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim(),
      indicator: indicator === CDC_CUSTOM_OUTCOME ? customOutcome.trim() : indicator.trim(),
      term,
      phase,
      date,
    });
  };
  const onFramework = (value: AssessmentFramework) => { setFramework(value); setClassNumber(value === "grades-1-3" ? 1 : 4); setArea(""); setLesson(""); setIndicator(""); setCustomLesson(""); setCustomOutcome(""); setGridRatings({}); setSelectedStudentIds([]); setAssessmentStudentIds([]); setHasUnsavedEntry(false); };
  const onClassNumber = (value: SchoolClass) => { const nextFramework: AssessmentFramework = value <= 3 ? "grades-1-3" : "grades-4-5"; setClassNumber(value); setFramework(nextFramework); setArea(""); setLesson(""); setIndicator(""); setCustomLesson(""); setCustomOutcome(""); setGridRatings({}); setSelectedStudentIds([]); setAssessmentStudentIds([]); setSelected(null); setHasUnsavedEntry(false); setShowMoreOptions(false); };
  const onArea = (value: string) => {
    if (!canChangeAssessmentTarget()) return;
    const firstLesson = getCdcLessons(framework, value)[0]?.lesson ?? "";
    const nextLesson = firstLesson || CDC_CUSTOM_LESSON;
    const firstOutcome = getCdcOutcomes(framework, value, firstLesson)[0] ?? indicators[0];
    const nextIndicator = firstOutcome || CDC_CUSTOM_OUTCOME;
    setArea(value); setLesson(nextLesson); setCustomLesson(""); setIndicator(nextIndicator); setCustomOutcome(""); setGridRatings({}); setAssessmentStudentIds([]);
    if (selected) loadDraftFor(selected.id, { area: value, lesson: nextLesson, indicator: nextIndicator, term, phase, date });
  };
  const onLesson = (value: string) => {
    if (!canChangeAssessmentTarget()) return;
    const firstOutcome = value === CDC_CUSTOM_LESSON ? "" : getCdcOutcomes(framework, area, value)[0] ?? indicators[0];
    const nextIndicator = firstOutcome || CDC_CUSTOM_OUTCOME;
    setLesson(value); setCustomLesson(""); setIndicator(nextIndicator); setCustomOutcome(""); setGridRatings({});
    if (selected) loadDraftFor(selected.id, { area, lesson: value, indicator: nextIndicator, term, phase, date });
  };
  const onIndicator = (value: string) => {
    if (!canChangeAssessmentTarget()) return;
    setIndicator(value); setCustomOutcome("");
    if (selected) loadDraftFor(selected.id, { area, lesson: lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim(), indicator: value, term, phase, date });
  };
  const onTerm = (value: ExamTerm) => {
    if (!canChangeAssessmentTarget()) return;
    setTerm(value);
    if (selected) loadDraftFor(selected.id, { area, lesson: lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim(), indicator: indicator === CDC_CUSTOM_OUTCOME ? customOutcome.trim() : indicator.trim(), term: value, phase, date });
  };
  const onPhase = (value: AssessmentPhase) => {
    if (!canChangeAssessmentTarget()) return;
    setPhase(value);
    if (selected) loadDraftFor(selected.id, { area, lesson: lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim(), indicator: indicator === CDC_CUSTOM_OUTCOME ? customOutcome.trim() : indicator.trim(), term, phase: value, date });
  };
  const onDate = (value: string) => {
    if (!canChangeAssessmentTarget()) return;
    setDate(value);
    if (selected) loadDraftFor(selected.id, { area, lesson: lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim(), indicator: indicator === CDC_CUSTOM_OUTCOME ? customOutcome.trim() : indicator.trim(), term, phase, date: value });
  };
  const persistSelectedAssessment = async (): Promise<boolean> => {
    if (!selected) return false;
    if (!access.canEditAssessment(classNumber, term, area)) {
      Alert.alert("Permission required", "Admin ले Staff Management बाट यो class, subject र term को assessment access दिनुपर्छ।");
      return false;
    }
    const savedLesson = lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim();
    const savedOutcome = indicator === CDC_CUSTOM_OUTCOME ? customOutcome.trim() : indicator.trim();
    if (!savedLesson || !savedOutcome) {
      Alert.alert("मूल्याङ्कन अपूरो", "Lesson र सिकाइ उपलब्धि लेख्नुहोस्।");
      return false;
    }
    setSavingEntry(true);
    try {
      await saveContinuousAssessment({ studentId: selected.id, classNumber, framework, term, lesson: savedLesson, area, indicator: savedOutcome, assessmentMethod, rating, phase, assessedDate: date, evidence: evidence.trim() || undefined, nextStep: nextStep.trim() || undefined });
      setHasUnsavedEntry(false);
      return true;
    } catch (error) {
      Alert.alert("Save unavailable", error instanceof Error ? error.message : "Only school staff can save assessment.");
      return false;
    } finally {
      setSavingEntry(false);
    }
  };
  const save = async () => {
    const saved = await persistSelectedAssessment();
    if (saved) Alert.alert("सुरक्षित भयो", "यो विद्यार्थीको मूल्याङ्कन स्क्रिन खुलै छ। अर्को सिकाइ उपलब्धि छानेर थप मूल्याङ्कन भर्नुहोस्।");
  };
  const saveAndClose = async () => {
    if (await persistSelectedAssessment()) {
      setSelected(null);
      setHasUnsavedEntry(false);
    }
  };
  const closeStudent = async () => {
    if (hasUnsavedEntry && !(await persistSelectedAssessment())) return;
    setSelected(null);
    setHasUnsavedEntry(false);
  };
  const printStudent = async (student: Student) => { try { await printAssessmentReport(schoolIdentity.name, schoolIdentity.address, student, recordsFor(student.id)); } catch (error) { Alert.alert("Print unavailable", error instanceof Error ? error.message : "The report could not be printed."); } };
  const printSubjectGrades = async (student: Student) => { try { await printStudentSubjectGradeSheet({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, student, framework: student.classNumber <= 3 ? "grades-1-3" : "grades-4-5", records: recordsFor(student.id), subjectAreas: student.classNumber <= 3 ? [...ASSESSMENT_AREAS_1_3] : [...ASSESSMENT_AREAS_4_5], academicYear: schoolIdentity.academicYear, classTeacherName: schoolIdentity.classTeacherName, principalName: schoolIdentity.principalName }); } catch (error) { Alert.alert("Grade sheet unavailable", error instanceof Error ? error.message : "विषयगत ग्रेडसिट print हुन सकेन।"); } };
  const toggleStudent = (studentId: string) => setSelectedStudentIds((current) => current.includes(studentId) ? current.filter((id) => id !== studentId) : [...current, studentId]);
  const printSelected = async () => { const selectedStudents = students.filter((student) => selectedStudentIds.includes(student.id)).map((student) => ({ student, records: recordsFor(student.id) })); if (!selectedStudents.length) return Alert.alert("Select students", "पहिले print गर्नुपर्ने विद्यार्थी छान्नुहोस्।"); try { await printBulkAssessmentReports(schoolIdentity.name, schoolIdentity.address, selectedStudents); } catch (error) { Alert.alert("Print unavailable", error instanceof Error ? error.message : "The selected reports could not be printed."); } };
  const printSelectedGradeSheets = async () => { const reports = classStudents.filter((student) => selectedStudentIds.includes(student.id)).map((student) => ({ student, framework, records: recordsFor(student.id), subjectAreas: [...subjectAreas], academicYear: schoolIdentity.academicYear, classTeacherName: schoolIdentity.classTeacherName, principalName: schoolIdentity.principalName })); if (!reports.length) return Alert.alert("विद्यार्थी छान्नुहोस्", "पहिले grade sheet print गर्न विद्यार्थी चयन गर्नुहोस्।"); try { await printBulkStudentSubjectGradeSheets(schoolIdentity.name, schoolIdentity.address, reports); } catch (error) { Alert.alert("Grade sheets unavailable", error instanceof Error ? error.message : "चयन गरिएका विद्यार्थीको grade sheet print हुन सकेन।"); } };
  const printMonthly = async () => { try { await printMonthlyAssessmentSummary(schoolIdentity.name, schoolIdentity.address, getClassLabel(classNumber), month, monthlySummary.map((item) => ({ ...item, records: item.records.length }))); } catch (error) { Alert.alert("Print unavailable", error instanceof Error ? error.message : "The monthly summary could not be printed."); } };
  const printClassArchive = async () => { try { const records = (state.continuousAssessments ?? []).filter((record) => record.classNumber === classNumber && record.framework === framework); await printClassAssessmentArchive({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, classLabel: getClassLabel(classNumber), academicYear: schoolIdentity.academicYear, students: state.students.filter((student) => student.classNumber === classNumber), records }); } catch (error) { Alert.alert("अभिलेख प्रिन्ट हुन सकेन", error instanceof Error ? error.message : "कक्षाको विषयगत तथा पाठगत अभिलेख प्रिन्ट हुन सकेन।"); } };
  const exportAveragePdf = async () => { try { await printClassAssessmentAverageSummary({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, classLabel: getClassLabel(classNumber), frameworkLabel: CDC_FRAMEWORK_LABELS[framework], rows: classAverageSummary }); } catch (error) { Alert.alert("PDF export unavailable", error instanceof Error ? error.message : "The average achievement summary could not be printed."); } };
  const exportAverageExcel = async () => { try { await exportClassAssessmentAverageExcel({ schoolName: schoolIdentity.name, schoolAddress: schoolIdentity.address, classLabel: getClassLabel(classNumber), frameworkLabel: CDC_FRAMEWORK_LABELS[framework], rows: classAverageSummary }); } catch (error) { Alert.alert("Excel export unavailable", error instanceof Error ? error.message : "The average achievement summary could not be exported."); } };
  const outcomeRecordsFor = (studentId: string) => (state.continuousAssessments ?? []).filter((record) => record.studentId === studentId && record.classNumber === classNumber && record.framework === framework && record.area === area && (record.lesson ?? "") === currentLesson && record.indicator === currentOutcome && (record.term ?? "Yearly") === term);
  const latestRatingFor = (studentId: string, targetPhase: AssessmentPhase): AssessmentRating | 0 => {
    const records = outcomeRecordsFor(studentId).filter((record) => record.phase === targetPhase);
    const latest = [...records].sort((a, b) => b.assessedDate.localeCompare(a.assessedDate) || b.updatedAt.localeCompare(a.updatedAt))[0];
    return latest?.rating ?? 0;
  };
  const regularRatingFor = (studentId: string): AssessmentRating | 0 => latestRatingFor(studentId, "regular");
  const savedRatingFor = (studentId: string): AssessmentRating | 0 => latestRatingFor(studentId, phase);
  const alreadyAssessed = (studentId: string) => phase === "regular"
    ? regularRatingFor(studentId) !== 0
    : outcomeRecordsFor(studentId).some((record) => record.phase === "after_support" && record.assessedDate === date);
  const gridRatingFor = (studentId: string): AssessmentRating | 0 => alreadyAssessed(studentId) ? savedRatingFor(studentId) : gridRatings[studentId] ?? 0;
  const selectedAssessmentStudents = students.filter((student) => assessmentStudentIds.includes(student.id));
  const eligibleStudents = selectedAssessmentStudents.filter((student) => phase === "regular" || regularRatingFor(student.id) !== 0);
  const ratedCount = eligibleStudents.filter((student) => alreadyAssessed(student.id) || gridRatingFor(student.id) !== 0).length;
  const pendingCount = eligibleStudents.filter((student) => !alreadyAssessed(student.id) && gridRatingFor(student.id) === 0).length;
  const newEntryCount = eligibleStudents.filter((student) => !alreadyAssessed(student.id) && gridRatingFor(student.id) !== 0).length;
  const applyQuickFill = () => setGridRatings((current) => ({ ...current, ...Object.fromEntries(eligibleStudents.filter((student) => !alreadyAssessed(student.id)).map((student) => [student.id, quickFillRating])) }));
  const saveGrid = async () => {
    const savedLesson = lesson === CDC_CUSTOM_LESSON ? customLesson.trim() : lesson.trim();
    const savedOutcome = indicator === CDC_CUSTOM_OUTCOME ? customOutcome.trim() : indicator.trim();
    if (!area || !savedLesson || !savedOutcome) return Alert.alert("मूल्याङ्कन अपूरो", "विषय, पाठ र सिकाइ उपलब्धि छान्नुहोस्।");
    if (!eligibleStudents.length) return Alert.alert("विद्यार्थी छान्नुहोस्", "मूल्याङ्कन गर्न कम्तीमा एक विद्यार्थी छान्नुहोस्।");
    if (pendingCount) return Alert.alert("केही विद्यार्थी बाँकी छन्", `${pendingCount} जना विद्यार्थीको स्तर छान्न बाँकी छ।`);
    if (!newEntryCount) return Alert.alert("नयाँ मूल्याङ्कन छैन", "यो उपलब्धिमा सबै विद्यार्थीको मूल्याङ्कन पहिले नै सुरक्षित छ।");
    if (!access.canEditAssessment(classNumber, term, area)) return Alert.alert("अनुमति छैन", "Admin ले यो कक्षा, विषय र अवधिको मूल्याङ्कन अनुमति दिनुपर्छ।");
    const batch = eligibleStudents
      .filter((student) => !alreadyAssessed(student.id))
      .map((student) => ({
        studentId: student.id,
        classNumber,
        framework,
        term,
        lesson: savedLesson,
        area,
        indicator: savedOutcome,
        assessmentMethod,
        rating: gridRatingFor(student.id) as AssessmentRating,
        phase,
        assessedDate: date,
      }));
    setSavingGrid(true);
    try {
      const saved = await saveContinuousAssessmentsBulk(batch);
      Alert.alert("सुरक्षित भयो", `${saved.length} जना विद्यार्थीको मूल्याङ्कन एउटै अनुरोधबाट सुरक्षित भयो।`);
      setGridRatings({});
    } catch (error) {
      Alert.alert("सुरक्षित हुन सकेन", `कुनै पनि नयाँ अभिलेख सुरक्षित भएको पुष्टि भएन। पुनः प्रयास गर्नुअघि सूची जाँच्नुहोस्। ${error instanceof Error ? error.message : ""}`);
    } finally {
      setSavingGrid(false);
    }
  };

  if (access.role === "guardian") {
    const child = state.students[0];
    const guardianRecords = [...(state.continuousAssessments ?? [])]
      .filter((record) => child && record.studentId === child.id)
      .sort((left, right) => right.assessedDate.localeCompare(left.assessedDate) || right.updatedAt.localeCompare(left.updatedAt));
    return (
      <ScreenContainer>
        <View style={schoolStyles.page}>
          <FlatList
            contentContainerStyle={schoolStyles.listContent}
            data={guardianRecords}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={
              <View style={styles.header}>
                <SectionTitle title="बच्चाको निरन्तर मूल्याङ्कन" subtitle="तपाईंको विद्यार्थीका लागि शिक्षकले सुरक्षित गरेका CDC मूल्याङ्कन अभिलेख मात्र देखिन्छन्।" />
                {child ? <View style={schoolStyles.card}>
                  <Text style={schoolStyles.itemTitle}>{child.fullName}</Text>
                  <Text style={schoolStyles.itemSubtitle}>{getClassLabel(child.classNumber)} · Read-only progress report</Text>
                </View> : null}
              </View>
            }
            ListEmptyComponent={<EmptyState icon="assessment" title="अहिलेसम्म मूल्याङ्कन अभिलेख छैन" message="शिक्षकले तपाईंको बच्चाको निरन्तर मूल्याङ्कन सुरक्षित गरेपछि यहाँ देखिनेछ। परीक्षा तथा आन्तरिक नतिजा Exams मा हेर्न सकिन्छ।" />}
            renderItem={({ item }) => <View style={[schoolStyles.card, { gap: 8 }]}>
              <View style={schoolStyles.rowBetween}>
                <Text style={schoolStyles.itemTitle}>{item.area}</Text>
                <Text style={{ color: "#1D4ED8", fontSize: 12, fontWeight: "800" }}>{item.term ?? "Yearly"}</Text>
              </View>
              <Text style={schoolStyles.itemSubtitle}>{item.assessedDate} · {item.phase === "after_support" ? "सहयोगपछि पुनर्मूल्याङ्कन" : "नियमित मूल्याङ्कन"}</Text>
              <Text style={{ color: "#102A43", fontSize: 14, fontWeight: "700" }}>{item.lesson || "Lesson उल्लेख छैन"}</Text>
              <Text style={{ color: "#334E68", fontSize: 13, lineHeight: 19 }}>सिकाइ उपलब्धि: {item.indicator}</Text>
              <Text style={{ color: "#1D4ED8", fontSize: 13, fontWeight: "800" }}>स्तर {item.rating} · {getAssessmentRatingLabel(framework, item.rating)}</Text>
              {item.assessmentMethod ? <Text style={schoolStyles.itemSubtitle}>विधि: {item.assessmentMethod}</Text> : null}
              {item.evidence ? <Text style={{ color: "#334E68", fontSize: 13, lineHeight: 18 }}>प्रमाण / अवलोकन: {item.evidence}</Text> : null}
              {item.nextStep ? <Text style={{ color: "#334E68", fontSize: 13, lineHeight: 18 }}>अर्को सुधारात्मक कदम: {item.nextStep}</Text> : null}
            </View>}
            showsVerticalScrollIndicator={false}
          />
        </View>
      </ScreenContainer>
    );
  }

  return <ScreenContainer><FlatList
    contentContainerStyle={schoolStyles.listContent}
    data={entryMode === "grid" ? [] : students}
    keyExtractor={(item) => item.id}
    ListEmptyComponent={entryMode === "grid" ? null : <EmptyState icon={hasSubject ? "groups" : "menu-book"} title={hasSubject ? "यस कक्षामा विद्यार्थी छैनन्" : "पहिले विषय छान्नुहोस्"} message={hasSubject ? "पहिले विद्यार्थी register मा थप्नुहोस्।" : "विषय छानेपछि सो कक्षाका विद्यार्थीहरू यहाँ देखिन्छन्।"} />}
    ListHeaderComponent={<View style={styles.header}>
      <SectionTitle title="निरन्तर मूल्याङ्कन" subtitle="CDC अनुसार कक्षा १–३ र ४–५ का विद्यार्थीको प्रगति, सुधारात्मक सहयोग र portfolio अभिलेख राख्नुहोस्।" />
      <View style={styles.curriculumCard}><Text style={styles.curriculumTitle}>{getClassLabel(classNumber)} · {CDC_FRAMEWORK_LABELS[framework]}</Text><Text style={styles.curriculumDescription}>{framework === "grades-1-3" ? "पाठ/थिम र सिकाइ उपलब्धिअनुसार स्तर १–४ भर्नुहोस्।" : "कक्षा कार्य, परियोजना, प्रस्तुति र अन्य सिकाइ उपलब्धिअनुसार स्तर १–४ भर्नुहोस्।"}</Text></View>
      <PillSelector label="कक्षा छान्नुहोस्" items={classOptions()} value={classNumber} onChange={onClassNumber} />
      <PillSelector label="विषय छान्नुहोस् (त्यसपछि विद्यार्थी सूची देखिन्छ)" items={areas.map((value) => ({ label: value, value }))} value={area} onChange={onArea} />
      {!hasSubject ? <Text style={styles.subjectPrompt}>विषय छानेपछि मात्र सो कक्षाका विद्यार्थीको assessment entry सुरु हुन्छ।</Text> : null}
      <Text style={styles.subjectPrompt}>तलका चरण क्रमसँग पूरा गर्नुहोस्। विद्यार्थीको स्तर आफैँ ३ नमानिने भएकाले प्रत्येकको स्तर छान्नुपर्छ।</Text>
      <View style={styles.info}><MaterialIcons name="auto-graph" color="#1D4ED8" size={22} /><Text style={styles.infoText}>१ = अझै सहयोग चाहिन्छ · २ = केही गर्न सक्छ · ३ = अपेक्षित रूपमा गर्न सक्छ · ४ = राम्रोसँग गर्न सक्छ।</Text></View>
      {!access.canManageSchool && !access.canEditAssessment(classNumber, term, area) ? <Text style={styles.readOnly}>यो class/subject/term मा assessment entry permission छैन। Admin ले Staff Management → Assessment access बाट अनुमति दिनुपर्छ।</Text> : null}
      <Pressable onPress={() => setShowReports((value) => !value)} style={styles.moreOptionsToggle}><Text style={styles.moreOptionsText}>{showReports ? "रिपोर्ट तथा प्रिन्ट लुकाउनुहोस् ▲" : "रिपोर्ट तथा प्रिन्ट विकल्प हेर्नुहोस् ▼"}</Text></Pressable>{showReports ? <><View style={styles.termChartCard}><Text style={styles.monthTitle}>Term-wise average achievement trend</Text><Text style={styles.listHint}>हाल छानिएको {getClassLabel(classNumber)} का saved records बाट औसत स्तर (१–४) तुलना गरिएको छ। पुराना term नभएका records Yearly मा राखिन्छन्।</Text><View style={styles.chartRows}>{termComparison.map((item) => <View key={item.term} style={styles.chartRow}><View style={styles.chartLabel}><Text style={styles.chartTerm}>{item.term}</Text><Text style={styles.chartMeta}>{item.average === null ? "No records" : `${item.average.toFixed(2)} / 4 · ${item.students} students`}</Text></View><View style={styles.chartTrack}><View style={[styles.chartFill, { width: `${item.average === null ? 0 : item.average / 4 * 100}%` }]} /></View><Text style={styles.chartValue}>{item.average === null ? "—" : item.average.toFixed(2)}</Text></View>)}</View></View></> : null}
      {hasSubject && entryMode === "grid" ? <View style={styles.gridCard}><Text style={styles.monthTitle}>कक्षाका सबै विद्यार्थी · {area}</Text><Text style={styles.listHint}>नाम थिच्दा विद्यार्थीको विषयगत प्रगति खुल्छ। {framework === "grades-1-3" ? "स्तर: १ = कमजोर · २ = सामान्य · ३ = राम्रो · ४ = उच्च।" : "स्तर: १ = आधारभूतभन्दा कम · २ = आधारभूत · ३ = दक्ष · ४ = उच्च।"} पहिले सुरक्षित स्तर आफैँ देखिन्छ।</Text><View style={styles.classProgressCard}><Text style={styles.historyTitle}>कक्षाको समग्र प्रगति</Text><View style={styles.classProgressStats}><View style={styles.classProgressStat}><Text style={styles.classProgressNumber}>{classProgressDashboard.assessedStudents}/{classProgressDashboard.students}</Text><Text style={styles.studentMeta}>मूल्याङ्कन भएका विद्यार्थी</Text></View><View style={styles.classProgressStat}><Text style={styles.classProgressNumber}>{classProgressDashboard.achieved}/{classProgressDashboard.assessed}</Text><Text style={styles.studentMeta}>प्राप्त उपलब्धि</Text></View><View style={styles.classProgressStat}><Text style={styles.classProgressNumber}>{classProgressDashboard.percent === null ? "—" : `${classProgressDashboard.percent}%`}</Text><Text style={styles.studentMeta}>प्राप्ति दर</Text></View></View><Text style={styles.studentMeta}>थप सहयोग चाहिने उपलब्धि: {classProgressDashboard.support} · मूल्याङ्कन नभएका उपलब्धि गणनामा समावेश छैनन्।</Text><View style={styles.actionRow}><AppButton compact icon="print" label="कक्षा प्रगति प्रिन्ट" variant="outline" onPress={() => { void exportAveragePdf(); }} /><AppButton compact icon="print" label="मासिक विवरण प्रिन्ट" variant="outline" onPress={() => { void printMonthly(); }} /><AppButton compact icon="library-books" label="विषय–पाठगत स्थायी अभिलेख प्रिन्ट" variant="secondary" onPress={() => { void printClassArchive(); }} /></View></View><PillSelector label="मूल्याङ्कन अवधि" items={termOptions} value={term} onChange={onTerm} /><PillSelector label="पाठ / थिम" items={lessonItems} value={lesson || lessonItems[0].value} onChange={onLesson} />{lesson === CDC_CUSTOM_LESSON ? <Field label="Custom lesson / Theme" value={customLesson} onChangeText={setCustomLesson} placeholder="आफ्नो lesson/theme लेख्नुहोस्" /> : null}<PillSelector label="सिकाइ उपलब्धि" items={outcomeItems} value={indicator || outcomeItems[0].value} onChange={(value) => { setIndicator(value); setCustomOutcome(""); }} />{indicator === CDC_CUSTOM_OUTCOME ? <Field label="Custom learning outcome" value={customOutcome} onChangeText={setCustomOutcome} multiline placeholder="CDC पाठ्यक्रमअनुसार सिकाइ उपलब्धि लेख्नुहोस्" /> : null}<View style={styles.phaseCard}><Text style={styles.phaseTitle}>मूल्याङ्कनको चरण</Text><View style={styles.phaseChoices}><Pressable accessibilityRole="button" accessibilityState={{ selected: phase === "regular" }} onPress={() => onPhase("regular")} style={[styles.phaseChoice, phase === "regular" && styles.phaseChoiceSelected]}><Text style={[styles.phaseChoiceTitle, phase === "regular" && styles.phaseChoiceTextSelected]}>१. नियमित मूल्याङ्कन</Text><Text style={[styles.phaseChoiceHint, phase === "regular" && styles.phaseChoiceTextSelected]}>पहिलो पटकको मूल्याङ्कन</Text></Pressable><Pressable accessibilityRole="button" accessibilityState={{ selected: phase === "after_support" }} onPress={() => onPhase("after_support")} style={[styles.phaseChoice, phase === "after_support" && styles.phaseChoiceSelected]}><Text style={[styles.phaseChoiceTitle, phase === "after_support" && styles.phaseChoiceTextSelected]}>२. सहयोगपछि पुनर्मूल्याङ्कन</Text><Text style={[styles.phaseChoiceHint, phase === "after_support" && styles.phaseChoiceTextSelected]}>पहिलेको स्तरसँग तुलना</Text></Pressable></View></View><Pressable onPress={() => setShowMoreOptions((value) => !value)} style={styles.moreOptionsToggle}><Text style={styles.moreOptionsText}>{showMoreOptions ? "थप विकल्प लुकाउनुहोस् ▲" : "अन्य विकल्प (मिति / विधि) ▼"}</Text></Pressable>{showMoreOptions ? <><PillSelector label="मूल्याङ्कन विधि" items={assessmentMethodOptions} value={assessmentMethod} onChange={(value) => { setAssessmentMethod(value); setHasUnsavedEntry(true); }} /><Field label="मिति (वि.सं. YYYY-MM-DD)" value={date} onChangeText={onDate} /><View style={styles.quickFill}><View style={styles.quickFillCopy}><Text style={styles.quickFillTitle}>छिटो भर्ने (सबैलाई एउटै स्तर)</Text><Text style={styles.quickFillHint}>यो सुविधा आवश्यक परे मात्र प्रयोग गर्नुहोस्।</Text></View><PillSelector items={ratingOptions} value={quickFillRating} onChange={setQuickFillRating} /><AppButton compact icon="format-paint" label={`सबैलाई स्तर ${quickFillRating}`} variant="secondary" onPress={applyQuickFill} /></View></> : null}{students.length ? <><View style={styles.entryProgress}><Text style={styles.entryProgressTitle}>आजको मूल्याङ्कन भर्ने अवस्था</Text><Text style={styles.entryProgressCount}>{ratedCount} / {eligibleStudents.length} चयनित विद्यार्थी पूरा · {pendingCount} बाँकी</Text><View style={styles.entryProgressTrack}><View style={[styles.entryProgressFill, { width: `${eligibleStudents.length ? ratedCount / eligibleStudents.length * 100 : 0}%` }]} /></View><Text style={styles.entryProgressHint}>{pendingCount ? `बाँकी ${pendingCount} विद्यार्थीको स्तर छान्नुहोस्।` : "सबै योग्य विद्यार्थीको स्तर छानियो। अब सुरक्षित गर्न सक्नुहुन्छ।"}</Text></View><View style={styles.actionRow}><AppButton compact label={assessmentStudentIds.length === students.length && students.length > 0 ? "सबै चयन हटाउनुहोस्" : "सबै विद्यार्थी छान्नुहोस्"} variant="outline" onPress={() => setAssessmentStudentIds((current) => current.length === students.length ? [] : students.map((student) => student.id))} /></View><View style={styles.gridTable}><View style={styles.gridHeader}><Text style={[styles.gridName, styles.gridHeaderText]}>विद्यार्थी</Text><Text style={[styles.gridRating, styles.gridHeaderText]}>स्तर</Text></View>{students.map((student, index) => <View key={student.id} style={styles.studentEntryCard}><View style={styles.studentEntryHeader}><View style={styles.studentEntryIdentity}><Text style={styles.studentSerial}>विद्यार्थी {index + 1}</Text><Text style={styles.studentEntryName}>{student.fullName}</Text></View><AppButton compact icon={assessmentStudentIds.includes(student.id) ? "check-box" : "check-box-outline-blank"} label={assessmentStudentIds.includes(student.id) ? "चयनित" : "छान्नुहोस्"} variant={assessmentStudentIds.includes(student.id) ? "success" : "outline"} onPress={() => setAssessmentStudentIds((current) => current.includes(student.id) ? current.filter((id) => id !== student.id) : [...current, student.id])} />{assessmentStudentIds.includes(student.id) ? alreadyAssessed(student.id) ? <Text style={styles.doneStatus}>पूरा ✓</Text> : <Text style={styles.waitStatus}>भर्न बाँकी</Text> : null}</View>{assessmentStudentIds.includes(student.id) && phase === "after_support" && regularRatingFor(student.id) ? <View style={styles.comparisonBox}><Text style={styles.comparisonOld}>पहिलेको नियमित स्तर: {regularRatingFor(student.id)} · {getAssessmentRatingLabel(framework, regularRatingFor(student.id) as AssessmentRating)}</Text>{alreadyAssessed(student.id) ? <Text style={styles.comparisonNew}>सहयोगपछिको स्तर: {savedRatingFor(student.id)} · {getAssessmentRatingLabel(framework, savedRatingFor(student.id) as AssessmentRating)} ✓</Text> : <Text style={styles.comparisonPrompt}>अब सहयोगपछिको स्तर छान्नुहोस्</Text>}</View> : null}{assessmentStudentIds.includes(student.id) && phase === "after_support" && !regularRatingFor(student.id) ? <Text style={styles.needRegular}>पहिले नियमित मूल्याङ्कन गर्नुपर्छ। अहिले यो विद्यार्थीको पुनर्मूल्याङ्कन गर्न मिल्दैन।</Text> : assessmentStudentIds.includes(student.id) && alreadyAssessed(student.id) ? phase === "regular" ? <Text style={styles.savedLevel}>सुरक्षित स्तर: {savedRatingFor(student.id)} · {getAssessmentRatingLabel(framework, savedRatingFor(student.id) as AssessmentRating)}</Text> : <Text style={styles.savedLevel}>पुनर्मूल्याङ्कन सुरक्षित भयो ✓</Text> : assessmentStudentIds.includes(student.id) ? <View style={styles.ratingButtonGrid}>{([1,2,3,4] as AssessmentRating[]).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`स्तर ${value}: ${getAssessmentRatingLabel(framework, value)}`} accessibilityState={{ selected: gridRatingFor(student.id) === value }} onPress={() => setGridRatings((current) => ({ ...current, [student.id]: value }))} style={[styles.ratingButton, gridRatingFor(student.id) === value && styles.ratingButtonSelected]}><Text style={[styles.ratingButtonNumber, gridRatingFor(student.id) === value && styles.ratingButtonTextSelected]}>{value}</Text><Text style={[styles.ratingButtonLabel, gridRatingFor(student.id) === value && styles.ratingButtonTextSelected]}>{getAssessmentRatingLabel(framework, value)}</Text></Pressable>)}</View> : <Text style={styles.studentMeta}>यो विद्यार्थी मूल्याङ्कनका लागि चयन गरिएको छैन।</Text>}</View>)}</View></> : <Text style={styles.noRemedial}>यस कक्षामा विद्यार्थी छैनन्।</Text>}<AppButton label={savingGrid ? "सुरक्षित हुँदैछ..." : `${newEntryCount} नयाँ मूल्याङ्कन सुरक्षित गर्नुहोस्`} icon="save" disabled={!eligibleStudents.length || pendingCount > 0 || newEntryCount === 0 || savingGrid} onPress={saveGrid} /><Text style={styles.gridPrintHint}>हार्डकपीका लागि माथिको “रिपोर्ट तथा प्रिन्ट” खोल्नुहोस्। त्यहाँ मासिक विवरण, कक्षा प्रगति र विद्यार्थीगत ग्रेडसिट Print / Save PDF गर्न सकिन्छ।</Text></View> : null}
      {showReports ? <>
      <View style={styles.monthCard}><Text style={styles.monthTitle}>Class teacher monthly dashboard</Text><Field label="महिना (वि.सं. YYYY-MM)" value={month} onChangeText={setMonth} placeholder="जस्तै: 2083-06" /><View style={styles.summaryRow}><View style={styles.summaryBox}><Text style={styles.summaryNumber}>{monthlySummary.filter((item) => item.records.length > 0).length}</Text><Text style={styles.summaryLabel}>मूल्याङ्कन भएका</Text></View><View style={styles.summaryBox}><Text style={[styles.summaryNumber, styles.warningNumber]}>{remedialStudents.length}</Text><Text style={styles.summaryLabel}>Remedial list</Text></View></View><View style={styles.actionRow}><AppButton compact icon="print" label="Print monthly" variant="outline" onPress={() => { void printMonthly(); }} /><AppButton compact icon="assignment-late" label={`Remedial (${remedialStudents.length})`} variant="danger" onPress={() => { if (!remedialStudents.length) Alert.alert("No remedial students", "यस महिनामा rating १ वा २ भएका विद्यार्थी छैनन्।"); }} /></View>{remedialStudents.length ? <View style={styles.remedialList}><Text style={styles.remedialTitle}>सुधारात्मक सहयोग चाहिने विद्यार्थी</Text>{remedialStudents.map((item) => <Text key={item.student.id} style={styles.remedialRow}>• {item.student.fullName} — {item.lowCount} कम rating{item.nextSteps.length ? ` · ${item.nextSteps[0]}` : " · remedial plan लेख्नुहोस्"}</Text>)}</View> : <Text style={styles.noRemedial}>यस महिनामा rating १ वा २ भएका विद्यार्थी छैनन्।</Text>}<View style={styles.averageExport}><Text style={styles.averageExportTitle}>Average achievement / progress sheet</Text><Text style={styles.averageExportHint}>सबै saved assessment बाट विद्यार्थीको औसत स्तर र achievement grade निकालिन्छ। CDC Classes 1–3 र 4–5 मा GPA हुँदैन।</Text><View style={styles.actionRow}><AppButton compact icon="print" label="Print / Save PDF" variant="outline" onPress={() => { void exportAveragePdf(); }} /><AppButton compact icon="download" label="Export Excel" variant="success" onPress={() => { void exportAverageExcel(); }} /></View></View></View>
      <View style={styles.bulkCard}><Text style={styles.monthTitle}>विद्यार्थीगत चयन · Bulk print</Text><Text style={styles.listHint}>{selectedStudentIds.length} / {students.length} विद्यार्थी चयन भएका छन्। तल प्रत्येक विद्यार्थीलाई छुट्टाछुट्टै छान्नुहोस्; चाहिँदा मात्र सबै छान्नुहोस्।</Text><View style={styles.actionRow}><AppButton compact label={selectedStudentIds.length === students.length && students.length > 0 ? "सबै चयन हटाउनुहोस्" : "सबै विद्यार्थी छान्नुहोस्"} variant="outline" onPress={() => setSelectedStudentIds((current) => current.length === students.length ? [] : students.map((student) => student.id))} /><AppButton compact icon="print" label="Print selected" disabled={!selectedStudentIds.length} onPress={() => { void printSelected(); }} /><AppButton compact icon="summarize" label="Print grade sheets" variant="secondary" disabled={!selectedStudentIds.length} onPress={() => { void printSelectedGradeSheets(); }} /></View><View style={styles.bulkStudentList}>{students.map((student, index) => { const checked = selectedStudentIds.includes(student.id); return <View key={student.id} style={styles.bulkStudentRow}><Text style={styles.bulkStudentName}>{index + 1}. {student.fullName}</Text><AppButton compact icon={checked ? "check-box" : "check-box-outline-blank"} label={checked ? "छानिएको" : "छान्नुहोस्"} variant={checked ? "success" : "outline"} onPress={() => toggleStudent(student.id)} /></View>; })}</View></View>
      <Text style={styles.listTitle}>{area ? `${area} · विद्यार्थी प्रगति dashboard` : "विद्यार्थी प्रगति dashboard"}</Text><Text style={styles.listHint}>विद्यार्थी छान्नुहोस्, {area || "विषय"} को learning outcome मा १–४ rating राख्नुहोस्, र व्यक्तिगत प्रगति विवरण print गर्नुहोस्।</Text></> : null}
    </View>}
    renderItem={({ item }) => { const records = getFinalAssessedOutcomes(recordsFor(item.id).filter((record) => !area || record.area === area)); const average = records.length ? (records.reduce((sum, r) => sum + r.rating, 0) / records.length).toFixed(1) : "—"; const support = records.filter((r) => r.rating <= 2).length; const achieved = records.filter((r) => r.rating >= 3).length; const progress = records.length ? Math.round(achieved / records.length * 100) : null; const selectedForPrint = selectedStudentIds.includes(item.id); return <Pressable onPress={() => openStudent(item)} style={({ pressed }) => [schoolStyles.card, styles.studentCard, pressed && styles.pressed]}><View style={styles.avatar}><Text style={styles.avatarText}>{item.fullName.slice(0, 1)}</Text></View><View style={styles.studentCopy}><Text style={styles.studentName}>{item.fullName}</Text><Text style={styles.studentMeta}>{records.length ? `मूल्याङ्कन भएका ${records.length} उपलब्धि · प्राप्त ${achieved} · सहयोग चाहिने ${support} · प्राप्ति ${progress}%` : "अहिलेसम्म मूल्याङ्कन अभिलेख छैन"}</Text><Text style={styles.studentMeta}>{records.length ? `औसत स्तर ${average}/४ · विवरण हेर्न विद्यार्थीको नाम छुनुहोस्` : "विवरण हेर्न विद्यार्थीको नाम छुनुहोस्"}</Text><View style={styles.bar}><View style={[styles.barFill, { width: `${records.length ? Math.min(100, Number(average) / 4 * 100) : 0}%` }]} /></View></View><AppButton compact icon={selectedForPrint ? "check-box" : "check-box-outline-blank"} label={selectedForPrint ? "Selected" : "Select"} variant={selectedForPrint ? "success" : "outline"} onPress={() => toggleStudent(item.id)} /><AppButton compact icon="print" label="Print" variant="outline" onPress={() => { void printStudent(item); }} /><AppButton compact icon="summarize" label="Grade sheet" variant="secondary" onPress={() => { void printSubjectGrades(item); }} /></Pressable>; }}
  />
  <AppModal visible={Boolean(selected)} title={selected ? `${selected.fullName} · मूल्याङ्कन` : "मूल्याङ्कन"} onClose={() => { void closeStudent(); }}><ScrollView contentContainerStyle={styles.modalBody}><View style={styles.modalFramework}><Text style={styles.modalFrameworkTitle}>{CDC_FRAMEWORK_LABELS[framework]}</Text><Text style={styles.modalFrameworkText}>{CDC_FRAMEWORK_DESCRIPTIONS[framework]}</Text></View><Text style={styles.helper}>उपलब्धि स्तर: {framework === "grades-1-3" ? "१ = कमजोर · २ = सामान्य · ३ = राम्रो · ४ = उच्च" : "१ = आधारभूतभन्दा कम · २ = आधारभूत · ३ = दक्ष · ४ = उच्च"}। GPA गणना गरिएको छैन।</Text><View style={styles.studentDashboard}><Text style={styles.historyTitle}>विद्यार्थीको सिकाइ प्रगति</Text><Text style={styles.studentMeta}>प्राप्ति भन्नाले स्तर ३ वा ४ पाएका, मूल्याङ्कन गरिएका सिकाइ उपलब्धि बुझिन्छ। मूल्याङ्कन नभएका उपलब्धिलाई शून्य मानिएको छैन।</Text>{selectedStudentDashboard.map((item) => <View key={item.subject} style={styles.dashboardSubject}><View style={styles.dashboardSubjectTop}><Text style={styles.dashboardSubjectName}>{item.subject}</Text><Text style={styles.dashboardPercent}>{item.percent === null ? "अझै मूल्याङ्कन छैन" : `${item.percent}% प्राप्ति`}</Text></View><Text style={styles.studentMeta}>{item.assessed} मूल्याङ्कन · {item.achieved} प्राप्त · {item.support} थप सहयोग</Text><View style={styles.bar}><View style={[styles.barFill, { width: `${item.percent ?? 0}%` }]} /></View></View>)}</View><View style={styles.actionRow}><AppButton compact icon="print" label="विद्यार्थीको विवरण प्रिन्ट" variant="outline" onPress={() => { if (selected) void printStudent(selected); }} /><AppButton compact icon="summarize" label="विषयगत ग्रेडसिट प्रिन्ट" variant="secondary" onPress={() => { if (selected) void printSubjectGrades(selected); }} /></View>{selected && recordsFor(selected.id).length ? <View style={styles.history}><Text style={styles.historyTitle}>हालसम्मको प्रगति</Text>{recordsFor(selected.id).slice(-8).reverse().map((record) => <Text key={record.id} style={styles.historyRow}>{record.lesson ? `${record.lesson} · ` : ""}{record.area} · {record.indicator} · स्तर {record.rating} · {record.assessedDate}</Text>)}</View> : null}<PillSelector label="Assessment term" items={termOptions} value={term} onChange={setTerm} /><PillSelector label="विषय / विषयक्षेत्र" items={areas.map((value) => ({ label: value, value }))} value={area} onChange={onArea} /><PillSelector label="Lesson / Theme (यो CDC group)" items={lessonItems} value={lesson || lessonItems[0].value} onChange={onLesson} />{lesson === CDC_CUSTOM_LESSON ? <Field label="Custom lesson / अन्य lesson" value={customLesson} onChangeText={(value) => { setCustomLesson(value); setHasUnsavedEntry(true); }} placeholder="विद्यालयले स्वीकृत गरेको lesson लेख्नुहोस्" /> : null}<PillSelector label="Learning outcome / सिकाइ उपलब्धि (यो lesson)" items={outcomeItems} value={indicator || outcomeItems[0].value} onChange={onIndicator} />{indicator === CDC_CUSTOM_OUTCOME ? <Field label="Custom learning outcome / अन्य उपलब्धि" value={customOutcome} onChangeText={(value) => { setCustomOutcome(value); setHasUnsavedEntry(true); }} multiline placeholder="विद्यालयले प्रयोग गर्ने स्वीकृत outcome लेख्नुहोस्" /> : null}<PillSelector label="उपलब्धि स्तर" items={ratingOptions} value={rating} onChange={(value) => { setRating(value); setHasUnsavedEntry(true); }} /><Text style={styles.ratingLabel}>{getAssessmentRatingLabel(framework, rating)}</Text><Pressable onPress={() => setShowMoreOptions((value) => !value)} style={styles.moreOptionsToggle}><Text style={styles.moreOptionsText}>{showMoreOptions ? "थप विकल्प लुकाउनुहोस् ▲" : "थप विकल्प (विधि / पुनर्मूल्याङ्कन) ▼"}</Text></Pressable>{showMoreOptions ? <><PillSelector label="मूल्याङ्कन विधि" items={assessmentMethodOptions} value={assessmentMethod} onChange={setAssessmentMethod} /><PillSelector label="मूल्याङ्कन चरण" items={[{ label: "नियमित मूल्याङ्कन", value: "regular" as AssessmentPhase }, { label: "सुधारपछि पुनर्मूल्याङ्कन", value: "after_support" as AssessmentPhase }]} value={phase} onChange={setPhase} /></> : null}<Field label="मिति (वि.सं. YYYY-MM-DD)" value={date} onChangeText={setDate} /><Field label="प्रमाण/टिप्पणी (ऐच्छिक)" value={evidence} onChangeText={(value) => { setEvidence(value); setHasUnsavedEntry(true); }} multiline placeholder="कक्षा कार्य, परियोजना, मौखिक कार्य आदि" /><Field label="अर्को कदम / सुधार योजना (ऐच्छिक)" value={nextStep} onChangeText={(value) => { setNextStep(value); setHasUnsavedEntry(true); }} multiline placeholder="अर्को सिकाइ अवसर वा remedial activity" />{access.sharedGuest ? <Text style={styles.readOnly}>Guardian access read-only हो। Staff ले मात्र मूल्याङ्कन राख्न सक्छन्।</Text> : <View style={styles.actionRow}><AppButton label="सुरक्षित गर्नुहोस् र अर्को थप्नुहोस्" icon="save" onPress={save} disabled={savingEntry} /><AppButton label="सुरक्षित गरी पछाडि फर्कनुहोस्" icon="arrow-back" variant="secondary" onPress={saveAndClose} disabled={savingEntry} /></View>}</ScrollView></AppModal>
  </ScreenContainer>;
}

const styles = StyleSheet.create({ header: { gap: 12 }, info: { flexDirection: "row", gap: 10, alignItems: "center", backgroundColor: "#EEF5FF", borderRadius: 14, padding: 12 }, infoText: { flex: 1, color: "#24415F", lineHeight: 19 }, subjectPrompt: { color: "#1D4ED8", backgroundColor: "#EEF5FF", borderRadius: 10, padding: 10, lineHeight: 18 }, curriculumCard: { backgroundColor: "#EAF4FF", borderColor: "#B8D8FA", borderWidth: 1, borderRadius: 14, padding: 12, gap: 4 }, curriculumTitle: { color: "#114A87", fontSize: 16, fontWeight: "800" }, curriculumDescription: { color: "#1E4E79", lineHeight: 18 }, curriculumMeta: { color: "#52708F", fontSize: 12, lineHeight: 17 }, monthCard: { backgroundColor: "#F7FAFF", borderColor: "#DCE8F7", borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }, averageExport: { backgroundColor: "#EEF7F1", borderColor: "#B8DEC4", borderWidth: 1, borderRadius: 12, padding: 10, gap: 7 }, termChartCard: { backgroundColor: "#F8FAFF", borderColor: "#C9D9F7", borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }, chartRows: { gap: 10, marginTop: 4 }, chartRow: { alignItems: "center", flexDirection: "row", gap: 8 }, chartLabel: { width: 112 }, chartTerm: { color: "#102A43", fontSize: 12, fontWeight: "800" }, chartMeta: { color: "#62748A", fontSize: 10, lineHeight: 14 }, chartTrack: { backgroundColor: "#E2E8F0", borderRadius: 6, flex: 1, height: 12, overflow: "hidden" }, chartFill: { backgroundColor: "#2D8CFF", borderRadius: 6, height: 12 }, chartValue: { color: "#1D4ED8", fontSize: 12, fontWeight: "800", textAlign: "right", width: 34 }, averageExportTitle: { color: "#166534", fontWeight: "800", fontSize: 14 }, averageExportHint: { color: "#35624A", fontSize: 12, lineHeight: 17 }, gridCard: { backgroundColor: "#FFFFFF", borderColor: "#B8D8FA", borderWidth: 1, borderRadius: 14, padding: 12, gap: 10 }, quickFill: { backgroundColor: "#F0F7FF", borderRadius: 10, padding: 10, gap: 6 }, quickFillCopy: { gap: 2 }, quickFillTitle: { color: "#114A87", fontWeight: "800" }, quickFillHint: { color: "#52708F", fontSize: 12 }, bulkCard: { backgroundColor: "#F8F8F8", borderColor: "#E1E7EF", borderWidth: 1, borderRadius: 14, padding: 12, gap: 8 }, bulkStudentList: { gap: 7, marginTop: 4 }, bulkStudentRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, backgroundColor: "#FFFFFF", borderRadius: 10, borderWidth: 1, borderColor: "#E1E7EF", paddingHorizontal: 10, paddingVertical: 7 }, bulkStudentName: { flex: 1, color: "#102A43", fontSize: 13, fontWeight: "700" }, monthTitle: { color: "#102A43", fontWeight: "800", fontSize: 15 }, summaryRow: { flexDirection: "row", gap: 8 }, summaryBox: { flex: 1, backgroundColor: "#FFFFFF", borderRadius: 10, padding: 10 }, summaryNumber: { color: "#1D4ED8", fontSize: 20, fontWeight: "800" }, warningNumber: { color: "#B45309" }, summaryLabel: { color: "#62748A", fontSize: 12 }, actionRow: { flexDirection: "row", gap: 8, flexWrap: "wrap" }, gridTable: { gap: 10 }, gridHeader: { flexDirection: "row", alignItems: "center", backgroundColor: "#EEF5FF", padding: 8 }, gridRow: { flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderTopColor: "#E7EDF6", paddingHorizontal: 8, paddingVertical: 5, minHeight: 54 }, gridName: { flex: 1, color: "#102A43", fontWeight: "700", paddingRight: 6 }, gridRating: { width: 190 }, gridHeaderText: { color: "#1E4E79", fontWeight: "800" }, phaseCard: { backgroundColor: "#F3F7FC", borderRadius: 12, padding: 10, gap: 8 }, phaseTitle: { color: "#102A43", fontWeight: "800", fontSize: 15 }, phaseChoices: { gap: 8 }, phaseChoice: { borderWidth: 1, borderColor: "#C9D5E4", borderRadius: 10, padding: 12, backgroundColor: "#FFFFFF", gap: 3, minHeight: 58, justifyContent: "center" }, phaseChoiceSelected: { backgroundColor: "#164E8A", borderColor: "#164E8A" }, phaseChoiceTitle: { color: "#183B5B", fontSize: 15, fontWeight: "800" }, phaseChoiceHint: { color: "#62748A", fontSize: 13 }, phaseChoiceTextSelected: { color: "#FFFFFF" }, studentEntryCard: { backgroundColor: "#FFFFFF", borderColor: "#D9E2EF", borderWidth: 1, borderRadius: 12, padding: 12, gap: 10 }, studentEntryHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, studentEntryIdentity: { flex: 1, gap: 3 }, studentSerial: { color: "#62748A", fontSize: 12, fontWeight: "700" }, studentEntryName: { color: "#102A43", fontSize: 17, fontWeight: "800" }, doneStatus: { color: "#166534", backgroundColor: "#DCFCE7", overflow: "hidden", borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6, fontSize: 12, fontWeight: "800" }, waitStatus: { color: "#92400E", backgroundColor: "#FEF3C7", overflow: "hidden", borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6, fontSize: 12, fontWeight: "800" }, ratingButtonGrid: { flexDirection: "row", flexWrap: "wrap", gap: 7 }, ratingButton: { flexGrow: 1, flexBasis: "22%", minWidth: 62, minHeight: 64, borderWidth: 1, borderColor: "#C9D5E4", borderRadius: 10, backgroundColor: "#F8FAFC", alignItems: "center", justifyContent: "center", paddingHorizontal: 4, paddingVertical: 7, gap: 3 }, ratingButtonSelected: { backgroundColor: "#164E8A", borderColor: "#164E8A" }, ratingButtonNumber: { color: "#183B5B", fontSize: 21, fontWeight: "900" }, ratingButtonLabel: { color: "#52657D", fontSize: 10, fontWeight: "700", textAlign: "center" }, ratingButtonTextSelected: { color: "#FFFFFF" }, comparisonPrompt: { color: "#164E8A", fontSize: 13, fontWeight: "800" }, needRegular: { color: "#92400E", backgroundColor: "#FEF3C7", borderRadius: 8, padding: 10, fontSize: 13, fontWeight: "700", lineHeight: 19 }, savedLevel: { color: "#166534", fontSize: 14, fontWeight: "800" }, entryProgress: { backgroundColor: "#F0F7FF", borderColor: "#C9DDF5", borderWidth: 1, borderRadius: 10, padding: 10, gap: 5 }, entryProgressTitle: { color: "#183B5B", fontWeight: "800" }, entryProgressCount: { color: "#145DA0", fontSize: 14, fontWeight: "800" }, entryProgressTrack: { height: 8, backgroundColor: "#DCE8F5", borderRadius: 8, overflow: "hidden" }, entryProgressFill: { height: 8, backgroundColor: "#16803C", borderRadius: 8 }, entryProgressHint: { color: "#52657D", fontSize: 12 }, gridPrintHint: { color: "#52657D", fontSize: 12, lineHeight: 17 }, comparisonBox: { backgroundColor: "#F0F7FF", borderRadius: 8, padding: 7, gap: 5 }, comparisonOld: { color: "#52657D", fontSize: 12, fontWeight: "700" }, comparisonNew: { color: "#16803C", fontSize: 12, fontWeight: "800" }, remedialList: { backgroundColor: "#FFF7ED", borderRadius: 10, padding: 10, gap: 5 }, remedialTitle: { color: "#9A3412", fontWeight: "800" }, remedialRow: { color: "#7C2D12", fontSize: 12, lineHeight: 17 }, noRemedial: { color: "#2E7D32", fontSize: 12 }, listTitle: { fontSize: 18, fontWeight: "800", color: "#102A43", marginTop: 8 }, listHint: { color: "#62748A", lineHeight: 19 }, classProgressCard: { backgroundColor: "#F2F8F4", borderColor: "#CDE5D3", borderWidth: 1, borderRadius: 12, padding: 11, gap: 8 }, classProgressStats: { flexDirection: "row", gap: 8 }, classProgressStat: { flex: 1, gap: 3 }, classProgressNumber: { color: "#14532D", fontSize: 18, fontWeight: "800" }, gridStudentTap: { flex: 1, justifyContent: "center", gap: 3 }, gridStudentHint: { color: "#1D4ED8", fontSize: 11, fontWeight: "700" }, studentDashboard: { backgroundColor: "#F4F8FF", borderColor: "#D8E5F5", borderWidth: 1, borderRadius: 12, padding: 12, gap: 9 }, dashboardSubject: { gap: 4, paddingTop: 7, borderTopWidth: 1, borderTopColor: "#E0EAF5" }, dashboardSubjectTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }, dashboardSubjectName: { color: "#183B5B", fontWeight: "800", flex: 1 }, dashboardPercent: { color: "#145DA0", fontWeight: "800", fontSize: 12 }, studentCard: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 }, avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: "#DCEBFF", alignItems: "center", justifyContent: "center" }, avatarText: { color: "#1D4ED8", fontSize: 18, fontWeight: "800" }, studentCopy: { flex: 1, gap: 4 }, studentName: { color: "#102A43", fontWeight: "800", fontSize: 15 }, studentMeta: { color: "#62748A", fontSize: 12 }, bar: { height: 5, backgroundColor: "#E6EDF5", borderRadius: 4, overflow: "hidden", marginTop: 3 }, barFill: { height: 5, backgroundColor: "#2D8CFF", borderRadius: 4 }, pressed: { opacity: 0.75 }, modalBody: { padding: 18, gap: 12 }, modalFramework: { backgroundColor: "#EAF4FF", borderRadius: 10, padding: 10, gap: 3 }, modalFrameworkTitle: { color: "#114A87", fontWeight: "800" }, modalFrameworkText: { color: "#52708F", fontSize: 12, lineHeight: 17 }, helper: { color: "#52657D", lineHeight: 19, backgroundColor: "#F4F7FB", padding: 10, borderRadius: 10 }, moreOptionsToggle: { backgroundColor: "#EEF5FF", borderRadius: 10, padding: 11 }, moreOptionsText: { color: "#1D4ED8", fontWeight: "700", fontSize: 13 }, history: { borderLeftWidth: 3, borderLeftColor: "#2D8CFF", paddingLeft: 10, gap: 4 }, historyTitle: { fontWeight: "800", color: "#102A43" }, historyRow: { fontSize: 12, color: "#52657D" }, ratingLabel: { color: "#1D4ED8", fontWeight: "700" }, readOnly: { color: "#9A6700", backgroundColor: "#FFF7D6", padding: 12, borderRadius: 10 } });
