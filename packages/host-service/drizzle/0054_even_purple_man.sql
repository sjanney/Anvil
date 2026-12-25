CREATE TABLE `anvil_test_sets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`version` integer NOT NULL,
	`scoring` text NOT NULL,
	`max_tokens` integer,
	`examples` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `anvil_test_sets_version_idx` ON `anvil_test_sets` (`name`,`version`);