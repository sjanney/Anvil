CREATE TABLE `anvil_agent_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`recipient` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE `anvil_experiments` ADD `baseline_run_id` text;--> statement-breakpoint
ALTER TABLE `anvil_run_proposals` ADD `experiment_id` text;--> statement-breakpoint
ALTER TABLE `anvil_run_proposals` ADD `hypothesis` text;