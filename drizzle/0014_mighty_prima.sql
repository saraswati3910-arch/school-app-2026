CREATE TABLE `school_login_activities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`role` enum('admin','viewer','attendance_teacher','class_teacher','guardian') NOT NULL,
	`display_name` varchar(255),
	`login_method` varchar(64),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `school_login_activities_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `school_login_activity_workspace_created_index` ON `school_login_activities` (`workspace_id`,`created_at`);