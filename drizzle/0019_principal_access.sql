ALTER TABLE `school_workspace_members`
  MODIFY COLUMN `role` enum('admin','viewer','attendance_teacher','class_teacher','attendance_class_teacher','guardian','principal') NOT NULL;
--> statement-breakpoint
ALTER TABLE `school_login_accounts`
  MODIFY COLUMN `teacher_access_role` enum('viewer','attendance_teacher','class_teacher','attendance_class_teacher','principal') NOT NULL DEFAULT 'viewer';
--> statement-breakpoint
ALTER TABLE `school_login_activities`
  MODIFY COLUMN `role` enum('admin','viewer','attendance_teacher','class_teacher','attendance_class_teacher','guardian','principal') NOT NULL;
--> statement-breakpoint
UPDATE `school_login_accounts`
SET `teacher_access_role` = 'principal', `session_version` = `session_version` + 1
WHERE `account_role` = 'teacher' AND LOWER(`username`) = 'narayan';
--> statement-breakpoint
UPDATE `school_workspace_members` AS workspace_row
JOIN `school_login_accounts` AS account
  ON workspace_row.`workspace_id` = account.`workspace_id`
 AND workspace_row.`email` = CONCAT('school-login-', account.`id`, '@school.local')
SET workspace_row.`role` = 'principal', workspace_row.`teacher_id` = account.`teacher_id`, workspace_row.`student_id` = NULL
WHERE account.`account_role` = 'teacher'
  AND LOWER(account.`username`) = 'narayan'
  AND account.`teacher_access_role` = 'principal';
