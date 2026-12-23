CREATE TABLE `anvil_machines` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`target` text NOT NULL,
	`interpreter` text NOT NULL,
	`created_at` integer NOT NULL,
	`last_check` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `anvil_machines_target_unique` ON `anvil_machines` (`target`);--> statement-breakpoint
ALTER TABLE `anvil_run_proposals` ADD `place` text;--> statement-breakpoint
ALTER TABLE `anvil_run_proposals` ADD `usd_per_hour` real;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `place` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `remote_id` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `started_by` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `usd_per_hour` real;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `billed_usd` real;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `contact_lost_at` integer;--> statement-breakpoint
ALTER TABLE `host_settings` ADD `spending_limits` text;