CREATE TABLE `squad_members` (
	`squad_id` integer NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`linked_puuid` text,
	`joined_at` integer NOT NULL,
	PRIMARY KEY(`squad_id`, `user_id`),
	FOREIGN KEY (`squad_id`) REFERENCES `squads`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `squad_members_user_idx` ON `squad_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `squad_players` (
	`squad_id` integer NOT NULL,
	`puuid` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`removed_at` integer,
	`added_at` integer NOT NULL,
	PRIMARY KEY(`squad_id`, `puuid`),
	FOREIGN KEY (`squad_id`) REFERENCES `squads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `squad_players_puuid_idx` ON `squad_players` (`puuid`);--> statement-breakpoint
CREATE TABLE `squads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`owner_user_id` text,
	`invite_token` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `squads_slug_unique` ON `squads` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `squads_invite_token_unique` ON `squads` (`invite_token`);--> statement-breakpoint
ALTER TABLE `sync_jobs` ADD `squad_id` integer;