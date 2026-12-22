-- One person per player: among double links the earliest-joined person keeps theirs (equal join times: lowest user id).
UPDATE `squad_members` SET `linked_puuid` = NULL WHERE `linked_puuid` IS NOT NULL AND EXISTS (
	SELECT 1 FROM `squad_members` AS `earlier` WHERE `earlier`.`squad_id` = `squad_members`.`squad_id` AND `earlier`.`linked_puuid` = `squad_members`.`linked_puuid`
	AND (`earlier`.`joined_at`, `earlier`.`user_id`) < (`squad_members`.`joined_at`, `squad_members`.`user_id`)
);--> statement-breakpoint
CREATE UNIQUE INDEX `squad_members_linked_player_idx` ON `squad_members` (`squad_id`,`linked_puuid`);
