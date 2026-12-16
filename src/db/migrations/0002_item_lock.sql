CREATE TABLE `item_unlocks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`item_id` integer NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `item_unlocks_token_hash_unique` ON `item_unlocks` (`token_hash`);--> statement-breakpoint
CREATE INDEX `item_unlocks_item_idx` ON `item_unlocks` (`item_id`);--> statement-breakpoint
ALTER TABLE `items` ADD `password_hash` text;