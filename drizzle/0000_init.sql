CREATE TABLE `admins` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`password_hash` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `admins_email_unique` ON `admins` (`email`);--> statement-breakpoint
CREATE TABLE `answers` (
	`response_id` text NOT NULL,
	`column_key` text NOT NULL,
	`value` text NOT NULL,
	`rating` real,
	PRIMARY KEY(`response_id`, `column_key`),
	FOREIGN KEY (`response_id`) REFERENCES `responses`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `batches` (
	`key` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`listed` integer DEFAULT false NOT NULL,
	`open` integer DEFAULT true NOT NULL,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `form_versions` (
	`version` integer PRIMARY KEY NOT NULL,
	`config` text NOT NULL,
	`saved_at` integer NOT NULL,
	`saved_by` text
);
--> statement-breakpoint
CREATE TABLE `login_attempts` (
	`email` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`until` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `responses` (
	`id` text PRIMARY KEY NOT NULL,
	`batch_key` text NOT NULL,
	`level_id` text NOT NULL,
	`level_name` text NOT NULL,
	`form_version` integer NOT NULL,
	`feedback_date` text NOT NULL,
	`submitted_at` integer NOT NULL,
	FOREIGN KEY (`batch_key`) REFERENCES `batches`(`key`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `responses_batch` ON `responses` (`batch_key`,`submitted_at`);--> statement-breakpoint
CREATE INDEX `responses_submitted` ON `responses` (`submitted_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`admin_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`admin_id`) REFERENCES `admins`(`id`) ON UPDATE no action ON DELETE cascade
);
