import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]+([_-][a-z0-9]+)*$/, 'id en minúsculas, sin acentos');
const minutos = z.int().positive();
const gramos = z.number().positive();
const fecha = z.iso.date();

export const esquemaNutrientes = z.strictObject({
  kcal: z.number().min(0).max(902),
  proteina: z.number().min(0).max(100),
  carbos: z.number().min(0).max(100),
  grasa: z.number().min(0).max(100),
  fibra: z.number().min(0).max(100),
});

export const esquemaIngrediente = z
  .strictObject({
    id,
    nombre: z.string().min(1),
    categoria: z.enum([
      'proteina',
      'lacteo',
      'grasa',
      'cereal',
      'leguminosa',
      'verdura',
      'fruta',
      'hierba',
      'condimento',
      'especia',
      'otro',
    ]),
    cuenta_como_verdura: z.boolean(),
    alergenos: z.array(z.string()),
    /** Temperatura interna mínima de docs/COCINA.md. null si no aplica. */
    temp_segura_c: z.number().nullable(),
    por_100g: esquemaNutrientes,
    pieza_g: gramos.nullable(),
    control: z.enum(['cantidad', 'nivel', 'infinito']),
    fuente: z.enum(['estimado', 'usda', 'etiqueta']),
    fdc_id: z.int().positive().nullable(),
    verificado: z.boolean(),
    acido: z.boolean(),
  })
  .refine((i) => !i.verificado || i.fuente !== 'estimado', 'Un valor estimado no está verificado');

const esquemaPaso = z.strictObject({
  id,
  texto: z.string().min(1),
  min: minutos,
  atencion: z.enum(['manos', 'cerca', 'libre']),
  watts: z.int().min(0),
  senal: z.string().optional(),
  temp_c: z.number().optional(),
});

const esquemaBloque = z.strictObject({
  id,
  recurso: z.enum(['sarten', 'arrocera', 'ninguno']),
  depende_de: z.array(id),
  tolerancia_min: z.int().min(0),
  /** Lo que cabe por tanda y los pasos que se repiten por cada una. */
  tanda: z.strictObject({ porciones: z.int().positive(), repetir: z.array(id).min(1) }).optional(),
  pasos: z.array(esquemaPaso).min(1),
});

export const esquemaReceta = z.strictObject({
  id,
  nombre: z.string().min(1),
  rol: z.enum(['fuerte', 'complemento', 'completo']),
  momentos: z.array(z.enum(['desayuno', 'comida', 'cena', 'colacion'])).min(1),
  cocina: z.string().min(1),
  tecnica: z.string().min(1),
  proteina: z
    .enum(['res', 'pollo', 'cerdo', 'pescado', 'huevo', 'lacteo', 'leguminosa'])
    .nullable(),
  obviedad: z.int().min(1).max(5),
  sabor: z.array(z.string()).min(1),
  porciones: z.int().positive(),
  porciones_max: z.int().positive(),
  ingredientes: z
    .array(
      z.strictObject({
        id,
        g: gramos,
        nota: z.string().optional(),
        opcional: z.boolean().optional(),
        ajustable: z.tuple([gramos, gramos]).optional(),
        /** Paso en que toca el calor; null = al servir. */
        paso: id.nullable(),
      }),
    )
    .min(1),
  anticipacion: z.array(
    z.strictObject({
      horas: z.number().positive(),
      texto: z.string(),
      opcional: z.boolean().optional(),
    }),
  ),
  bloques: z.array(esquemaBloque).min(1),
  consejos: z.array(
    z.strictObject({
      paso: id,
      tipo: z.enum(['agregar', 'evitar', 'momento', 'tecnica']),
      texto: z.string().min(1),
    }),
  ),
  guardar: z.strictObject({
    refri_dias: z.int().min(0).max(4),
    congela: z.boolean(),
    recalentar: z.string(),
    empaque: z.string(),
    separar: z.array(id),
  }),
  combina_sabor: z.array(z.string()),
  requiere: z.array(id),
  origen: z.enum(['semilla', 'claude', 'propia']),
  probada: z.boolean(),
});

const esquemaSarten = z.strictObject({
  id: z.literal('sarten'),
  nombre: z.string(),
  fuente_calor: z.string(),
  max_proteina_g: gramos,
  max_huevos: z.int().positive(),
  curado: z.strictObject({ primer_uso: fecha, apta_acidos_desde: fecha, max_min_acido: minutos }),
  confirmado: z.boolean(),
});

const esquemaParrilla = z.strictObject({
  id: z.literal('parrilla'),
  nombre: z.string(),
  niveles_w: z.array(z.int().positive()).min(1),
  modo: z.string(),
  modo_temperatura: z.strictObject({
    niveles: z.int(),
    valores: z.array(z.number()).nullable(),
    nota: z.string(),
  }),
  funciones: z.array(z.string()),
  voltaje: z.number(),
  max_w: z.int().positive(),
  confirmado: z.boolean(),
});

const esquemaArrocera = z.strictObject({
  id: z.literal('arrocera'),
  nombre: z.string(),
  watts_cook: z.int().positive(),
  watts_confirmado: z.boolean(),
  watts_warm: z.int().positive(),
  max_arroz_crudo_g: gramos,
  max_pasta_seca_g: gramos,
  llenado_max: z.number().positive().max(1),
  tiene_vaporera: z.boolean().nullable(),
  confirmado: z.boolean(),
  pendiente: z.string().optional(),
});

export const esquemaEquipos = z.strictObject({
  presupuesto_watts_simultaneo: z.int().positive(),
  nota_presupuesto: z.string(),
  equipos: z.tuple([esquemaSarten, esquemaParrilla, esquemaArrocera]),
  utensilios: z.array(z.strictObject({ id, nombre: z.string(), tengo: z.boolean().nullable() })),
});

export const esquemaReglas = z.strictObject({
  sustituciones: z.array(
    z.strictObject({
      de: id,
      a: id,
      factor: z.number().positive().nullable(),
      por: z.literal('calorias').optional(),
      nota: z.string().optional(),
    }),
  ),
  afinidades: z.array(z.strictObject({ grupo: z.string(), con: z.array(id) })),
  /** Se mencionan en las reglas, pero aún no existen en ingredientes.json. */
  sin_capturar: z.array(id),
});

/** Solo se revisa lo que usa la app; el resto del perfil pasa tal cual. */
export const esquemaPerfil = z.looseObject({
  meta: z.looseObject({ peso_kg: z.number().positive() }),
  kcal: z.looseObject({
    inicio: z.number().positive(),
    reparto: z.strictObject({
      desayuno: z.number(),
      comida: z.number(),
      cena: z.number(),
      colacion: z.number(),
    }),
  }),
  proteina_g: z.tuple([z.number(), z.number()]),
  alergias: z.array(z.string()),
  exclusiones_generales: z.array(z.string()),
});

/** Una comida en curso. El teléfono la lleva y el servidor guarda copia para mandar avisos. */
export const esquemaSesion = z.strictObject({
  id: z.uuid(),
  /** Sube con cada cambio; el servidor ignora las atrasadas. */
  revision: z.int().min(0),
  /** Horas en milisegundos desde 1970. */
  creada: z.int().positive(),
  presupuestoWatts: z.int().positive(),
  platos: z
    .array(z.strictObject({ receta: esquemaReceta, porciones: z.int().positive() }))
    .min(1)
    .max(3),
  /** En el orden de los bloques de cada plato. */
  bloques: z.array(
    z.strictObject({
      /** null = todavía no lo empiezas. */
      inicio: z.int().nullable(),
      /** Segundos de cada paso, ya con lo que alargaste o terminaste antes. */
      duraciones: z.array(z.int().positive()),
    }),
  ),
  servidaEl: z.int().nullable(),
});

export const esquemaCalificacion = z.strictObject({
  sesionId: z.uuid(),
  calificacion: z.int().min(1).max(5),
  nota: z.string().max(500),
});

export type Nutrientes = z.infer<typeof esquemaNutrientes>;
export type Ingrediente = z.infer<typeof esquemaIngrediente>;
export type Receta = z.infer<typeof esquemaReceta>;
export type Bloque = Receta['bloques'][number];
export type Paso = Bloque['pasos'][number];
export type Sesion = z.infer<typeof esquemaSesion>;
export type Equipos = z.infer<typeof esquemaEquipos>;
export type Reglas = z.infer<typeof esquemaReglas>;

export interface Datos {
  ingredientes: Ingrediente[];
  equipos: Equipos;
  reglas: Reglas;
  recetas: Receta[];
}

/** Lo que el teléfono necesita para elegir y cocinar, incluso sin conexión. */
export interface Recetario {
  recetas: Receta[];
  ingredientes: Ingrediente[];
  utensilios: { id: string; nombre: string; tengo: boolean | null }[];
  presupuestoWatts: number;
  /** Recetas que ya cocinaste y calificaste. */
  probadas: string[];
}
