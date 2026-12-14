CREATE TABLE `school_notice_devices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`expo_push_token` varchar(255) NOT NULL,
	`platform` varchar(16) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_notice_devices_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_notice_device_token_unique` UNIQUE(`workspace_id`,`expo_push_token`)
);
--> statement-breakpoint
CREATE TABLE `school_notices` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`title` varchar(180) NOT NULL,
	`body` text NOT NULL,
	`author_email` varchar(320) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_notices_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `school_notice_device_workspace_index` ON `school_notice_devices` (`workspace_id`);--> statement-breakpoint
CREATE INDEX `school_notice_workspace_created_index` ON `school_notices` (`workspace_id`,`created_at`);