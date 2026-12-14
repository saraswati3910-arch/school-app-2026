CREATE TABLE `attendance_cloud_records` (
	`id` int AUTO_INCREMENT NOT NULL,
	`owner_open_id` varchar(64) NOT NULL,
	`record_id` varchar(96) NOT NULL,
	`class_number` int NOT NULL,
	`attendance_date` varchar(16) NOT NULL,
	`marks_json` text NOT NULL,
	`proxy_assignments_json` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `attendance_cloud_records_id` PRIMARY KEY(`id`),
	CONSTRAINT `attendance_cloud_owner_date_class_unique` UNIQUE(`owner_open_id`,`attendance_date`,`class_number`)
);
