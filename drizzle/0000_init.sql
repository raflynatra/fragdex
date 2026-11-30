CREATE TABLE `content` (
	`kind` text NOT NULL,
	`id` text NOT NULL,
	`name` text,
	`icon_url` text,
	`image_url` text,
	`extra` text,
	`game_version` text,
	PRIMARY KEY(`kind`, `id`)
);
--> statement-breakpoint
CREATE TABLE `kills` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`match_id` text NOT NULL,
	`round_no` integer NOT NULL,
	`time_ms` integer NOT NULL,
	`killer_puuid` text,
	`victim_puuid` text,
	`weapon_id` text,
	`weapon_name` text,
	`weapon_type` text,
	`distance_cm` integer,
	`assistant_puuids` text,
	FOREIGN KEY (`match_id`) REFERENCES `matches`(`match_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `kills_match_round_time_idx` ON `kills` (`match_id`,`round_no`,`time_ms`);--> statement-breakpoint
CREATE TABLE `match_players` (
	`match_id` text NOT NULL,
	`puuid` text NOT NULL,
	`riot_id` text NOT NULL,
	`team_id` text NOT NULL,
	`party_id` text,
	`agent_id` text,
	`tier_id` integer,
	`score` integer NOT NULL,
	`kills` integer NOT NULL,
	`deaths` integer NOT NULL,
	`assists` integer NOT NULL,
	`headshots` integer NOT NULL,
	`bodyshots` integer NOT NULL,
	`legshots` integer NOT NULL,
	`damage_dealt` integer NOT NULL,
	`damage_received` integer NOT NULL,
	`afk_rounds` integer,
	`performance_score` real,
	PRIMARY KEY(`match_id`, `puuid`),
	FOREIGN KEY (`match_id`) REFERENCES `matches`(`match_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `match_players_puuid_match_idx` ON `match_players` (`puuid`,`match_id`);--> statement-breakpoint
CREATE INDEX `match_players_match_party_idx` ON `match_players` (`match_id`,`party_id`);--> statement-breakpoint
CREATE TABLE `match_teams` (
	`match_id` text NOT NULL,
	`team_id` text NOT NULL,
	`rounds_won` integer NOT NULL,
	`rounds_lost` integer NOT NULL,
	`won` integer NOT NULL,
	`mvp_puuid` text,
	PRIMARY KEY(`match_id`, `team_id`),
	FOREIGN KEY (`match_id`) REFERENCES `matches`(`match_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `matches` (
	`match_id` text PRIMARY KEY NOT NULL,
	`queue_id` text NOT NULL,
	`mode_type` text,
	`season_id` text,
	`map_id` text,
	`game_version` text,
	`started_at` integer NOT NULL,
	`length_ms` integer,
	`rounds_played` integer NOT NULL,
	`ended_by_surrender` integer DEFAULT false NOT NULL,
	`is_remake` integer DEFAULT false NOT NULL,
	`is_custom` integer DEFAULT false NOT NULL,
	`mvp_puuid` text
);
--> statement-breakpoint
CREATE INDEX `matches_queue_season_started_idx` ON `matches` (`queue_id`,`season_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `mmr_history` (
	`puuid` text NOT NULL,
	`match_id` text NOT NULL,
	`rr` integer,
	`rr_change` integer,
	`rr_before` integer,
	`elo` integer,
	`tier_id` integer,
	`tier_before_id` integer,
	`season_id` text,
	`date` integer NOT NULL,
	`is_placement` integer DEFAULT false NOT NULL,
	PRIMARY KEY(`puuid`, `match_id`),
	FOREIGN KEY (`puuid`) REFERENCES `players`(`puuid`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `mmr_history_puuid_date_idx` ON `mmr_history` (`puuid`,`date`);--> statement-breakpoint
CREATE TABLE `player_aliases` (
	`riot_id` text PRIMARY KEY NOT NULL,
	`puuid` text NOT NULL,
	`last_seen_at` integer NOT NULL,
	FOREIGN KEY (`puuid`) REFERENCES `players`(`puuid`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `players` (
	`puuid` text PRIMARY KEY NOT NULL,
	`riot_id` text NOT NULL,
	`region` text NOT NULL,
	`is_admin` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`removed_at` integer,
	`backfill_cursor` integer,
	`backfill_done_at` integer
);
--> statement-breakpoint
CREATE TABLE `raw_matches` (
	`match_id` text PRIMARY KEY NOT NULL,
	`api_version` text NOT NULL,
	`fetched_at` integer NOT NULL,
	`json_gzip` blob NOT NULL
);
--> statement-breakpoint
CREATE TABLE `round_economy` (
	`match_id` text NOT NULL,
	`round_no` integer NOT NULL,
	`puuid` text NOT NULL,
	`loadout_value` integer,
	`remaining` integer,
	`weapon_id` text,
	`armor_id` text,
	PRIMARY KEY(`match_id`, `round_no`, `puuid`),
	FOREIGN KEY (`match_id`) REFERENCES `matches`(`match_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `rounds` (
	`match_id` text NOT NULL,
	`round_no` integer NOT NULL,
	`result` text,
	`winning_team` text,
	`ceremony` text,
	`ceremony_puuid` text,
	`first_blood_puuid` text,
	`plant_site` text,
	`planter_puuid` text,
	`plant_ms` integer,
	`defuser_puuid` text,
	`defuse_ms` integer,
	PRIMARY KEY(`match_id`, `round_no`),
	FOREIGN KEY (`match_id`) REFERENCES `matches`(`match_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sync_jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`puuid` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`progress` text,
	`error` text,
	`created_at` integer NOT NULL,
	`finished_at` integer
);
--> statement-breakpoint
CREATE INDEX `sync_jobs_status_created_idx` ON `sync_jobs` (`status`,`created_at`);