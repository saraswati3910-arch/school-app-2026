CREATE TABLE `lms_courses` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `academic_year` varchar(32) NOT NULL,
  `class_level` varchar(16) NOT NULL,
  `subject` varchar(160) NOT NULL,
  `title` varchar(200) NOT NULL,
  `description` text,
  `teacher_email` varchar(320) NOT NULL,
  `status` enum('draft','published','archived') NOT NULL DEFAULT 'draft',
  `created_by_email` varchar(320) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `lms_courses_id` PRIMARY KEY(`id`),
  KEY `lms_course_workspace_level_status_idx` (`workspace_id`,`class_level`,`status`),
  KEY `lms_course_workspace_teacher_idx` (`workspace_id`,`teacher_email`)
);
--> statement-breakpoint
CREATE TABLE `lms_units` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `course_id` int NOT NULL,
  `title` varchar(200) NOT NULL,
  `description` text,
  `sort_order` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `lms_units_id` PRIMARY KEY(`id`),
  KEY `lms_unit_workspace_course_idx` (`workspace_id`,`course_id`,`sort_order`)
);
--> statement-breakpoint
CREATE TABLE `lms_lessons` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `course_id` int NOT NULL,
  `unit_id` int NOT NULL,
  `title` varchar(200) NOT NULL,
  `lesson_type` enum('text','activity','video','link') NOT NULL DEFAULT 'text',
  `body` mediumtext,
  `sort_order` int NOT NULL DEFAULT 0,
  `estimated_minutes` int NOT NULL DEFAULT 10,
  `is_published` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `lms_lessons_id` PRIMARY KEY(`id`),
  KEY `lms_lesson_workspace_course_idx` (`workspace_id`,`course_id`,`sort_order`),
  KEY `lms_lesson_workspace_unit_idx` (`workspace_id`,`unit_id`)
);
--> statement-breakpoint
CREATE TABLE `lms_resources` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `course_id` int NOT NULL,
  `lesson_id` int NOT NULL,
  `resource_type` enum('pdf','image','note','link','video') NOT NULL,
  `title` varchar(200) NOT NULL,
  `storage_key` varchar(512),
  `external_url` varchar(2000),
  `source_provider` enum('youtube','external') NOT NULL DEFAULT 'external',
  `source_publisher` varchar(200),
  `language` varchar(24),
  `topic` varchar(240),
  `review_status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `reviewed_by_email` varchar(320),
  `reviewed_at` timestamp,
  `last_checked_at` timestamp,
  `mime_type` varchar(128),
  `byte_size` int NOT NULL DEFAULT 0,
  `created_by_email` varchar(320) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `lms_resources_id` PRIMARY KEY(`id`),
  KEY `lms_resource_workspace_lesson_idx` (`workspace_id`,`lesson_id`),
  KEY `lms_resource_workspace_course_idx` (`workspace_id`,`course_id`)
);
--> statement-breakpoint
CREATE TABLE `lms_memberships` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `course_id` int NOT NULL,
  `member_type` enum('student','teacher') NOT NULL,
  `member_id` varchar(96) NOT NULL,
  `member_email` varchar(320),
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `lms_memberships_id` PRIMARY KEY(`id`),
  CONSTRAINT `lms_membership_unique_idx` UNIQUE(`workspace_id`,`course_id`,`member_type`,`member_id`),
  KEY `lms_membership_member_idx` (`workspace_id`,`member_type`,`member_id`)
);
--> statement-breakpoint
CREATE TABLE `lms_lesson_progress` (
  `id` int AUTO_INCREMENT NOT NULL,
  `workspace_id` int NOT NULL,
  `lesson_id` int NOT NULL,
  `student_id` varchar(96) NOT NULL,
  `status` enum('not_started','in_progress','completed') NOT NULL DEFAULT 'not_started',
  `completed_at` timestamp,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `lms_lesson_progress_id` PRIMARY KEY(`id`),
  CONSTRAINT `lms_lesson_progress_unique_idx` UNIQUE(`workspace_id`,`lesson_id`,`student_id`),
  KEY `lms_progress_workspace_student_idx` (`workspace_id`,`student_id`)
);
