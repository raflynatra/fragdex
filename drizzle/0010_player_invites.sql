CREATE TABLE `player_invites` (
	`squad_id` integer NOT NULL,
	`puuid` text NOT NULL,
	`token` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`squad_id`, `puuid`),
	FOREIGN KEY (`squad_id`) REFERENCES `squads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `player_invites_token_unique` ON `player_invites` (`token`);