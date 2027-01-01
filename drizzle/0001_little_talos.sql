CREATE TABLE `draft_transfers` (
	`id` text PRIMARY KEY NOT NULL,
	`sealed` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `draft_transfer_expiry` ON `draft_transfers` (`expires_at`);