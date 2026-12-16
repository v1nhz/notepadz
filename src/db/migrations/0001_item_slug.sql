ALTER TABLE `items` ADD `slug` text;--> statement-breakpoint
-- Backfill: 7 ký tự hex ngẫu nhiên cho item cũ
UPDATE `items` SET `slug` = substr(lower(hex(randomblob(4))), 1, 7) WHERE `slug` IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `items_slug_unique` ON `items` (`slug`);
