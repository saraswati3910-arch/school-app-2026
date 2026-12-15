CREATE TABLE `school_login_accounts` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `username` varchar(40) NOT NULL,
  `display_name` varchar(255) NOT NULL,
  `account_role` enum('teacher','guardian') NOT NULL,
  `password_hash` varchar(128) NOT NULL,
  `password_salt` varchar(64) NOT NULL,
  `teacher_id` varchar(96),
  `student_id` varchar(96),
  `teacher_access_role` enum('viewer','attendance_teacher','class_teacher','attendance_class_teacher') NOT NULL DEFAULT 'viewer',
  `is_active` int NOT NULL DEFAULT 1,
  `session_version` int NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `school_login_accounts_id` PRIMARY KEY(`id`),
  CONSTRAINT `school_login_account_workspace_username_unique` UNIQUE(`workspace_id`, `username`)
);
--> statement-breakpoint
CREATE INDEX `school_login_account_workspace_active_index` ON `school_login_accounts` (`workspace_id`, `is_active`);
