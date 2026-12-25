---
name: nueva-receta
description: Crea recetas nuevas para Sazón en datos/recetas con el esquema del proyecto, usando la sartén y la arrocera del usuario. Úsala al pedir recetas, ampliar el recetario o cubrir huecos del menú.
argument-hint: "[cantidad y tema, por ejemplo: 6 desayunos con huevo]"
---

Crea recetas para: $ARGUMENTS

1. Lee `docs/COCINA.md`, `datos/equipos.json` y dos recetas de `datos/recetas/` como ejemplo.
2. Lista nombre, `tecnica`, `proteina` y `cocina` de las recetas que ya existen. No repitas la misma combinación de técnica, proteína y perfil de sabor.
3. Propón primero la lista de nombres con una línea cada una y espera la aprobación del usuario.
4. Escribe un archivo por receta. Requisitos:
   - Texto propio. No copies recetas de sitios, libros ni videos.
   - Solo sartén de 8" y arrocera. Sin horno, licuadora ni freidora de aire, salvo que aparezcan en `equipos.json`.
   - Ingredientes que se consigan en un súper de Sinaloa, en gramos y en crudo.
   - Potencias de la sartén solo en 120, 300, 600 o 900 W. Precalentado estándar incluido.
   - `temp_c` en el paso donde se alcanza la temperatura segura.
   - Pasos en segunda persona, de una o dos frases, con `senal` visible cuando aplique.
   - En fuertes, `ajustable` en la proteína y el aceite. Si `porciones_max` no cabe en la sartén de una vez, agrega `tanda` al bloque.
   - De 1 a 3 consejos útiles y concretos, y `guardar` completo.
   - `obviedad`: 1 = nada común en su menú, 5 = "huevo con jamón". Escribe solo recetas de 1 a 3.
   - `probada: false` y `origen: "claude"`.
5. Si falta un ingrediente, agrégalo a `datos/ingredientes.json` con `verificado: false`, `cuenta_como_verdura`, `alergenos` y `temp_segura_c` (tabla de `docs/COCINA.md`; `null` si no aplica). Agrega su nombre en inglés a `datos/usda.json` y corre `npm run verificar-usda -- <id>`. Aprueba un valor solo si el usuario lo acepta.
6. Corre `npm run validar`. Corrige hasta que pase.
7. Reporta una tabla: nombre, kcal, proteína, minutos y con qué combina.

Objetivo de calorías por porción: desayuno 450-600, fuerte 350-500, complemento 200-350, completo 500-700.
