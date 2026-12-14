CREATE TABLE `school_guardian_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`requested_student_name` varchar(255) NOT NULL,
	`requested_class_number` int NOT NULL,
	`student_id` varchar(96),
	`status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_guardian_requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_guardian_request_email_student_unique` UNIQUE(`workspace_id`,`email`,`student_id`)
);
--> statement-breakpoint
CREATE INDEX `school_guardian_request_workspace_index` ON `school_guardian_requests` (`workspace_id`,`status`);