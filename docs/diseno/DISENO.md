# Diseño de Sazón por pestañas

Referencia visual para `src/cliente`. Es un prototipo, no código de producción: sus datos están escritos a mano.

## Cómo leer esta carpeta
- `capturas/`: cómo debe verse cada pantalla (`escritorio-*` e `iphone-*`). Son miniaturas; para medidas y colores exactos, usa `fuentes/`.
- `fuentes/`: el HTML de cada pantalla. No se abre solo en un navegador (usa plantillas propias: `{{ }}`, `sc-for`, `sc-if`). Léelo como texto: estilos en línea y la lógica en la clase al final. No copies su formato; escribe componentes React.
- Si el diseño choca con `CLAUDE.md`, `docs/PLAN.md` o `docs/COCINA.md`, mandan esos documentos.

| Pestaña | Escritorio | iPhone |
|---|---|---|
| Recetario | Recetario.dc.html | MRecetario.dc.html |
| Armar comida | Main.dc.html | MArmar.dc.html |
| Línea de tiempo | LineaTiempo.dc.html | MLinea.dc.html |
| Modo cocina | ModoCocina.dc.html | MCocina.dc.html |
| Historial y ajustes | Historial.dc.html | MHistorial.dc.html |

## Estilo
- Fuente Figtree, servida desde la propia app (sin Google Fonts).
- Fondo `#f1f4f5`, papel `#ffffff`, borde `#dbe1e4`, texto `#18222b`, texto tenue `#52606a`.
- Acento (botones, pestaña activa): `#1f7a54`.
- Color por equipo, igual en todas las pantallas: sartén azul `#40668a` (oscuro `#1f3d5a`), arrocera naranja `#eda550`, manos verde `#2c7f5c`.
- Radios: tarjetas 14 px, botones y campos 10 px. Botones táctiles de 44 px como mínimo.
- El diseño solo trae tema claro. La app ya tiene claro y oscuro con `light-dark()`: conserva ambos y deriva las variantes oscuras.

## Navegación
- Escritorio: encabezado con las cinco pestañas arriba.
- iPhone: barra inferior (Recetas, Armar, Tiempo, Cocina, Historial), respetando `env(safe-area-inset-bottom)`.
- En iPhone, Modo cocina no muestra la barra de pestañas.
- La comida elegida se comparte entre Armar, Línea de tiempo y Cocina.
- Si hay una comida en curso, al reabrir se vuelve a Modo cocina, como hoy. Sin comida en curso o elegida, Tiempo y Cocina muestran un estado vacío que lleva a Armar.

## Lo que el diseño no dibuja y se conserva
- Porciones, lista de ingredientes con gramos, "Antes de empezar" y utensilios.
- Aviso de yema suave y todas las reglas de seguridad.
- Activar avisos, pantalla de Calificar, "Ver otras" y la marca de "valores estimados".
- El diseño muestra 15 recetas y 4 platos fuertes; la app tiene más. Las listas salen de la API y deben funcionar con todas.

## Lo que hoy no tiene datos
Nunca muestres datos de ejemplo como reales. Si un bloque no tiene datos, ocúltalo.

| Bloque | Qué hace falta |
|---|---|
| "Planeado hoy" y "Plan del día" | Fase 4 (Registro) |
| Peso y gráfica de la semana | Fase 4 |
| "Lo que cocinaste" | La tabla `historial_recetas` ya existe; falta una ruta para leerla |
| Editar metas y utensilios | Rutas sobre `ajustes` y `utensilios` |
| Sugerencia de precalentado | Calcularla con `minutosReales`; con pocas comidas no se muestra |
| Hora de servir | El planificador hoy parte de "ahora"; falta calcular a qué hora empezar |
| Ajuste de gramos | La sesión ya lleva la receta completa; las kcal deben salir de `motor/nutricion.ts` |
