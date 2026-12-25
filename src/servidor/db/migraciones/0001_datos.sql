CREATE TABLE `equipos` (
	`id` text PRIMARY KEY NOT NULL,
	`datos` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ingredientes` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`categoria` text NOT NULL,
	`cuenta_como_verdura` integer NOT NULL,
	`alergenos` text NOT NULL,
	`temp_segura_c` real,
	`kcal` real NOT NULL,
	`proteina` real NOT NULL,
	`carbos` real NOT NULL,
	`grasa` real NOT NULL,
	`fibra` real NOT NULL,
	`pieza_g` real,
	`control` text NOT NULL,
	`fuente` text NOT NULL,
	`fdc_id` integer,
	`verificado` integer NOT NULL,
	`acido` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `recetas` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`rol` text NOT NULL,
	`tecnica` text NOT NULL,
	`proteina` text,
	`obviedad` integer NOT NULL,
	`retirada` integer DEFAULT false NOT NULL,
	`datos` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `recetas_rol` ON `recetas` (`rol`);--> statement-breakpoint
CREATE TABLE `utensilios` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`tengo` integer
);
