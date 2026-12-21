ALTER TABLE `school_workspace_members`
  MODIFY COLUMN `role` enum('admin','viewer','attendance_teacher','class_teacher','attendance_class_teacher','guardian','principal','accountant') NOT NULL;
--> statement-breakpoint
ALTER TABLE `school_login_activities`
  MODIFY COLUMN `role` enum('admin','viewer','attendance_teacher','class_teacher','attendance_class_teacher','guardian','principal','accountant') NOT NULL;
