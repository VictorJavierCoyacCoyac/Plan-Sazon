# Sazón: app personal de cocina

App web para **una sola persona**. Sugiere qué cocinar con lo que hay en la despensa, coordina la sartén y la arrocera al mismo tiempo, y lleva las calorías. Corre en un servidor privado con Docker y se usa desde el celular por Tailscale.

## Lee antes de trabajar
- `docs/PLAN.md`: qué se construye, modelo de datos, algoritmos y fases. Es la fuente de verdad.
- `docs/COCINA.md`: equipo real del usuario, niveles de potencia, seguridad de alimentos y reglas de consejos.
- `datos/`: ingredientes, equipos y recetas semilla. Su forma define los esquemas.

## Stack
TypeScript estricto en todo. React + Vite (PWA) en el cliente, Hono en Node en el servidor, SQLite con Drizzle, Zod para validar, Vitest para probar. Un solo contenedor. No agregues otra base de datos, otro servicio ni un framework con SSR.

## Reglas que no se rompen
1. **Las calorías se calculan, nunca se escriben a mano.** Salen de gramos por valores de `ingredientes`. Ninguna receta guarda kcal.
2. **El motor es determinista.** `src/motor/` son funciones puras, sin red, sin base de datos y sin `Date.now()`; la hora entra como parámetro.
3. **Lo que no se tiene no se sugiere como cocinable.** Una receta a la que le falta algo obligatorio va en "Te falta 1 cosa".
4. **Nunca superes** `presupuesto_watts_simultaneo` ni pongas dos pasos `manos` en el mismo minuto.
5. **Un bloque de sartén no se parte.** Sus pasos van seguidos.
6. **Las reglas de seguridad de `docs/COCINA.md` no se ocultan ni se desactivan** desde la interfaz.
7. Las recetas con `obviedad >= 4` no se sugieren. Se pueden registrar a mano.
8. Datos sin confirmar (`verificado: false`, `confirmado: false`) se muestran como tales.

9. `datos/perfil.json` y `docs/META.md` contienen datos de salud: no van a Git, a registros ni a servicios externos.

## Forma de trabajar
- Una fase de `docs/PLAN.md` a la vez. Al terminar, corre las pruebas, revisa los criterios de aceptación y detente.
- Interfaz, datos y nombres de dominio en español de México. Términos técnicos comunes en inglés están bien.
- Verifica la versión estable de cada dependencia antes de instalarla.
- Migraciones con Drizzle. Nunca borres `data/` ni la base de producción.
- No subas `.env`, llaves ni `data/` a Git.

## Comandos (créalos en la fase 0)
`npm run dev` · `npm test` · `npm run lint` · `npm run build` · `npm run validar` (recetas e ingredientes) · `npm run importar` (datos → base) · `npm run verificar-usda` · `npm run respaldar`
