ALTER TABLE `school_workspaces` CHANGE COLUMN `slug` `workspace_key` varchar(96) NOT NULL;--> statement-breakpoint
ALTER TABLE `school_workspaces` CHANGE COLUMN `name` `school_name` varchar(255) NOT NULL;
