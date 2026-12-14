CREATE TABLE `school_homework` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`class_number` int NOT NULL,
	`subject` varchar(160) NOT NULL,
	`homework_date` varchar(16) NOT NULL,
	`due_date` varchar(16),
	`details` text NOT NULL,
	`author_email` varchar(320) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_homework_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `school_homework_attachments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`homework_id` int NOT NULL,
	`storage_key` varchar(512) NOT NULL,
	`file_name` varchar(255) NOT NULL,
	`mime_type` varchar(128) NOT NULL,
	`byte_size` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_homework_attachments_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_homework_attachment_homework_unique` UNIQUE(`homework_id`)
);
--> statement-breakpoint
CREATE INDEX `school_homework_workspace_date_index` ON `school_homework` (`workspace_id`,`homework_date`);--> statement-breakpoint
CREATE INDEX `school_homework_attachment_workspace_index` ON `school_homework_attachments` (`workspace_id`);