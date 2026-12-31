# LMS implementation plan — Shree Saraswati Secondary School

## Release rule
This work is additive. Do not merge or deploy the LMS until the existing school app remains compatible, all automated checks pass, migrations are reviewed, and role-based end-to-end tests pass. Never modify or delete existing attendance, exam, assessment, accounting, guardian, homework, or notice records as part of LMS rollout.

## Repository audit (2026-12-31)
- The app is Expo Router / React Native with web export, an Express + tRPC API, Drizzle ORM and TiDB/MySQL.
- Existing role-aware tabs include Today, Accounting, Students, Attendance, Exams, Assessment, Homework, Teachers and Proxy.
- Homework already exists as a basic class/subject/date/details feature with small image attachments. This is not a full LMS.
- The current school state model has no course, unit, lesson, enrollment, quiz, attempt, submission, or learning-progress entities.
- Existing file handling includes a school-file database blob path and signed proxy URLs. No Cloudflare R2 client/configuration was found in the inspected server entry points. Do not claim R2 is configured.
- Current homework/notice upload validation is limited to small files (2.5 MB). It is not suitable for video delivery.
- LMS schema and an additive SQL migration now define courses, units, lessons, resource metadata, course memberships and lesson progress.
- Initial workspace-scoped database helpers and tRPC endpoints now cover course listing/creation, unit and lesson management, lesson publishing, external resource submission/review, student membership and guardian child-progress reads.
- These APIs are still an early backend foundation. Learner-facing/admin/teacher screens, assignments, quizzes, submissions, resource-file uploads, reliable progress updates, offline queue and end-to-end tests remain outstanding.
- The migration has been added to the Drizzle journal but has NOT been executed against TiDB; no production data has been changed.

## Product scope

### Roles and authorization
- Admin: manage courses, academic year, classes, subjects, enrollments, teachers, storage limits, publish/unpublish and audit history.
- Teacher: manage only assigned courses/subjects/classes; create and revise units/lessons; upload learning resources; create assignments/quizzes; review submissions and provide feedback.
- Student: access only published and assigned courses; download permitted resources; complete activities; see own results and progress.
- Guardian: read-only access to linked child's published learning plan, completion, due work, feedback and progress. No access to another child's data.
- Existing school roles and guardian linkage remain the source of identity. LMS permissions must be checked server-side for every read/write, not only hidden in the UI.

### Learning structure
Academic year → Course (class + subject; Nursery, KG, Grades 1–10) → Unit/Chapter → Lesson → Resource/Activity. Use stable class codes `nursery`, `kg`, `1` … `10`; never coerce Nursery/KG into numeric class numbers.
Resources: PDF, notes, images, links and video. Keep metadata, owner, class/course scope, MIME type, byte size, checksum, visibility and timestamps. Validate file signatures and enforce per-file and per-workspace quotas.

### Learning activities
- Assignments: instructions, due date, attachments, allowed file types, resubmission policy, submission status, teacher feedback and graded result.
- Quizzes: MCQ, true/false and short answer initially; teacher-reviewed answers for free text; configurable duration, availability window, attempts and shuffle; server-side scoring and immutable attempt snapshots.
- Progress: lesson opened/completed, resources downloaded, activity submitted, quiz attempts and completion percentages. Do not mark a lesson complete merely because it was opened.
- Reports: course/class/student progress, overdue submissions, quiz results and export/print.

### Offline behavior
- Cache only explicitly downloadable resources on device with size/expiry metadata.
- Store offline submissions/quiz drafts in a durable local queue with client-generated IDs and idempotency keys.
- Sync on reconnect; server validates authorization and due dates. Preserve conflicting versions and show a clear conflict/retry state. Never silently overwrite a newer server submission.
- Offline quiz mode must be explicitly configured by the teacher; timed online quizzes cannot silently become offline exams.

### Storage decision / setup gate
The school administrator has declined to add a payment card for Cloudflare. Therefore R2 is NOT a prerequisite for starting LMS development and must not be enabled or incur charges without separate explicit approval. Initial no-card pilot: use the existing school-file storage path only for small PDFs/images within its verified 2.5 MB limit; keep video upload disabled. Do not put large files in the TiDB JSON/state blob. Make storage a replaceable server-side adapter so an object-storage provider can be added later only after the school explicitly approves its billing terms. Do not ask the user to paste API secrets into chat. If a genuinely no-card free object-storage provider is considered later, verify current eligibility, limits, data location, privacy and terms before recommending it.

### Proposed database entities
- lms_courses
- lms_course_memberships (student/teacher enrolment and assignment)
- lms_units
- lms_lessons
- lms_resources (including external video/link metadata and review status)
- lms_assignments
- lms_submissions
- lms_quizzes
- lms_quiz_questions
- lms_quiz_attempts
- lms_lesson_progress
- lms_audit_events

Use workspace_id on every row, foreign-key/index strategy, unique constraints for membership and idempotency, created/updated timestamps, soft-archive for published content, and transaction boundaries for publishing/submitting/grading. Keep LMS data out of the legacy whole-school JSON state to avoid sync payload growth and cross-device lost updates.

## UX requirements
- Add a separate LMS entry in navigation, visible by role.
- Mobile: one-column cards, large tap targets, short forms, persistent save state, downloads and offline queue indicator.
- Desktop/Web: clear course sidebar, compact content outline, readable tables, keyboard-friendly controls and responsive layout.
- Use Nepali-first labels with familiar English technical terms in parentheses where helpful.
- Every save, upload, publish, submit and sync action must show success/failure; prevent double submission.

## Required test gates
1. Unit tests: authorization matrix, course visibility, membership, progress calculations, quiz scoring, due-date boundaries, file validation, idempotency and conflict resolution.
2. API tests: every LMS procedure with admin/teacher/student/guardian and cross-workspace access attempts.
3. Database tests: migrations on a clean DB and existing DB; transaction rollback; unique constraints; backup/restore.
4. UI tests: create/publish course, student learning flow, assignment submission, teacher review, guardian view, offline download and reconnect.
5. Platform checks: Web production build, Android build, Windows EXE packaging, narrow/wide viewport, keyboard navigation and accessibility.
6. Regression checks: existing login, student/teacher records, attendance, exams, continuous assessment, accounting, printing, notices, homework and sync.
7. Release only after CI is green and real-device checks are recorded. Draft PRs remain unmerged until explicitly approved.

## Implementation order
1. Confirm schema/migration conventions and add LMS relational tables + typed DB helpers.
2. Add server-side tRPC APIs with workspace/role/class/subject authorization.
3. Add course/unit/lesson/resource Admin and Teacher workflows.
4. Add Student course reader, downloads and lesson progress.
5. Add assignment submission/review and quiz engine.
6. Add Guardian progress view and reports.
7. Curate external YouTube/educational-site video links by class/subject/topic; add link validation, review/publish controls and safe embed-or-open behavior. No video hosting/storage required for this feature.
8. Keep the no-card small-file storage pilot initially; evaluate any future object storage only after explicit approval.
9. Add durable offline queue and conflict-safe sync.
10. Add cross-platform UX polish, automated tests, migration/restore test and release checklist.

## Current status (2026-12-31)
- LMS relational schema foundation exists on this draft branch: courses, units, lessons, resources, memberships and lesson progress. Class level uses stable string codes for Nursery, KG and Grades 1–10.
- Schema is not yet backed by a verified generated migration/snapshot, typed DB operations, tRPC procedures or UI. Do not deploy or run a production migration yet.
- External video curation is the intended default: discover and review YouTube/reputable education-site links, store metadata and embed/open the original source; no video upload or re-hosting by default.
- No external object-storage provider is configured. The user declined adding a payment card; keep the no-card pilot and do not incur charges.
- Assignments, quizzes, guardian progress, offline queue, automated tests and platform builds remain outstanding. This PR remains a draft and is not a release.
