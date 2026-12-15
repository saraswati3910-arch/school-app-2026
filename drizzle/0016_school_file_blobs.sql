CREATE TABLE `school_file_blobs` (
  `id` int AUTO_INCREMENT NOT NULL,
  `storage_key` varchar(512) NOT NULL,
  `content_base64` mediumtext NOT NULL,
  `content_type` varchar(128) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `school_file_blobs_id` PRIMARY KEY(`id`),
  CONSTRAINT `school_file_blob_key_unique` UNIQUE(`storage_key`)
);
--> statement-breakpoint
CREATE TABLE `mobile_oauth_codes` (
  `id` int AUTO_INCREMENT NOT NULL,
  `code_hash` varchar(64) NOT NULL,
  `session_token` mediumtext NOT NULL,
  `user_json` mediumtext NOT NULL,
  `expires_at` timestamp NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `mobile_oauth_codes_id` PRIMARY KEY(`id`),
  CONSTRAINT `mobile_oauth_code_hash_unique` UNIQUE(`code_hash`)
);
--> statement-breakpoint
CREATE INDEX `mobile_oauth_code_expiry_index` ON `mobile_oauth_codes` (`expires_at`);
