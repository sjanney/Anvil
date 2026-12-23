CREATE TABLE `anvil_charges` (
	`run_id` text PRIMARY KEY NOT NULL,
	`run_name` text NOT NULL,
	`project_id` text NOT NULL,
	`provider` text NOT NULL,
	`gpu_type` text NOT NULL,
	`started_by` text NOT NULL,
	`started_at` integer NOT NULL,
	`finished_at` integer,
	`usd_per_hour` real NOT NULL,
	`max_minutes` integer NOT NULL,
	`billed_usd` real,
	`remote_id` text
);
