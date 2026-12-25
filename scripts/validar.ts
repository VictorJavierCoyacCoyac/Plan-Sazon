import { nutricionReceta } from '../src/motor/nutricion.ts';
import { planificar } from '../src/motor/planificar.ts';
import { cargarDatos, ErrorDeDatos } from '../src/servidor/datos.ts';

try {
  const { datos, avisos } = cargarDatos();
  const ingredientes = new Map(datos.ingredientes.map((i) => [i.id, i]));
  console.table(
    datos.recetas.map((receta) => {
      const { porPorcion, verificado } = nutricionReceta(receta, ingredientes);
      const plan = planificar(
        [{ receta, porciones: 1 }],
        datos.equipos.presupuesto_watts_simultaneo,
      );
      return {
        receta: receta.id,
        rol: receta.rol,
        kcal: Math.round(porPorcion.kcal),
        'proteína g': Math.round(porPorcion.proteina),
        min: plan.totalMin,
        valores: verificado ? 'verificados' : 'estimados',
      };
    }),
  );
  for (const a of avisos) console.log(`Aviso: ${a}`);
  console.log(
    `Todo válido: ${datos.ingredientes.length} ingredientes, ${datos.recetas.length} recetas`,
  );
} catch (error) {
  console.error(error instanceof ErrorDeDatos ? error.message : error);
  process.exitCode = 1;
}
