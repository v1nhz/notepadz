ALTER TABLE `items` ADD `is_public` integer DEFAULT true NOT NULL;--> statement-breakpoint
-- Giữ nguyên hành vi cũ: item thuộc tài khoản là private, item Guest là public
UPDATE `items` SET `is_public` = false WHERE `user_id` IS NOT NULL;
