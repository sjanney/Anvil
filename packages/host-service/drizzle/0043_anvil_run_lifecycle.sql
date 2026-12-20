CREATE TABLE `anvil_run_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` text NOT NULL,
	`kind` text NOT NULL,
	`created_at` integer NOT NULL,
	`regression` text,
	FOREIGN KEY (`run_id`) REFERENCES `anvil_training_runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `anvil_run_events_run_kind_idx` ON `anvil_run_events` (`run_id`,`kind`);--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `resumed_from_id` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `resume_checkpoint` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `assigned_gpu_ids` text;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `baseline_metric` real;--> statement-breakpoint
ALTER TABLE `anvil_training_runs` ADD `metrics` text;