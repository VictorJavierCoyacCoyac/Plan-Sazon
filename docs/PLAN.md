# Plan de Sazón

"Sazón" es un nombre provisional.

## 1. Qué debe lograr

1. Decirte qué cocinar **con lo que tienes**, sin caer en lo de siempre.
2. Armar la comida completa: fuerte en la sartén **mientras** la arrocera hace el resto.
3. Guiarte minuto a minuto, con consejos en el momento en que sirven.
4. Mantenerte entre **2,200 y 2,400 kcal** con suficiente proteína.
5. Preparar y guardar bien la comida que llevas al trabajo.

**Fuera de alcance:** varios usuarios, red social, recetas públicas, app en tiendas, control por hardware de la parrilla.

**Por qué hacerla y no instalar Mealie o Tandoor:** las dos son buenas para guardar recetas y planear la semana. No encontré que coordinen dos equipos con límite de corriente y de manos, que es el centro de esta idea. Si algún día solo quieres un recetario, Mealie es el plan B.

## 2. Arquitectura

```
Celular (PWA) ──HTTPS por Tailscale──> tailscale serve ──> 127.0.0.1:3080
                                                              │
                                              contenedor "sazon" (Node)
                                              ├─ sirve la PWA ya compilada
                                              ├─ API /api/* (Hono)
                                              └─ /data/sazon.db (SQLite)
                                                      │
                                              respaldo diario → /data/respaldos
```

| Decisión | Motivo |
|---|---|
| SQLite y no PostgreSQL | Un usuario, un archivo, un respaldo trivial. Drizzle deja la puerta abierta a cambiar |
| Vite + Hono y no Next.js | No hace falta SSR. Menos piezas y menos parches de seguridad que atender |
| PWA | Se instala desde el navegador. Requiere HTTPS, que da `tailscale serve` |
| Sin IA en ejecución | El motor son reglas: gratis, rápido y predecible. La IA sirve para **crear recetas**, desde Claude Code |
| Recetas en JSON dentro de Git | Tienen historial, se revisan y se validan antes de entrar |

Node: la LTS vigente (26 al escribir esto). Si `better-sqlite3` no tiene binario para ella, usar la LTS anterior.

### Estructura
```
src/
  motor/        filtrar.ts  puntuar.ts  combinar.ts  planificar.ts  consejos.ts  nutricion.ts
  servidor/     index.ts  rutas/  db/esquema.ts  db/migraciones/
  cliente/      pantallas/  componentes/  estado/
  compartido/   esquemas.ts   (Zod; los tipos salen de aquí)
scripts/        importar.ts  validar.ts  verificar-usda.ts  respaldar.ts
datos/          ingredientes.json  equipos.json  recetas/*.json
pruebas/
Dockerfile  compose.yml  .env.example
```

## 3. Modelo de datos

| Tabla | Campos principales |
|---|---|
| `ingredientes` | id, nombre, categoria, cuenta_como_verdura, alergenos, kcal, proteina, carbos, grasa, fibra (por 100 g), pieza_g, control, fuente, fdc_id, verificado |
| `productos` | codigo_barras, nombre, marca, valores por 100 g, ingrediente_id, origen |
| `despensa` | ingrediente_id, gramos **o** nivel (`hay`, `poco`, `no_hay`), ubicacion, caduca_el, abierto_el |
| `equipos`, `utensilios` | lo de `equipos.json`, editable |
| `recetas` | id, metadatos indexados, `retirada` (ya no está en Git) y el JSON completo |
| `preferencias_receta` | receta_id, ingrediente_id, accion (`quitar`, `cambiar`), sustituto_id |
| `historial_recetas` | receta_id, fecha, calificacion 1-5, nota, minutos_reales por paso |
| `plan` | fecha, momento, receta_ids, porciones, gramos ajustados, estado |
| `registro` | fecha, momento, descripcion, receta_id o producto, gramos, kcal y macros **congelados al registrar** |
| `lonches` | receta_id, cocinado_el, comer_antes_de, porciones, lugar (`refri`, `congelador`), estado |
| `pesos` | fecha, kg |
| `ajustes` | metas, reparto, exclusiones, horarios, watts |
| `sesion_cocina` | platos, hora en que empezó cada bloque, segundos reales de cada paso, revisión |
| `suscripciones_push` | endpoint y llaves de cada teléfono que acepta avisos |

**Dos formas de controlar la despensa.** Pesar el comino es inviable. Proteínas, cereales y verduras van en gramos o piezas. Especias, aceites y condimentos van por nivel. Está en el campo `control` de cada ingrediente.

**Peso en crudo.** Todo se calcula en crudo. Al cocinar varias porciones se pesa el total ya cocido y se reparte por fracción. Cuenta todo el aceite que entra a la sartén.

### Receta
Usa `datos/recetas/bistec-mojo-ajo.json` como referencia para escribir el esquema Zod.

- `rol`: `fuerte`, `complemento` o `completo`.
- `bloques[]`: cada uno usa un recurso (`sarten`, `arrocera` o `ninguno`), tiene `depende_de` y `tolerancia_min`, que es cuánto puede esperar terminado antes de servirse o de seguir.
- `pasos[]`: `min`, `watts` y `atencion`:
  - `manos`: te ocupa por completo.
  - `cerca`: estás en la cocina, pero puedes hacer otra cosa con las manos.
  - `libre`: puedes irte.
- `ingredientes[].paso`: paso en el que el ingrediente toca el calor. `null` significa al servir, en el plato. Con esto y los `watts` del paso se evalúan las reglas de consejos y la de ácidos (`acido: true` en `ingredientes`).
- `ingredientes[].ajustable: [min, max]`: gramos que el motor puede mover para cuadrar calorías. También lo llevan los fuertes (carne y aceite); sin eso, varias parejas no bajan a la meta.
- `bloques[].tanda: { porciones, repetir }`: lo que cabe por tanda en la sartén y los pasos que se repiten. Con más porciones, el planificador repite esos pasos seguidos, sin volver a precalentar.
- Un ingrediente puede aparecer dos veces si entra en pasos distintos (el agua del tamagoyaki). Para despensa y nutrición se suman.

## 4. El motor

### 4.1 Filtrar
Una receta es **cocinable** si cumple todo:
- Hay cada ingrediente no opcional: gramos suficientes, o nivel distinto de `no_hay`.
- Cabe en la sartén y en la arrocera para las porciones pedidas.
- Tienes los utensilios de `requiere`. Con `tengo: false` se descarta; con `null`, la app pregunta una vez.
- Respeta exclusiones, el tiempo disponible y la regla de ácidos del curado.
- `obviedad <= 3`.

**Gustos por receta.** No hay lista general de alimentos prohibidos. En cada receta puedes quitar o cambiar un ingrediente ("este sin cebolla"), y la app lo recuerda **solo para esa receta** en `preferencias_receta`, con las calorías recalculadas. Si quitas el mismo ingrediente en 3 recetas, pregunta si quieres evitarlo siempre.

**Sobras.** Si hay arroz cocido vigente en `lonches`, puede reemplazar el bloque de arrocera. Así un desayuno con arroz baja a lo que tarda la sartén.

Con un solo faltante pasa a **"Te falta 1 cosa"**, con botón para agregarlo a la lista del súper. Con una sustitución válida cuenta como cocinable y se avisa.

### 4.2 Puntuar (0 a 100)

| Criterio | Peso | Cálculo |
|---|---|---|
| Aprovecha lo que caduca | 30 | Más alto si usa algo que vence en 3 días o menos |
| Novedad | 25 | 0 si la hiciste en 7 días; se penaliza repetir técnica + proteína en 3 días |
| Cuadra en calorías | 20 | Distancia a lo que te queda para ese momento |
| Proteína | 15 | Gramos por kcal |
| Tiempo | 10 | Contra los minutos disponibles |

Suma o resta hasta 10 por tu calificación anterior. Los empates se rompen con una semilla fija por fecha, para que recargar no cambie el resultado.

Se muestran **3 opciones con técnicas distintas**, y cada una dice por qué salió: "Usa la espinaca que vence mañana".

### 4.3 Combinar
Para cada `fuerte`, buscar complementos de arrocera que:
1. Tengan en `sabor` algo de su `combina_sabor`.
2. No repitan el sabor dominante (el primero de la lista `sabor`), salvo `neutro`.
3. Con las porciones ajustables, dejen la comida a ±50 kcal de la meta del momento.
4. Aporten verdura si el fuerte no trae (`cuenta_como_verdura`; ajo, hierbas y papa no cuentan). Si no se puede, sugerir una cruda.

Si la arrocera lleva un `completo` (sopa, estofado), no se fuerza un fuerte. Si queda más de 50 kcal abajo de la meta del momento, primero se mueve lo `ajustable` y luego se sugiere una guarnición o pasar la diferencia a la colación. Si eliges solo un fuerte, la app muestra: "Puedes cocinar X en tu arrocera mientras tanto".

### 4.4 Planificar: los dos equipos a la vez
Se planea **hacia atrás** desde la hora de servir, en minutos enteros.

```
ocupado: manos[minuto], watts[minuto], recurso[equipo][minuto]
pendientes = todos los bloques de las recetas elegidas

mientras haya pendientes:
  listos = bloques cuyos sucesores ya están colocados
  b = el primero de listos según:
        1) los que usan equipo antes que los de recurso "ninguno"
        2) menor tolerancia_min
        3) mayor duración
  fin = inicio más temprano de sus sucesores (o la hora de servir)
  mientras b choque en [fin - duración, fin]:   # manos, watts o equipo
      fin = fin - 1
  si espera > tolerancia_min: marcar advertencia
  colocar b
```

Choque significa: dos pasos `manos` en el mismo minuto, watts por encima de 1440, o el mismo equipo ocupado. Los bloques son rígidos. Si queda alguna advertencia, probar otro orden de bloques; si persiste, descartar la combinación.

**Resultados esperados.** Ya se calcularon con las recetas semilla. Úsalos como pruebas **solo del planificador**: las dos parejas con pasta no necesariamente pasan las reglas de 4.3 (tortitas y pasta repiten sabor dominante).

| Combinación | Total | En secuencia | Pico |
|---|---|---|---|
| bistec-mojo-ajo + arroz-blanco-ajo | 35 min | 55 min | 1100 W |
| pollo-costra-comino + arroz-lentejas-cebolla | 45 min | 70 min | 1100 W |
| tortitas-atun-avena + pasta-espinaca-parmesano | 30 min | 42 min | 1100 W |
| bistec-mojo-ajo + pasta-espinaca-parmesano | 27 min | 41 min | 1400 W |
| huevos-rotos-papa | 37 min | 37 min | 600 W |
| estofado-res-papa | 92 min | 92 min | 900 W |
| omelette-souffle-arroz | 33 min | 49 min | 1100 W |
| tamagoyaki-arroz | 33 min | 49 min | 1100 W |

Detalle de la primera:

| Minuto | Arrocera | Tú y la sartén |
|---|---|---|
| 0 | Enjuagar, cargar y presionar Cook | |
| 3 | Cocinando, 500 W | Libre |
| 15 | | Secar carne y laminar ajo |
| 21 | | Precalentar: 600 W |
| 23 | | Bajar a 300 W, prueba de gotas |
| 25 | Pasa a Warm | Sellar lado A, 900 W |
| 28 | | Voltear |
| 30 | | 300 W: mantequilla, ajo y romero |
| 32 | | Reposo; limón y cilantro en el plato |
| 35 | **Servir** | **Servir** |

### 4.5 Recalcular en vivo
Si un paso se alarga, "+1 min" recorre los siguientes. Un paso de sartén ya encendido nunca se pausa. Al terminar se pregunta si los tiempos quedaron bien; después de 3 registros, la app propone cambiar el tiempo del paso.

**Cómo quedó.** Cada bloque empieza cuando lo tocas; desde ahí sus pasos avanzan solos con el reloj. "+1 min" alarga el paso actual y "Listo" lo termina antes. Lo que ya empezó no se mueve; lo que falta se vuelve a acomodar para servir lo antes posible (`src/motor/sesion.ts`). Pendiente: proponer el cambio de tiempo después de 3 registros.

### 4.6 Consejos
Primero los de la receta, luego las reglas de `docs/COCINA.md` sección 4. Afinidades y sustituciones se leen de `datos/reglas.json`. Máximo uno por paso. Además, antes de cocinar: hasta 2 sugerencias de agregados que **sí** tienes ("Tienes romero: va bien con esta carne").

## 5. Nutrición

Los datos corporales están en `datos/perfil.json`, y su análisis en `docs/META.md`. Ninguno de los dos se sube a Git.

- **Meta inicial:** 2,200 kcal, el extremo bajo de tu rango. Reparto editable: desayuno 500, comida 700, cena 650, colación 350.
- **Proteína:** 120 a 130 g al día, 1.6 g por kg entre tu peso meta y el actual. Ayuda a conservar músculo.
- **Mantenimiento estimado:** Mifflin-St Jeor por factor de actividad. Es un punto de partida: en un estudio con 125 mujeres fue la fórmula más precisa y aun así falló por más de 10 % en cerca de un tercio.
- **Ajuste real:** después de 21 días, con 80 % de los días registrados:
  `gasto = promedio de kcal − (cambio de peso en tendencia × 7700 / días)`
  Usar media móvil de 7 días, no el peso de un día.
- **Si vas lento:** con menos de 0.25 kg por semana en tendencia, la app **propone** bajar de 100 a 150 kcal o moverte más. Tú decides.
- **Freno:** si pierdes más de 1 % de tu peso por semana, avisar y proponer subir calorías. La app nunca propone una meta por debajo del gasto en reposo.
- **Báscula:** pesarse en las mismas condiciones. Grasa, músculo y grasa visceral por bioimpedancia son estimaciones: se grafican como tendencia y no cambian la meta.
- **Tono:** pasarse no es un error. Sin rojo, sin rachas y sin "compensar" al día siguiente.
- **Al registrar:** cocinar desde la app registra solo. Lo de fuera, por búsqueda, código de barras o "aproximado".

La app es una herramienta de registro, no consejo médico.

## 6. Con qué se alimenta

| Fuente | Para qué | Notas |
|---|---|---|
| **Recetas propias** (skill `/nueva-receta`) | El menú | Texto propio, validado y hecho para tu equipo |
| **USDA FoodData Central** | Valores de ingredientes | Dominio público (CC0). Llave gratis, 1,000 solicitudes por hora. Buscar en inglés, tipos `Foundation` y `SR Legacy` |
| **Open Food Facts** | Productos con código de barras | Licencia ODbL: guardar en `productos`, separado, con atribución. Requiere `User-Agent` propio |
| **TheMealDB** (opcional) | Ideas de platillos | En inglés y sin calorías. Solo inspiración: se reescribe para tu equipo |

No raspar blogs de recetas: el texto es de sus autores y casi nunca viene en gramos.

Los valores de `ingredientes.json` son **estimados** y están en `verificado: false`. `npm run verificar-usda` consulta cada uno, muestra la diferencia y guarda `fdc_id` cuando lo apruebas. Se hace en la fase 1. El nombre en inglés de cada uno está en `datos/usda.json`.

Al arrancar, el servidor respalda y luego importa `datos/`. En ingredientes y recetas manda Git; en equipo, utensilios y ajustes manda lo que edites en la app.

### Meta del recetario: 120 recetas

| Grupo | Cantidad | Ejemplos para salir de lo de siempre |
|---|---|---|
| Desayuno con huevo | 14 | omelette soufflé japonés, tamagoyaki, turcos con yogur, okonomiyaki, sobre papa dorada, con arroz frito y kimchi |
| Desayuno sin huevo | 22 | avena salada, arroz caldoso, tostadas de garbanzo, hot cakes de avena |
| Fuertes en sartén | 44 | mojo de ajo, costra de comino, molida coreana, tortitas de atún, pescado con ajonjolí |
| Complementos de arrocera | 24 | arroz con lentejas, cilantro y limón, pasta con espinaca, cuscús, quinoa |
| Completos de arrocera | 16 | tlalpeño, estofado, lentejas guisadas, pasta en una olla |

Regla de cobertura: ninguna combinación de técnica + proteína con más de 6 recetas. Vienen 15 de ejemplo. Primero llegar a 40 y usarla dos semanas; después completar con lo que de verdad te gustó.

## 7. Pantallas

Pensada para el celular en la cocina: letra grande, botones de 48 px o más, una mano, y contraste alto. Tema claro y oscuro.

1. **Hoy.** Calorías y proteína que quedan, las comidas del día, lonches por comer y avisos ("Saca el pollo del congelador").
2. **¿Qué cocino?** Momento, minutos y "también para mañana". Tres tarjetas con foto opcional, kcal, minutos y el motivo.
3. **Armar comida.** Fuerte y complemento juntos, línea de tiempo con dos carriles y total de calorías. Ajuste de gramos.
4. **Modo cocina.** Qué hacer ahora en grande, watts a poner, temporizador por equipo, siguiente paso y consejo. Pantalla siempre encendida y sonido distinto para sartén y arrocera.
5. **Despensa.** Por categoría, con lo que caduca primero. Captura rápida: "2 pechugas, 1 kg de papa".
6. **Semana.** Plan de 7 días, sesiones para cocinar doble y lista del súper.
7. **Lonchera.** Qué hay, dónde está, comer antes de y cómo recalentar.
8. **Recetas.** Buscar, calificar y filtrar por técnica, proteína o equipo.
9. **Progreso.** Tendencia de peso, promedio semanal de kcal y proteína.
10. **Ajustes.** Perfil, metas, equipo, corriente, horarios y exclusiones.

**Temporizadores:** guardar la hora de fin, no segundos restantes, para que sobrevivan si se bloquea la pantalla o se cierra la app. Usar Wake Lock API. Con el iPhone bloqueado la página no puede sonar: el servidor manda un aviso push al terminar cada temporizador. En iOS esto exige agregar la app a la pantalla de inicio y dar permiso con un toque. El push necesita internet; sin red queda el temporizador en pantalla. El modo cocina debe funcionar sin conexión una vez abierto.

## 8. Lonchera y cocinar por adelantado

- Si activas "también para mañana", el motor elige recetas con `refri_dias >= 1` y duplica solo lo que cabe: la arrocera sí, la sartén en dos tandas.
- Al terminar: porciones, recipiente, qué va separado y aviso para refrigerar antes de 2 horas (1 hora si hay calor).
- Cada lonche entra a `lonches` con su fecha límite y se descuenta al registrarlo.
- Lo que no se comerá en 3 días se propone congelar **ese mismo día**.
- Con `microondas_trabajo = no`, solo se sugieren platos que se comen fríos.

## 9. Despliegue en el servidor

Suposición: Ubuntu Server con Docker y Tailscale. En Proxmox, una VM con Ubuntu, 2 núcleos, 2 GB de RAM y 20 GB de disco es suficiente.

```yaml
services:
  sazon:
    build: .
    container_name: sazon
    restart: unless-stopped
    env_file: .env
    environment: { TZ: America/Mazatlan }
    ports: ["127.0.0.1:3080:3080"]
    volumes: ["./data:/data"]
    healthcheck:
      test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:3080/api/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
      interval: 30s
```

```bash
git pull && docker compose up -d --build
sudo tailscale serve --bg 3080
tailscale serve status        # muestra la URL https://….ts.net
```

- **Deja `127.0.0.1` en el puerto.** Docker escribe sus propias reglas y un puerto publicado en todas las interfaces se salta UFW.
- Activa MagicDNS y los certificados HTTPS en la consola de Tailscale. **No uses Funnel**, porque publica la app en internet.
- Contenedor con usuario sin privilegios (uid 1000, dueño de `./data`) e imagen multietapa.
- `perfil.json` y `META.md` están en `.dockerignore`. En el servidor, el perfil se copia a `data/perfil.json`.
- Quien esté en tu tailnet puede abrir la app. Si la compartes con alguien, agrega un PIN.
- **Respaldo:** diario con `VACUUM INTO`, 14 copias, más una fuera del equipo (PBS u otro disco). Prueba restaurar una vez antes de confiar en él.

## 10. Fases

Cada fase termina con algo que ya puedes usar. No empieces una sin cerrar la anterior.

| Fase | Se construye | Está lista cuando |
|---|---|---|
| **0. Base** | Proyecto, Docker, base de datos, PWA vacía, despliegue | Abres la app en tu iPhone por Tailscale y `/api/salud` responde |
| **1. Datos y planificador** | Esquemas Zod, importador, validador, verificación USDA, `nutricion.ts`, `planificar.ts` con tandas | Las 15 recetas entran; bistec-mojo-ajo da 475 kcal y 44 g de proteína con los valores semilla; pasan las 8 pruebas de 4.4 |
| **2. Modo cocina** | Elegir receta o pareja a mano, línea de tiempo, temporizadores, consejos de la receta, avisos push | Cocinas una comida real con ella y el aviso llega con el iPhone bloqueado |
| **3. Despensa** | Captura rápida, niveles, caducidad, equipo | Cargas tu cocina real en menos de 10 minutos |
| **4. Registro** | Metas, diario, peso, pantalla Hoy | Registras un día completo en menos de 2 minutos |
| **5. Sugerencias** | Filtrar, puntuar, combinar, "Te falta 1 cosa", consejos por regla | Da 3 opciones distintas, con motivo, y nunca una que no puedas hacer |
| **6. Lonchera y semana** | Cocinar doble, etiquetas, plan semanal, súper | Tienes lonche para 3 días sin nada vencido |
| **7. Recetario** | De 15 a 40 recetas y luego 120 | Dos semanas sin repetir desayuno |
| **8. Extras** | Código de barras, ajuste de calorías con tu peso | Según lo que de verdad extrañes |

La fase 2 es el corazón de la idea: va temprano para corregir los tiempos cocinando.

### Pruebas obligatorias del motor
- Nunca hay dos pasos `manos` en el mismo minuto ni más de 1440 W.
- Un bloque de sartén nunca queda partido.
- Sin arroz en la despensa, ninguna opción cocinable lleva arroz.
- Con `obviedad: 4`, una receta nunca aparece sugerida.
- Mismo día y misma despensa dan el mismo resultado.
- Receta con un ingrediente ácido en un paso de sartén antes de `apta_acidos_desde`: rechazada.

## 11. Riesgos

| Riesgo | Qué hacer |
|---|---|
| Capturar la despensa cansa | Niveles en lugar de gramos, descuento automático y revisión semanal de 2 minutos |
| Recetas de IA sin probar | `probada: false` visible; pasa a `true` cuando la cocinas y calificas |
| Tiempos distintos a los reales | Registro de minutos reales y ajuste propuesto |
| La app crece y no se termina | Una fase a la vez. La 8 es opcional |

## 12. Datos por confirmar

Listo: watts de la arrocera (500), peso, estatura, meta y forma de manejar gustos.

En Ajustes, antes de la fase 5:
- [x] Nivel de actividad: gasto reportado en `perfil.json`; falta confirmarlo con el ajuste real
- [ ] Sexo para la fórmula (se supuso hombre) y edad
- [ ] Alergias. Los gustos se manejan por receta; una alergia bloquea en todas
- [ ] Capacidad de la arrocera en ml, y si trae vaporera
- [ ] Los 8 valores de temperatura de la parrilla
- [ ] Si hay microondas y refrigerador en el trabajo
- [ ] Utensilios: tapa de 20 cm y batidor de globo para el omelette soufflé, y termómetro
- [ ] Días y horas en que cocinas
