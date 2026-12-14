CREATE TABLE `school_cloud_states` (
	`id` int AUTO_INCREMENT NOT NULL,
	`owner_open_id` varchar(64) NOT NULL,
	`state_json` mediumtext NOT NULL,
	`state_updated_at` timestamp NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `school_cloud_states_id` PRIMARY KEY(`id`),
	CONSTRAINT `school_cloud_state_owner_unique` UNIQUE(`owner_open_id`)
);
