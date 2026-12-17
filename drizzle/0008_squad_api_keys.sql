CREATE TABLE `squad_api_keys` (
	`squad_id` integer PRIMARY KEY NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`auth_tag` text NOT NULL,
	`last4` text NOT NULL,
	`status` text DEFAULT 'checking' NOT NULL,
	`last_error` text,
	`checked_at` integer,
	FOREIGN KEY (`squad_id`) REFERENCES `squads`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `sync_jobs` ADD `key_squad_id` integer;