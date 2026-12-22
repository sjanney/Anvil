CREATE TABLE `anvil_experiments` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`workspace_id` text,
	`goal` text NOT NULL,
	`metric` text NOT NULL,
	`direction` text NOT NULL,
	`target` real,
	`max_runs` integer NOT NULL,
	`max_minutes` integer NOT NULL,
	`status` text NOT NULL,
	`conclusion` text,
	`created_at` integer NOT NULL,
	`finished_at` integer
);
--> statement-breakpoint
ALTER TABLE `anvil_run_proposals` ADD `notify` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `stop_reason` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `active_ms` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `parent_run_id` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `experiment_id` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `hypothesis` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `conclusion` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `notify` text;--> statement-breakpoint
CREATE INDEX `anvil_training_runs_experiment_idx` ON `anvil_training_runs` (`experiment_id`);--> statement-breakpoint
ALTER TABLE `host_settings` ADD `training_limits` text;