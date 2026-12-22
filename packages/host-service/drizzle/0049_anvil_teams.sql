CREATE TABLE `anvil_team_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`team_id` text NOT NULL,
	`position` integer NOT NULL,
	`key` text NOT NULL,
	`title` text NOT NULL,
	`instructions` text NOT NULL,
	`depends_on` text NOT NULL,
	`place` text NOT NULL,
	`agent` text NOT NULL,
	`model` text,
	`effort` text,
	`status` text NOT NULL,
	`workspace_id` text,
	`branch` text,
	`terminal_id` text,
	`chat_session_id` text,
	`agent_session_id` text,
	`follow_up` text,
	`report` text,
	`reason` text,
	`reminded_at` integer,
	`lead_told_idle` integer DEFAULT false NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	FOREIGN KEY (`team_id`) REFERENCES `anvil_teams`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `anvil_team_tasks_team_idx` ON `anvil_team_tasks` (`team_id`);--> statement-breakpoint
CREATE TABLE `anvil_teams` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`workspace_id` text,
	`name` text NOT NULL,
	`goal` text NOT NULL,
	`max_workers` integer NOT NULL,
	`status` text NOT NULL,
	`conclusion` text,
	`lead` text,
	`created_at` integer NOT NULL,
	`finished_at` integer
);
