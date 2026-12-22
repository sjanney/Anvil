CREATE TABLE `anvil_run_proposals` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`workspace_id` text,
	`spec` text NOT NULL,
	`created_at` integer NOT NULL,
	`status` text NOT NULL
);
