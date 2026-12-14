CREATE TABLE `school_workspace_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`email` varchar(320) NOT NULL,
	`role` enum('admin','viewer','attendance_teacher') NOT NULL,
	`teacher_id` varchar(96),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_workspace_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_workspace_member_email_unique` UNIQUE(`workspace_id`,`email`)
);
--> statement-breakpoint
CREATE TABLE `school_workspace_states` (
	`id` int AUTO_INCREMENT NOT NULL,
	`workspace_id` int NOT NULL,
	`state_json` mediumtext NOT NULL,
	`state_updated_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_workspace_states_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_workspace_state_unique` UNIQUE(`workspace_id`)
);
--> statement-breakpoint
CREATE TABLE `school_workspaces` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(96) NOT NULL,
	`name` varchar(255) NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_workspaces_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_workspace_slug_unique` UNIQUE(`slug`)
);
