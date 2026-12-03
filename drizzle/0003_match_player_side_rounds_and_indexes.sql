ALTER TABLE `match_players` ADD `attack_rounds_won` integer;--> statement-breakpoint
ALTER TABLE `match_players` ADD `attack_rounds_played` integer;--> statement-breakpoint
ALTER TABLE `match_players` ADD `defense_rounds_won` integer;--> statement-breakpoint
ALTER TABLE `match_players` ADD `defense_rounds_played` integer;--> statement-breakpoint
CREATE INDEX `match_players_uncomputed_facts_idx` ON `match_players` (`kast_rounds`) WHERE "match_players"."kast_rounds" is null;--> statement-breakpoint
CREATE INDEX `kills_killer_match_idx` ON `kills` (`killer_puuid`,`match_id`);