CREATE TABLE `historial_recetas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sesion_id` text NOT NULL,
	`receta_id` text NOT NULL,
	`fecha` text NOT NULL,
	`porciones` integer NOT NULL,
	`calificacion` integer NOT NULL,
	`nota` text NOT NULL,
	`minutos_reales` text NOT NULL,
	FOREIGN KEY (`sesion_id`) REFERENCES `sesion_cocina`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `historial_sesion_receta` ON `historial_recetas` (`sesion_id`,`receta_id`);--> statement-breakpoint
CREATE INDEX `historial_receta` ON `historial_recetas` (`receta_id`);--> statement-breakpoint
CREATE TABLE `sesion_cocina` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`creada` integer NOT NULL,
	`servida_el` integer,
	`datos` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `suscripciones_push` (
	`endpoint` text PRIMARY KEY NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL
);
