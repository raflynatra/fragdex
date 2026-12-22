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
--> statement-breakpoint
-- A person who stops being linked to a player (unlinked, relinked, left, removed, account deleted) takes that player's unused link with
-- them, so a link made before they were linked can't start working again. Triggers, because one of those paths is a foreign-key cascade.
CREATE TRIGGER `player_invites_after_unlink` AFTER UPDATE OF `linked_puuid` ON `squad_members`
WHEN OLD.`linked_puuid` IS NOT NULL AND OLD.`linked_puuid` IS NOT NEW.`linked_puuid`
BEGIN
	DELETE FROM `player_invites` WHERE `squad_id` = OLD.`squad_id` AND `puuid` = OLD.`linked_puuid`;
END;--> statement-breakpoint
CREATE TRIGGER `player_invites_after_member_gone` AFTER DELETE ON `squad_members`
WHEN OLD.`linked_puuid` IS NOT NULL
BEGIN
	DELETE FROM `player_invites` WHERE `squad_id` = OLD.`squad_id` AND `puuid` = OLD.`linked_puuid`;
END;
