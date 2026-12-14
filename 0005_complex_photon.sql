CREATE TABLE `school_notice_attachments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`notice_id` int NOT NULL,
	`storage_key` varchar(512) NOT NULL,
	`file_name` varchar(255) NOT NULL,
	`mime_type` varchar(128) NOT NULL,
	`byte_size` int NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_notice_attachments_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_notice_attachment_notice_unique` UNIQUE(`notice_id`)
);
--> statement-breakpoint
CREATE INDEX `school_notice_attachment_workspace_index` ON `school_notice_attachments` (`workspace_id`);