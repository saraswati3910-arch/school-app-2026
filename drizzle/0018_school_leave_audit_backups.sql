CREATE TABLE `school_leave_requests` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `teacher_id` varchar(96) NOT NULL,
  `teacher_name` varchar(255) NOT NULL,
  `teacher_email` varchar(320) NOT NULL,
  `leave_type` enum('casual','sick','personal','other') NOT NULL,
  `start_date` varchar(10) NOT NULL,
  `end_date` varchar(10) NOT NULL,
  `reason` text NOT NULL,
  `status` enum('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  `reviewer_email` varchar(320),
  `review_note` varchar(1000),
  `created_at` timestamp NOT NULL DEFAULT (now()),
  `updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `school_leave_requests_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `school_leave_workspace_status_index` ON `school_leave_requests` (`workspace_id`, `status`, `created_at`);
--> statement-breakpoint
CREATE INDEX `school_leave_teacher_dates_index` ON `school_leave_requests` (`workspace_id`, `teacher_email`, `start_date`, `end_date`);
--> statement-breakpoint
CREATE TABLE `school_audit_logs` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `actor_email` varchar(320) NOT NULL,
  `actor_name` varchar(255) NOT NULL,
  `actor_role` varchar(32) NOT NULL,
  `action` varchar(64) NOT NULL,
  `entity_type` varchar(64) NOT NULL,
  `entity_id` varchar(96),
  `summary` varchar(500) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `school_audit_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `school_audit_workspace_created_index` ON `school_audit_logs` (`workspace_id`, `created_at`);
--> statement-breakpoint
CREATE INDEX `school_audit_workspace_entity_index` ON `school_audit_logs` (`workspace_id`, `entity_type`, `entity_id`);
--> statement-breakpoint
CREATE TABLE `school_workspace_backups` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `created_by_email` varchar(320) NOT NULL,
  `backup_type` enum('automatic','manual','pre-restore') NOT NULL,
  `state_json` mediumtext NOT NULL,
  `state_updated_at` timestamp NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `school_workspace_backups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `school_backup_workspace_created_index` ON `school_workspace_backups` (`workspace_id`, `created_at`);
