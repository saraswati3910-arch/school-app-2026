CREATE TABLE `school_admin_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`sender_email` varchar(320) NOT NULL,
	`body` text NOT NULL,
	`status` enum('unread','read') NOT NULL DEFAULT 'unread',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_admin_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `school_notices` ADD `audience` enum('all','teachers','guardians') DEFAULT 'all' NOT NULL;--> statement-breakpoint
CREATE INDEX `school_admin_message_workspace_created_index` ON `school_admin_messages` (`workspace_id`,`created_at`);