import { INSTITUTIONAL_META } from './activitiesData';
import { T2301_ASSET_INFO } from './minutaT2301Data';

export const FIRE_PIPING_DOC_CODE = 'ILE-PLN-SCI-T2301-001';
export const FIRE_PIPING_REVISION = '00';
export const FIRE_PIPING_ISSUE_DATE = '23/12/2026';

export type ComponentCategory =
  | 'valvula'
  | 'retencion'
  | 'tuberia'
  | 'cabezal'
  | 'instrumentacion'
  | 'soporteria'
  | 'tanque';

export type ConditionSeverity = 'alta' | 'media' | 'baja';

export interface FirePipingComponentSpec {
  id: string;
  callout: number;
  tag: string;
  name: string;
  category: ComponentCategory;
  quantity: number;
  nominalSizeRef: string;
  material: string;
  brandOrStamp: string;
  ratingRef: string;
  normRef: string;
  functionDesc: string;
  observedCondition: string;
  recommendedAction: string;
  severity: ConditionSeverity;
  worldPos: [number, number, number];
  photoRef: string;
}

export interface CameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface FieldPhotoRef {
  id: string;
  src: string;
  title: string;
  angle: string;
  notes: string;
}

export const FIRE_PIPING_SYSTEM_META = {
  documentCode: FIRE_PIPING_DOC_CODE,
  revision: FIRE_PIPING_REVISION,
  issueDate: FIRE_PIPING_ISSUE_DATE,
  company: INSTITUTIONAL_META.empresa,
  rif: INSTITUTIONAL_META.rif,
  client: 'PDVSA — Planta de Distribución y Llenado Guatire',
  location: INSTITUTIONAL_META.planta,
  contractRef: 'Contrato N° 4600141942',
  specRef: T2301_ASSET_INFO.specCode,
  tankCode: T2301_ASSET_INFO.tankCode,
  tankDiameterM: T2301_ASSET_INFO.diametroM,
  tankHeightM: T2301_ASSET_INFO.alturaM,
  tankProduct: T2301_ASSET_INFO.producto,
  tankRoofType: T2301_ASSET_INFO.tipoTecho,
  systemName: 'Sistema de Tubería Contraincendios / Múltiple de Alimentación — T-23-01',
  measurementDisclaimer:
    'NOTA TÉCNICA: Los diámetros nominales, espesores, clases de brida y longitudes indicadas como "Ref." corresponden a levantamiento visual fotográfico (as-built preliminar) y DEBEN verificarse en campo con cinta métrica, calibrador y ultrasonido (UT) previo a procura o fabricación.',
  applicableNorms: [
    'NFPA 11 — Sistemas de Espuma de Baja, Media y Alta Expansión',
    'NFPA 15 — Sistemas Fijos de Agua Pulverizada',
    'NFPA 25 — Inspección, Prueba y Mantenimiento de Sistemas Contraincendios',
    'API Std 650 / 653 — Tanques de Almacenamiento de Acero Soldado',
    'ASME B31.3 — Tuberías de Proceso',
    'ASME B16.5 / B16.9 — Bridas y Accesorios Soldables a Tope',
    'ASME B16.34 / API 600 — Válvulas de Compuerta de Acero',
    'PDVSA IR-S-04 / O-201 / SSPC-SP6 — Recubrimientos y Seguridad Industrial',
  ],
} as const;

/**
 * Coordinates in meters (right-handed Y-up):
 * - Dike crest top plane: Y = 0
 * - Manifold centerline X runs left (-3.5) to right (+3.8) along Z = 0
 * - Front side (roadway / camera): +Z
 * - Dike interior & Tank T-23-01: -Z
 */
export const FIRE_PIPING_COMPONENTS: FirePipingComponentSpec[] = [
  {
    id: 'riser-inlet',
    callout: 1,
    tag: 'LIN-CI-01',
    name: 'Acometida Vertical Principal (Riser)',
    category: 'tuberia',
    quantity: 1,
    nominalSizeRef: 'Ø 6" Ref. (verificar)',
    material: 'Acero al Carbono ASTM A53 Gr. B / A106 Gr. B (Ref.)',
    brandOrStamp: 'Recubrimiento óxido rojo envejecido',
    ratingRef: 'Sch. 40 Ref.',
    normRef: 'ASME B31.3 · NFPA 15',
    functionDesc:
      'Sube el suministro principal de agua/solución contraincendios desde la red enterrada al borde exterior del dique.',
    observedCondition:
      'Corrosión superficial moderada y pintura roja/óxido descascarada. Presenta línea auxiliar paralela inclinada detrás del riser.',
    recommendedAction:
      'Inspección de espesores por ultrasonido (UT) en interfaz suelo-aire, limpieza abrasiva SSPC-SP6 y pintura epóxica + poliuretano.',
    severity: 'media',
    worldPos: [-3.25, 0.45, 0.0],
    photoRef: 'IMG_20261223_103702_202',
  },
  {
    id: 'valve-main-gate',
    callout: 2,
    tag: 'V-01',
    name: 'Válvula de Compuerta Principal (Entrada)',
    category: 'valvula',
    quantity: 1,
    nominalSizeRef: 'Ø 6" Ref. (verificar)',
    material: 'Acero fundido ASTM A216 WCB (Ref.)',
    brandOrStamp: 'HECHO EN VENEZUELA (relieve en cuerpo)',
    ratingRef: 'ASME Clase 150# RF (Ref.)',
    normRef: 'API 600 · ASME B16.34',
    functionDesc:
      'Aislamiento principal del múltiple respecto a la acometida vertical. Operada manualmente mediante volante negro de 6 radios orientado hacia el frente (+Z).',
    observedCondition:
      'Pintura blanca/crema intemperizada con desconche puntual en bridas. Volante metálico negro íntegro; vástago con suciedad superficial.',
    recommendedAction:
      'Verificar torque y maniobrabilidad (ciclo apertura/cierre), lubricación de vástago y prueba de estanqueidad de asiento.',
    severity: 'media',
    worldPos: [-3.25, 1.0, 0.25],
    photoRef: 'IMG_20261223_103637_474',
  },
  {
    id: 'tee-inlet',
    callout: 3,
    tag: 'TEE-01',
    name: 'Tee Bridada de Distribución de Entrada',
    category: 'tuberia',
    quantity: 1,
    nominalSizeRef: 'Ø 6" × 6" Ref.',
    material: 'Acero al Carbono forjado/fundido (Ref.)',
    brandOrStamp: 'N/A',
    ratingRef: 'ASME Clase 150# RF (Ref.)',
    normRef: 'ASME B16.5 / B16.9',
    functionDesc:
      'Conecta la válvula principal inferior (V-01) con el tramo horizontal hacia el cabezal distribuidor izquierdo y deriva el ramal extremo hacia la válvula V-86.',
    observedCondition:
      'Pérdida generalizada de pintura, corrosión superficial en cuello, bridas y espárragos.',
    recommendedAction:
      'Limpieza mecánica/abrasiva, revisión de espárragos/tuercas por oxidación y aplicación de sistema anticorrosivo.',
    severity: 'media',
    worldPos: [-3.25, 1.62, 0.0],
    photoRef: 'IMG_20261223_103637_474',
  },
  {
    id: 'valve-v86',
    callout: 4,
    tag: 'V-86',
    name: 'Válvula Auxiliar de Purga / Prueba Extremo Izq.',
    category: 'valvula',
    quantity: 1,
    nominalSizeRef: 'Ø 2" Ref. (sobre reducción brida ciega)',
    material: 'Acero/Bronce industrial (Ref.)',
    brandOrStamp: 'Tag estarcido "V-86" en cuello',
    ratingRef: 'Clase 150# / 300# Ref.',
    normRef: 'API 602 · NFPA 25',
    functionDesc:
      'Válvula de compuerta auxiliar en el extremo izquierdo para despresurización, purga, venteo o toma de prueba. Equipada con tapa ciega asegurada por cadena.',
    observedCondition:
      'Descoloración por intemperie, oxidación moderada en volante y cadena. Etiqueta V-86 legible en pintura oscura.',
    recommendedAction:
      'Revalidar identificación permanente con placa grabada en acero inoxidable, lubricar vástago y verificar sello de tapa encadenada.',
    severity: 'baja',
    worldPos: [-4.52, 1.62, 0.0],
    photoRef: 'IMG_20261223_103702_202',
  },
  {
    id: 'support-left',
    callout: 5,
    tag: 'SOP-01',
    name: 'Soporte Izquierdo Canal C + Abrazadera U-Bolt',
    category: 'soporteria',
    quantity: 1,
    nominalSizeRef: 'Canal C galvanizado + dado concreto ~45×45 cm (Ref.)',
    material: 'Acero galvanizado / Concreto armado',
    brandOrStamp: 'Galvanizado en caliente',
    ratingRef: 'Soporte estructural gravitacional',
    normRef: 'MSS SP-58 / SP-69',
    functionDesc:
      'Transmite el peso muerto de la tee de entrada, válvula V-01 y tramo horizontal hacia un pedestal de concreto con pernos de anclaje.',
    observedCondition:
      'Perfil galvanizado en buen estado general. Abrazadera U-bolt con tuercas operativas. Pedestal de concreto con leve erosión y vegetación en la base.',
    recommendedAction:
      'Control de maleza perimetral, resane menor de aristas del dado y verificación de apriete de pernos de anclaje.',
    severity: 'baja',
    worldPos: [-2.42, 0.85, 0.0],
    photoRef: 'IMG_20261223_103637_474',
  },
  {
    id: 'header-left',
    callout: 6,
    tag: 'CAB-01',
    name: 'Cabezal Distribuidor Vertical Izquierdo',
    category: 'cabezal',
    quantity: 1,
    nominalSizeRef: 'Ø 8" Ref. × H ~1.85 m Ref.',
    material: 'Acero al Carbono soldado con casquete superior elipsoidal',
    brandOrStamp: 'Fabricación soldada en sitio',
    ratingRef: 'Sch. 40 / Std. Ref.',
    normRef: 'ASME B31.3 · ASME B16.9',
    functionDesc:
      'Divide el flujo de entrada hacia las dos ramas paralelas de control (superior e inferior). Incluye válvula inferior de drenaje con volante negro y tirantes estructurales soldados hacia el cabezal derecho.',
    observedCondition:
      'Pintura roja muy descascarada dejando ver parches de imprimante y óxido superficial. Soldadura de tirantes intacta visualmente.',
    recommendedAction:
      'Ensayo de espesores UT en cuerpo y zonas de boquillas, limpieza abrasiva SSPC-SP6 y repintado integral rojo seguridad.',
    severity: 'alta',
    worldPos: [-1.1, 1.55, 0.0],
    photoRef: 'IMG_20261223_103640_170',
  },
  {
    id: 'drain-left',
    callout: 6,
    tag: 'DRN-01',
    name: 'Válvula de Drenaje Inferior — Cabezal Izquierdo',
    category: 'valvula',
    quantity: 1,
    nominalSizeRef: 'Ø 1" – 1½" Ref.',
    material: 'Acero forjado / hierro (Ref.)',
    brandOrStamp: 'Volante negro de 5 radios',
    ratingRef: 'Clase 800# NPT/SW (Ref.)',
    normRef: 'API 602',
    functionDesc:
      'Permite vaciar agua estancada o sedimentos acumulados en la base del cabezal distribuidor izquierdo.',
    observedCondition:
      'Oxidación superficial en cuerpo y vástago; volante completo.',
    recommendedAction:
      'Operar y purgar periódicamente, instalar tapón macho de seguridad si aplica y proteger contra corrosión.',
    severity: 'baja',
    worldPos: [-1.1, 0.42, 0.0],
    photoRef: 'IMG_20261223_103637_474',
  },
  {
    id: 'valve-branch-upper',
    callout: 7,
    tag: 'V-02A',
    name: 'Válvula de Compuerta — Rama Superior',
    category: 'valvula',
    quantity: 1,
    nominalSizeRef: 'Ø 4" Ref. (verificar)',
    material: 'Acero fundido ASTM A216 WCB (Ref.)',
    brandOrStamp: 'Pintura crema/blanca · volante negro',
    ratingRef: 'ASME Clase 150# RF (Ref.)',
    normRef: 'API 600 · ASME B16.34',
    functionDesc:
      'Permite aislar independientemente la rama paralela superior durante mantenimiento o pruebas sin sacar de servicio la rama inferior.',
    observedCondition:
      'Pintura blanca/crema envejecida y manchada de óxido. Espárragos de brida corroídos superficialmente.',
    recommendedAction:
      'Mantenimiento preventivo de empaquetadura, limpieza/pintura según código de colores PDVSA y registro de posición normal (abierta/precintada).',
    severity: 'media',
    worldPos: [-0.22, 1.98, 0.16],
    photoRef: 'IMG_20261223_103640_170',
  },
  {
    id: 'pi-upper',
    callout: 8,
    tag: 'PI-01A / TAG-A',
    name: 'Manómetro de Presión y Placa Portatag — Rama Sup.',
    category: 'instrumentacion',
    quantity: 1,
    nominalSizeRef: 'Carátula Ø 4" Ref. · Placa ~20×20 cm Ref.',
    material: 'Carcasa acero / interno bronce + placa metálica soldada',
    brandOrStamp: 'Instrumento analógico local',
    ratingRef: '0–200 PSI / bar (verificar escala)',
    normRef: 'ASME B40.100 · NFPA 25',
    functionDesc:
      'Monitoreo local de presión aguas abajo de la válvula de compuerta V-02A y portaplacas de identificación metálica del circuito.',
    observedCondition:
      'Placa metálica oxidada sin rotulación legible. Carátula del manómetro envejecida; requiere verificación de calibración vigente.',
    recommendedAction:
      'Sustituir manómetro si no posee certificado vigente (<1 año) e instalar válvula de aguja/bloqueo. Rotular placa TAG en aluminio/acero inoxidable.',
    severity: 'alta',
    worldPos: [0.38, 2.08, 0.16],
    photoRef: 'IMG_20261223_103640_170',
  },
  {
    id: 'check-upper',
    callout: 9,
    tag: 'CK-01A',
    name: 'Válvula de Retención Swing Check "ANACO" — Rama Sup.',
    category: 'retencion',
    quantity: 1,
    nominalSizeRef: 'Ø 4" Ref. (verificar)',
    material: 'Acero fundido ASTM A216 WCB (Ref.)',
    brandOrStamp: 'ANACO (fundición en relieve)',
    ratingRef: 'ASME Clase 150# RF · tapa apernada (Ref.)',
    normRef: 'API 594 / BS 1868 · ASME B16.34',
    functionDesc:
      'Impide el retorno (contraflujo) de fluido o presión desde el cabezal derecho hacia el suministro principal. Flujo horizontal izquierda → derecha.',
    observedCondition:
      'Cuerpo con óxido rojo y descascaramiento de pintura; pernos de tapa superior oxidados. Inscripción ANACO claramente visible.',
    recommendedAction:
      'Desmontar tapa superior en parada programada para inspección de bisagra, clapeta y asiento; reemplazo de empacadura espirometálica y tornillería B7.',
    severity: 'alta',
    worldPos: [1.3, 1.98, 0.0],
    photoRef: 'IMG_20261223_103640_186',
  },
  {
    id: 'valve-branch-lower',
    callout: 10,
    tag: 'V-02B',
    name: 'Válvula de Compuerta — Rama Inferior',
    category: 'valvula',
    quantity: 1,
    nominalSizeRef: 'Ø 4" Ref. (verificar)',
    material: 'Acero fundido ASTM A216 WCB (Ref.)',
    brandOrStamp: 'Pintura crema/blanca · volante negro',
    ratingRef: 'ASME Clase 150# RF (Ref.)',
    normRef: 'API 600 · ASME B16.34',
    functionDesc:
      'Aislamiento independiente de la rama paralela inferior del múltiple contraincendios.',
    observedCondition:
      'Similar a V-02A: desgaste de pintura blanca/crema, óxido superficial en tuercas y espárragos de unión.',
    recommendedAction:
      'Inspección funcional, lubricación de vástago, repintado y precintado operativo.',
    severity: 'media',
    worldPos: [-0.22, 1.26, 0.16],
    photoRef: 'IMG_20261223_103640_170',
  },
  {
    id: 'pi-lower',
    callout: 11,
    tag: 'PI-01B / TAG-B',
    name: 'Manómetro de Presión y Placa Portatag — Rama Inf.',
    category: 'instrumentacion',
    quantity: 1,
    nominalSizeRef: 'Carátula Ø 4" Ref. · Placa trapezoidal inclinada',
    material: 'Carcasa acero / interno bronce + placa metálica soldada',
    brandOrStamp: 'Instrumento analógico local',
    ratingRef: '0–200 PSI / bar (verificar escala)',
    normRef: 'ASME B40.100 · NFPA 25',
    functionDesc:
      'Lectura local de presión en la rama inferior aguas abajo de V-02B; placa metálica superior soldada al carrete.',
    observedCondition:
      'Placa corroída sin identificación visible; dial opaco/envejecido.',
    recommendedAction:
      'Recalibrar o reemplazar manómetro certificado y rotular identificación definitiva del circuito.',
    severity: 'alta',
    worldPos: [0.38, 1.36, 0.16],
    photoRef: 'IMG_20261223_103640_170',
  },
  {
    id: 'check-lower',
    callout: 12,
    tag: 'CK-01B',
    name: 'Válvula de Retención Swing Check "ANACO" — Rama Inf.',
    category: 'retencion',
    quantity: 1,
    nominalSizeRef: 'Ø 4" Ref. (verificar)',
    material: 'Acero fundido ASTM A216 WCB (Ref.)',
    brandOrStamp: 'ANACO (fundición en relieve)',
    ratingRef: 'ASME Clase 150# RF · tapa apernada (Ref.)',
    normRef: 'API 594 / BS 1868 · ASME B16.34',
    functionDesc:
      'Evita contraflujo en la rama paralela inferior. Diseño con tapa apernada para mantenimiento interno sin desmontar el cuerpo de la línea.',
    observedCondition:
      'Pintura roja intemperizada y oxidación superficial. Pernos de tapa y bridas con herrumbre moderada.',
    recommendedAction:
      'Revisión interna de disco/bisagra, sustitución de empacadura y pernos corroídos, limpieza abrasiva y repintado.',
    severity: 'alta',
    worldPos: [1.3, 1.26, 0.0],
    photoRef: 'IMG_20261223_103640_186',
  },
  {
    id: 'header-right',
    callout: 13,
    tag: 'CAB-02',
    name: 'Cabezal Colector Vertical Derecho y Drenaje',
    category: 'cabezal',
    quantity: 1,
    nominalSizeRef: 'Ø 8" Ref. × H ~1.85 m Ref.',
    material: 'Acero al Carbono soldado con casquete superior elipsoidal',
    brandOrStamp: 'Incluye válvula de drenaje DRN-02',
    ratingRef: 'Sch. 40 / Std. Ref.',
    normRef: 'ASME B31.3 · ASME B16.9',
    functionDesc:
      'Reúne el caudal de las dos ramas paralelas y lo entrega al tramo horizontal de salida sobre el dique. Posee válvula inferior de drenaje (DRN-02) y tirantes estructurales soldados.',
    observedCondition:
      'Corrosión superficial y desprendimiento de pintura en toda la superficie del cabezal y casquete superior.',
    recommendedAction:
      'Mapeo UT de espesores, limpieza abrasiva SSPC-SP6 y aplicación de esquema epóxico + poliuretano rojo.',
    severity: 'alta',
    worldPos: [2.25, 1.55, 0.0],
    photoRef: 'IMG_20261223_103640_186',
  },
  {
    id: 'support-right',
    callout: 14,
    tag: 'SOP-02',
    name: 'Soporte Derecho Canal C + Abrazadera U-Bolt',
    category: 'soporteria',
    quantity: 1,
    nominalSizeRef: 'Canal C galvanizado + dado concreto ~45×45 cm (Ref.)',
    material: 'Acero galvanizado / Concreto armado',
    brandOrStamp: 'Galvanizado en caliente',
    ratingRef: 'Soporte estructural gravitacional',
    normRef: 'MSS SP-58 / SP-69',
    functionDesc:
      'Sostiene el tramo horizontal de descarga a la salida del cabezal derecho, descargando esfuerzos hacia el dado de concreto con placa base y 4 pernos.',
    observedCondition:
      'Perfil galvanizado sano. Base de concreto con pequeñas grietas y una piedra suelta sobre la placa base (visible en fotos).',
    recommendedAction:
      'Limpiar placa base, aplicar pintura protectora en pernos de anclaje y retirar residuos/vegetación.',
    severity: 'baja',
    worldPos: [3.2, 0.85, 0.0],
    photoRef: 'IMG_20261223_103644_891',
  },
  {
    id: 'valve-vent-yellow',
    callout: 15,
    tag: 'V-03',
    name: 'Válvula Auxiliar de Venteo / Prueba (Cinta Amarilla)',
    category: 'valvula',
    quantity: 1,
    nominalSizeRef: 'Ø 1½" – 2" Ref.',
    material: 'Acero al Carbono / Bronce (Ref.)',
    brandOrStamp: 'Envuelta con cinta/precinto amarillo',
    ratingRef: 'Clase 150# / 800# Ref.',
    normRef: 'API 602 · NFPA 25',
    functionDesc:
      'Válvula auxiliar montada sobre el tramo horizontal justo antes del codo de descenso hacia el talud; sirve para venteo, alivio o toma de muestra/prueba.',
    observedCondition:
      'Envuelta en cinta/plástico amarillo de precaución (posible señalización de goteo, fuga o fuera de servicio). Cuerpo oxidado y boca lateral expuesta sin tapón.',
    recommendedAction:
      'PRIORIDAD ALTA: Retirar cinta, inspeccionar fuga/estanqueidad de asiento, instalar tapón de seguridad y reparar o reemplazar válvula.',
    severity: 'alta',
    worldPos: [4.88, 1.62, 0.25],
    photoRef: 'IMG_20261223_103644_891',
  },
  {
    id: 'elbow-dike-drop',
    callout: 16,
    tag: 'ELB-01 / LIN-02',
    name: 'Lazo Curvo de Descenso (90° + Retorno) y Talud',
    category: 'tuberia',
    quantity: 1,
    nominalSizeRef: 'Ø 6" Ref. · codos radio largo soldados',
    material: 'Acero al Carbono ASTM A234 WPB / A53 Gr. B (Ref.)',
    brandOrStamp: 'Soldaduras a tope / tramo inclinado',
    ratingRef: 'Sch. 40 Ref.',
    normRef: 'ASME B31.3 · ASME B16.9',
    functionDesc:
      'Salva el desnivel de la cresta del dique de contención mediante un giro descendente en retorno curvo (U-bend) sobre el talud de concreto, descendiendo en diagonal hacia el piso del dique y base del Tanque T-23-01. Apoyado en varillas metálicas delgadas.',
    observedCondition:
      'Fuerte descascaramiento de pintura roja en el dorso del codo con oxidación activa. Soportes tipo varilla vertical sobre el talud lucen subdimensionados y corroídos.',
    recommendedAction:
      'Evaluación UT en dorso de codos (zona de erosión/corrosión), sustitución de varillas por soportes estructurales con zapata/abrazadera aislada y recubrimiento epóxico.',
    severity: 'alta',
    worldPos: [5.45, 0.9, -0.5],
    photoRef: 'IMG_20261223_103644_891',
  },
  {
    id: 'tank-t2301',
    callout: 17,
    tag: 'T-23-01',
    name: 'Tanque de Almacenamiento T-23-01 (Contexto)',
    category: 'tanque',
    quantity: 1,
    nominalSizeRef: `Ø ${T2301_ASSET_INFO.diametroM} m × H ${T2301_ASSET_INFO.alturaM} m`,
    material: 'Acero al Carbono soldado API 650 (Techo cónico)',
    brandOrStamp: 'Franja azul inferior · Producto: Diésel',
    ratingRef: 'Atmosférico API 650 / 653',
    normRef: 'API Std 650 / 653 · Partidas 6.9 / 6.13 / 6.15',
    functionDesc:
      'Tanque vertical cilíndrico ubicado dentro del cubeto de contención de concreto. Incluye escalera espiral externa, baranda perimetral superior, bajante vertical frontal, boca de visita (manway) y acometida contraincendios en la base.',
    observedCondition:
      'Escurrimientos verticales intensos de óxido sobre envolvente blanca/crema; franja azul inferior visible; pendiente rehabilitación de recubrimiento y validación de integridad (API 653).',
    recommendedAction:
      'Ejecutar alcance contractual GTEC-IM-ET-2023-009 Rev. 4: limpieza abrasiva, inspección NDT, pintura Sistema 9B y prueba de cámara/sistema de espuma (6.17.1).',
    severity: 'alta',
    worldPos: [-7.0, 4.5, -18.0],
    photoRef: 'IMG_20261223_103652_015',
  },
];

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'general',
    label: 'General',
    position: [1.2, 3.2, 10.2],
    target: [0.6, 1.3, -1.0],
  },
  {
    id: 'manifold',
    label: 'Múltiple Frontal',
    position: [0.4, 1.65, 6.2],
    target: [0.4, 1.48, 0.0],
  },
  {
    id: 'branches',
    label: 'Ramas y ANACO',
    position: [0.7, 1.78, 3.6],
    target: [0.55, 1.62, 0.0],
  },
  {
    id: 'inlet',
    label: 'V-86 / Acometida',
    position: [-5.8, 2.0, 3.7],
    target: [-2.85, 1.25, 0.0],
  },
  {
    id: 'elbow',
    label: 'Codo y Talud',
    position: [6.8, 2.7, 3.5],
    target: [4.2, 0.5, -2.5],
  },
  {
    id: 'top',
    label: 'Planta (Top)',
    position: [0.8, 12.5, 2.2],
    target: [0.8, 0.8, -1.8],
  },
  {
    id: 'tank',
    label: 'Tanque T-23-01',
    position: [10.0, 9.5, 16.0],
    target: [-2.8, 3.8, -11.5],
  },
];

export const FIELD_PHOTOS_T2301: FieldPhotoRef[] = [
  {
    id: 'photo-01',
    src: '/assets/aistudio/IMG_20261223_103637_474_13e88c9a.jpg',
    title: 'Vista frontal completa — Acometida, V-86 y Múltiple',
    angle: 'Frontal izquierda → derecha',
    notes:
      'Muestra acometida vertical, válvula blanca HECHO EN VENEZUELA, válvula V-86 con cadena, soporte canal C, cabezales, ramas paralelas con ANACO y Tanque T-23-01 al fondo.',
  },
  {
    id: 'photo-02',
    src: '/assets/aistudio/IMG_20261223_103640_170_ad4a6ab3.jpg',
    title: 'Elevación frontal — Ramas paralelas y descenso derecho',
    angle: 'Frontal centrada',
    notes:
      'Detalla ambos cabezales con casquetes y drenajes inferiores, tirantes horizontales, dos válvulas blancas con volantes negros, manómetros PI, placas portatag, dos check ANACO y lazo curvo derecho.',
  },
  {
    id: 'photo-03',
    src: '/assets/aistudio/IMG_20261223_103640_186_261a045d.jpg',
    title: 'Lateral derecha — Válvulas ANACO, SOP-02 y lazo al dique',
    angle: 'Lateral derecha',
    notes:
      'Evidencia la orientación de las tapas apernadas ANACO, el cabezal colector derecho, soporte galvanizado sobre dado con piedra suelta y giro curvo descendente al dique.',
  },
  {
    id: 'photo-04',
    src: '/assets/aistudio/IMG_20261223_103644_891_cbbee00d.jpg',
    title: 'Detalle cercano — Válvula V-03 (cinta amarilla) y talud',
    angle: 'Detalle superior derecho',
    notes:
      'Close-up del tramo sobre el dado galvanizado, válvula auxiliar envuelta en cinta amarilla antes del codo, curva descendente y varillas metálicas de apoyo sobre el talud de concreto.',
  },
  {
    id: 'photo-05',
    src: '/assets/aistudio/IMG_20261223_103702_202_90e0846f.jpg',
    title: 'Perspectiva longitudinal desde el extremo V-86',
    angle: 'Lateral izquierda (eje de cresta)',
    notes:
      'Confirma la orientación frontal (+Z) de todos los volantes negros (V-01, V-02A, V-02B), relieve "HECHO EN VENEZUELA", línea auxiliar paralela tras el riser y relieve montañoso al fondo.',
  },
  {
    id: 'photo-06',
    src: '/assets/aistudio/IMG_20261223_103652_015_89a80e48.jpg',
    title: 'Vista panorámica — Tanque T-23-01 y cubeto de contención',
    angle: 'Interior del dique',
    notes:
      'Muestra el estado superficial del T-23-01 (oxidación vertical y franja azul inferior), escalera espiral izquierda, baranda perimetral, boca de visita inferior, línea de espuma/drenaje y esferas al fondo.',
  },
];

export const CATEGORY_LABELS: Record<ComponentCategory, string> = {
  valvula: 'Válvula',
  retencion: 'Retención (Check)',
  tuberia: 'Tubería / Accesorio',
  cabezal: 'Cabezal',
  instrumentacion: 'Instrumentación / Tag',
  soporteria: 'Soportería / Civil',
  tanque: 'Equipo Mayor',
};

export const SEVERITY_META: Record<
  ConditionSeverity,
  { label: string; badgeClass: string; hex: string }
> = {
  alta: {
    label: 'Atención Alta',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    hex: '#b91c1c',
  },
  media: {
    label: 'Atención Media',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    hex: '#b45309',
  },
  baja: {
    label: 'Atención Baja',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    hex: '#047857',
  },
};
