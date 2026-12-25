# Cómo empezar

## Preparación
1. Descomprime la carpeta, ábrela en VS Code y crea el repositorio: `git init && git add . && git commit -m "Plan inicial"`. Súbelo a un repositorio **privado** de GitHub.
2. Saca una llave gratis en https://fdc.nal.usda.gov/api-key-signup y copia `.env.example` como `.env` y pégala en `USDA_API_KEY`. `.env` ya está excluido de Git.
3. Abre Claude Code en esa carpeta. Lee `CLAUDE.md` solo.

## Qué hay aquí
| Archivo | Para qué |
|---|---|
| `CLAUDE.md` | Reglas que Claude Code sigue siempre |
| `docs/PLAN.md` | El plan completo |
| `docs/META.md` | Tu meta de peso, con números |
| `docs/COCINA.md` | Tu equipo, seguridad, lonchera y consejos |
| `datos/` | 44 ingredientes, tu equipo, tu perfil y 15 recetas |
| `.claude/skills/nueva-receta/` | Comando para crear más recetas |

`datos/perfil.json` y `docs/META.md` tienen tus datos corporales y están excluidos de Git. Copia `perfil.json` aparte al servidor o captura esos datos en Ajustes.

## Desarrollo
`npm ci --ignore-scripts` y luego `npm run dev`: la app queda en http://localhost:5173.

## Desplegar en el servidor
```bash
cp .env.example .env
mkdir -p data                      # debe ser del usuario con uid 1000
cp datos/perfil.json data/         # cópialo aparte: no viaja por Git
docker compose up -d --build
sudo tailscale serve --bg 3080
tailscale serve status             # muestra la URL https://….ts.net
```
Si `id -u` no da 1000: `sudo chown -R 1000:1000 data`.

En el iPhone (iOS 16.4 o posterior), con Tailscale activo: abre la URL en Safari, Compartir, **Agregar a pantalla de inicio**. Abre Sazón desde ese ícono, elige una receta, toca **Activar avisos** y manda uno de prueba con la pantalla bloqueada.

Las llaves de los avisos se crean solas y viven en la base de datos. Si restauras una base de otro servidor, activa los avisos otra vez.

## Prompts, uno por fase
Usa el modo plan, revisa lo que propone y luego deja que lo haga. Empieza una sesión nueva en cada fase.

**Fase 0**
> Lee CLAUDE.md y docs/PLAN.md. Haz solo la fase 0. Propón primero los archivos y versiones. Al final dame los comandos exactos para desplegar en mi servidor.

**Fase 1**
> Haz la fase 1. Deduce los esquemas Zod de datos/. Prueba nutricion.ts con las 15 recetas y planificar.ts con las 8 combinaciones de la sección 4.4. Luego corre verificar-usda y muéstrame las diferencias antes de guardar nada.

**Fase 2**
> Haz la fase 2. Es para iPhone: incluye los avisos push y pruébalos con la pantalla bloqueada.

**Fase 3**
> Haz la fase 3. La captura rápida debe entender "2 pechugas, 1 kg de papa, poco comino" sin usar IA.

**Fase 4**
> Haz la fase 4. Sigue el tono de la sección 5: sin rojo, sin rachas y sin compensar.

**Fase 5**
> Haz la fase 5. Escribe primero las pruebas del motor y después el código. Incluye el motivo de cada sugerencia.

**Fase 6**
> Haz la fase 6 con las reglas de lonchera de docs/COCINA.md.

**Fase 7**
> /nueva-receta 6 desayunos sin huevo, de menos de 20 minutos

**Al cerrar cada fase**
> Revisa los criterios de aceptación de esta fase uno por uno y dime cuáles se cumplen, con evidencia. Después haz commit.
