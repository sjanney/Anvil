CREATE TABLE `anvil_training_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`spec` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	`exit_code` integer,
	`log_tail` text DEFAULT '' NOT NULL,
	`log_truncated` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE INDEX `anvil_training_runs_created_idx` ON `anvil_training_runs` (`created_at`,`id`);