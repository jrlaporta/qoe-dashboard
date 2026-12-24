CREATE TABLE `qoe_imports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`referenceMonth` varchar(7) NOT NULL,
	`sourceFilename` varchar(255) NOT NULL,
	`importedBy` int,
	`rowsProcessed` int NOT NULL DEFAULT 0,
	`daysProcessed` int NOT NULL DEFAULT 0,
	`status` enum('processed','failed') NOT NULL DEFAULT 'processed',
	`errorMessage` text,
	`importedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `qoe_imports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `qoe_scores` (
	`id` int AUTO_INCREMENT NOT NULL,
	`dayKey` varchar(10) NOT NULL,
	`dayOfMonth` int NOT NULL,
	`city` varchar(140) NOT NULL,
	`port` varchar(140) NOT NULL,
	`score` double NOT NULL,
	`sourceImportId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `qoe_scores_id` PRIMARY KEY(`id`),
	CONSTRAINT `qoe_scores_day_city_port_unique` UNIQUE(`dayKey`,`city`,`port`)
);
--> statement-breakpoint
CREATE INDEX `qoe_imports_month_imported_idx` ON `qoe_imports` (`referenceMonth`,`importedAt`);--> statement-breakpoint
CREATE INDEX `qoe_scores_day_idx` ON `qoe_scores` (`dayKey`);--> statement-breakpoint
CREATE INDEX `qoe_scores_city_idx` ON `qoe_scores` (`city`);