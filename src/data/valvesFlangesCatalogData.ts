import gateValveImg from '../assets/images/valvula_compuerta_wcb_1798831640529.jpg';
import ballValveImg from '../assets/images/valvula_bola_wcb_1798831641173.jpg';
import checkValveImg from '../assets/images/valvula_retencion_swing_check_1798831641527.jpg';
import reliefValveImg from '../assets/images/valvula_alivio_psv_1798831641628.jpg';
import ruptureDiscImg from '../assets/images/disco_ruptura_portadisco_1798831642285.jpg';
import flangeIsolationImg from '../assets/images/junta_bridada_aislamiento_catodico_1798831643053.jpg';

export type CatalogChapterCode = '6.3' | '6.4' | '6.5' | '6.6' | '6.7';

export type EquipmentFamily =
  | 'esparragos'
  | 'pernos'
  | 'empacadura_fibra'
  | 'empacadura_espirometalica'
  | 'aislamiento_catodico'
  | 'valvula_alivio'
  | 'valvula_compuerta'
  | 'valvula_bola'
  | 'valvula_retencion'
  | 'disco_ruptura';

export type BlueprintKind =
  | 'stud_bolt'
  | 'hex_bolt'
  | 'fiber_gasket'
  | 'spiral_gasket'
  | 'cathodic_kit'
  | 'gate_valve'
  | 'ball_valve'
  | 'check_valve'
  | 'relief_valve'
  | 'rupture_disc';

export interface DimensionRow {
  label: string;
  valorIn: string;
  valorMm: string;
  nota?: string;
}

export interface SubComponentSpec {
  id: string;
  nombre: string;
  especificacion: string;
  material: string;
  unidad: string;
  cantidadPorUnidad: number;
  categoriaBom:
    | 'Espárragos y Pernos'
    | 'Tuercas y Arandelas'
    | 'Empacaduras'
    | 'Aislamiento Catódico'
    | 'Kits de Mantenimiento'
    | 'Disco y Porta Disco'
    | 'Accesorios de Montaje';
}

export interface CatalogEquipmentItem {
  codigo: string;
  capitulo: CatalogChapterCode;
  capituloTitulo: string;
  nombre: string;
  descripcionComputo: string;
  familia: EquipmentFamily;
  blueprintKind: BlueprintKind;
  imageSrc: string;
  imageAlt: string;
  nps: string;
  clase: string;
  cantidadComputo: number;
  unidad: string;
  pesoAproxKg: number;
  torqueRef?: string;
  normas: string[];
  materiales: Array<{ parte: string; especificacion: string }>;
  dimensiones: DimensionRow[];
  componentes: SubComponentSpec[];
  certificados: string[];
  recomendacionCompra: string;
  alertaTecnica?: {
    nivel: 'alta' | 'media';
    titulo: string;
    detalle: string;
    accionSugerida: string;
  };
}

export interface EngineeringReferenceDiscrepancy {
  id: string;
  severidad: 'ALTA' | 'MEDIA';
  codigos: string[];
  titulo: string;
  hallazgo: string;
  accionRequerida: string;
}

export interface AsmeFlangeRefRow {
  nps: string;
  odIn: string;
  odMm: string;
  bcdIn: string;
  bcdMm: string;
  holes: number;
  holeDiaIn: string;
  studDiaIn: string;
  studLenStdIn: string;
  spiralD1Mm: string;
  spiralD2Mm: string;
  spiralD3Mm: string;
  spiralD4Mm: string;
  torqueLubFtLb: string;
  notas?: string;
}

export const CATALOG_IMAGES = {
  gateValve: gateValveImg,
  ballValve: ballValveImg,
  checkValve: checkValveImg,
  reliefValve: reliefValveImg,
  ruptureDisc: ruptureDiscImg,
  flangeIsolation: flangeIsolationImg,
} as const;

export const CATALOG_CHAPTERS: Array<{
  codigo: CatalogChapterCode;
  corto: string;
  titulo: string;
  resumen: string;
}> = [
  {
    codigo: '6.3',
    corto: '6.3 Juntas y PC',
    titulo: 'Suministros de Accesorios de Juntas Bridadas y Aislamiento Catódico',
    resumen:
      'Espárragos ASTM A193 Gr. B7 / tuercas ASTM A194 2H, pernos hexagonales de bocas de visita, empacaduras de fibra comprimida y espirometálicas SS 304L, y kits de aislamiento catódico Tipo E.',
  },
  {
    codigo: '6.4',
    corto: '6.4 Desmontaje',
    titulo: 'Desmontaje de Válvulas',
    resumen:
      'Desmontaje controlado, etiquetado TAG, protección de caras bridadas RF y traslado a taller de válvulas asociadas al TK 23-01.',
  },
  {
    codigo: '6.5',
    corto: '6.5 Mantenimiento',
    titulo: 'Mantenimiento de Válvulas',
    resumen:
      'Desarme, limpieza química/mecánica, lapidado de asientos, sustitución de sellos y empaquetaduras, calibración PSV y prueba hidrostática en banco (API 598 / API 576).',
  },
  {
    codigo: '6.6',
    corto: '6.6 Disco Ruptura',
    titulo: 'Suministro de Disco de Ruptura',
    resumen:
      'Suministro de disco de ruptura calibrado Ø 8" (19 a 23 psi) con porta disco inserto para protección de línea de espuma/alivio.',
  },
  {
    codigo: '6.7',
    corto: '6.7 Instalación',
    titulo: 'Instalación de Válvulas y Disco de Ruptura',
    resumen:
      'Montaje, alineación de bridas, torque controlado en cruz (ASME PCC-1) y prueba de estanqueidad en línea de válvulas y disco de ruptura.',
  },
];

export const ASME_B165_CLASS150_REF_TABLE: AsmeFlangeRefRow[] = [
  {
    nps: '2"',
    odIn: '6.00"',
    odMm: '152.4',
    bcdIn: '4.75"',
    bcdMm: '120.7',
    holes: 4,
    holeDiaIn: '0.75" (3/4")',
    studDiaIn: '5/8"-11 UNC',
    studLenStdIn: '3-1/4" (3-3/4" c/u)',
    spiralD1Mm: '55.6',
    spiralD2Mm: '69.9',
    spiralD3Mm: '85.9',
    spiralD4Mm: '104.9',
    torqueLubFtLb: '90–120',
  },
  {
    nps: '6"',
    odIn: '11.00"',
    odMm: '279.4',
    bcdIn: '9.50"',
    bcdMm: '241.3',
    holes: 8,
    holeDiaIn: '0.88" (7/8")',
    studDiaIn: '3/4"-10 UNC',
    studLenStdIn: '4"',
    spiralD1Mm: '157.2',
    spiralD2Mm: '182.6',
    spiralD3Mm: '209.6',
    spiralD4Mm: '222.3',
    torqueLubFtLb: '150–200',
  },
  {
    nps: '8"',
    odIn: '13.50"',
    odMm: '342.9',
    bcdIn: '11.75"',
    bcdMm: '298.5',
    holes: 8,
    holeDiaIn: '0.88" (7/8")',
    studDiaIn: '3/4"-10 UNC',
    studLenStdIn: '4-1/4" (4-1/2" c/u)',
    spiralD1Mm: '215.9',
    spiralD2Mm: '233.4',
    spiralD3Mm: '263.7',
    spiralD4Mm: '279.4',
    torqueLubFtLb: '150–200',
  },
  {
    nps: '10"',
    odIn: '16.00"',
    odMm: '406.4',
    bcdIn: '14.25"',
    bcdMm: '362.0',
    holes: 12,
    holeDiaIn: '1.00"',
    studDiaIn: '7/8"-9 UNC',
    studLenStdIn: '4-1/2" (4-3/4" c/u)',
    spiralD1Mm: '268.2',
    spiralD2Mm: '287.3',
    spiralD3Mm: '317.5',
    spiralD4Mm: '339.9',
    torqueLubFtLb: '240–320',
  },
  {
    nps: '12"',
    odIn: '19.00"',
    odMm: '482.6',
    bcdIn: '17.00"',
    bcdMm: '431.8',
    holes: 12,
    holeDiaIn: '1.00"',
    studDiaIn: '7/8"-9 UNC',
    studLenStdIn: '4-3/4"',
    spiralD1Mm: '317.5',
    spiralD2Mm: '339.9',
    spiralD3Mm: '374.7',
    spiralD4Mm: '409.7',
    torqueLubFtLb: '240–320',
    notas: 'Partida 6.3.3 indica Ø 5/8" — verificar contra brida real en sitio.',
  },
  {
    nps: '14"',
    odIn: '21.00"',
    odMm: '533.4',
    bcdIn: '18.75"',
    bcdMm: '476.3',
    holes: 12,
    holeDiaIn: '1.12" (1-1/8")',
    studDiaIn: '1"-8 UN',
    studLenStdIn: '5-1/4"',
    spiralD1Mm: '349.3',
    spiralD2Mm: '371.6',
    spiralD3Mm: '406.4',
    spiralD4Mm: '450.9',
    torqueLubFtLb: '360–480',
    notas: 'Confirmar brida ASME B16.5 (12 pernos) antes de pedir kit catódico.',
  },
  {
    nps: '16"',
    odIn: '23.50"',
    odMm: '596.9',
    bcdIn: '21.25"',
    bcdMm: '539.8',
    holes: 16,
    holeDiaIn: '1.12" (1-1/8")',
    studDiaIn: '1"-8 UN',
    studLenStdIn: '5-1/4" (5-1/2" c/u)',
    spiralD1Mm: '400.1',
    spiralD2Mm: '422.4',
    spiralD3Mm: '463.6',
    spiralD4Mm: '514.4',
    torqueLubFtLb: '360–480',
    notas: 'Confirmar brida ASME B16.5 (16 pernos) antes de pedir kit catódico.',
  },
  {
    nps: '24" MH',
    odIn: '29.38" (emp.)',
    odMm: '746.3',
    bcdIn: '30.25"',
    bcdMm: '768.4',
    holes: 28,
    holeDiaIn: '0.88" (7/8")',
    studDiaIn: '3/4"-10 UNC',
    studLenStdIn: '3-1/2" (perno hex)',
    spiralD1Mm: '609.6',
    spiralD2Mm: '—',
    spiralD3Mm: '—',
    spiralD4Mm: '746.3',
    torqueLubFtLb: '120–160',
    notas: 'Boca de visita API 650 (fibra comprimida 1/8").',
  },
  {
    nps: '30" MH',
    odIn: '35.38" (emp.)',
    odMm: '898.7',
    bcdIn: '36.25"',
    bcdMm: '920.8',
    holes: 42,
    holeDiaIn: '0.88" (7/8")',
    studDiaIn: '3/4"-10 UNC',
    studLenStdIn: '3-1/2" (perno hex)',
    spiralD1Mm: '762.0',
    spiralD2Mm: '—',
    spiralD3Mm: '—',
    spiralD4Mm: '898.7',
    torqueLubFtLb: '120–160',
    notas: 'Boca de visita API 650 (fibra comprimida 1/8").',
  },
];

export const ENGINEERING_DISCREPANCIES: EngineeringReferenceDiscrepancy[] = [
  {
    id: 'disc-633',
    severidad: 'ALTA',
    codigos: ['6.3.3'],
    titulo: 'Diámetro de espárrago NPS 12" (5/8" vs 7/8" ASME B16.5)',
    hallazgo:
      'El cómputo 6.3.3 solicita 12 espárragos Ø 5/8" × 4-3/4" para válvula de venteo NPS 12". Bajo ASME B16.5 Clase 150, una brida de 12" tiene huecos de 1" y usa espárragos Ø 7/8"-9 UNC × 4-3/4".',
    accionRequerida:
      'Medir físicamente el diámetro de perforación y patrón de pernos de la válvula de venteo NPS 12" (podría ser brida API 650 de bajo rating o requerir Ø 7/8") antes de emitir la OC.',
  },
  {
    id: 'disc-653',
    severidad: 'ALTA',
    codigos: ['6.4.3', '6.5.3', '6.7.3'],
    titulo: 'Cantidad discordante en válvula compuerta Ø 2" 150# WCB',
    hallazgo:
      'Mantenimiento (6.5.3) contabiliza 4 und., mientras Desmontaje (6.4.3) e Instalación (6.7.3) contabilizan 1 und.',
    accionRequerida:
      'Conciliar conteo real en campo (verificar si hay 3 válvulas adicionales del sistema bajo-bajo) antes de comprar 4 kits de reparación.',
  },
  {
    id: 'disc-sw-class',
    severidad: 'ALTA',
    codigos: ['6.4.1', '6.4.2', '6.5.1', '6.5.2', '6.7.1', '6.7.2'],
    titulo: 'Diferencia de clase nominal en válvulas Ø 1" (800# vs 150# SW)',
    hallazgo:
      'Desmontaje y mantenimiento indican Clase 800# (válvulas de alivio 225 psig y compuertas 1"), mientras instalación (6.7.1 y 6.7.2) menciona "50-300 PSI SW" y "CLASE 150# SW".',
    accionRequerida:
      'Confirmar estampado en cuerpo de cada válvula Ø 1" antes de pedir empaquetaduras y asientos de reposición.',
  },
  {
    id: 'disc-isolation-std',
    severidad: 'ALTA',
    codigos: ['6.3.15', '6.3.16', '6.3.17'],
    titulo: 'Verificación de serie de brida en kits catódicos 14" y 16"',
    hallazgo:
      'Para kits Tipo E (cara completa G10/PTFE), la posición de cada agujero y la cantidad de camisas aislantes cambian según ASME B16.5 (12 pernos en 14" / 16 pernos en 16") o normas de gran diámetro.',
    accionRequerida:
      'Confirmar en campo OD, BCD, Nº de agujeros y Ø del perno en boquillas NPS 8", 14" y 16". Incluir longitud extra de espárragos si aumenta el espesor total del paquete aislante.',
  },
  {
    id: 'disc-rupture-len',
    severidad: 'MEDIA',
    codigos: ['6.6.1', '6.7.10', '6.3.7'],
    titulo: 'Espárragos largos para porta disco de ruptura Ø 8"',
    hallazgo:
      'Un porta disco inserto Ø 8" Clase 150 agrega entre 2" (perfil bajo) y 4-1/16" (pre-torque) entre bridas. Los espárragos estándar de 4-1/2" (6.3.7) NO alcanzan para montar el porta disco.',
    accionRequerida:
      'Definir fabricante/modelo exacto (BS&B, Fike o Zook) y cotizar 8 espárragos B7 extra largos (aprox. 3/4" × 7"–8-1/2" según altura H del porta disco) en la OC.',
  },
  {
    id: 'disc-638',
    severidad: 'MEDIA',
    codigos: ['6.3.8'],
    titulo: 'Conteo de pernos hexagonales bocas de visita 24"',
    hallazgo:
      'El cómputo 6.3.8 solicita 146 und. para 5 bocas de visita de 24" (API 650 usa 28 pernos/boca × 5 = 140 pernos + 6 repuestos).',
    accionRequerida:
      'Confirmar en campo si alguna boca de visita de techo/cuerpo difiere en cantidad de agujeros o si las 6 unidades adicionales se mantienen como reserva (4%).',
  },
  {
    id: 'disc-6311',
    severidad: 'MEDIA',
    codigos: ['6.3.11'],
    titulo: 'Espesor confirmado empacadura manhole NPS 30"',
    hallazgo:
      'Confirmado en cómputo original GTEC-IM-ET-2023-009 Rev. 4: lámina de fibra comprimida sin asbesto de 1/8" (3,2 mm).',
    accionRequerida:
      'Solicitar corte CNC en una sola pieza (anillo continuo) con ID 30" (762 mm) × OD 35-3/8" (899 mm), 42 agujeros Ø 7/8" en BCD 36-1/4" o tipo anillo interno.',
  },
  {
    id: 'disc-ball-pattern',
    severidad: 'MEDIA',
    codigos: ['6.4.4', '6.5.4', '6.7.4'],
    titulo: 'Patrón cara-a-cara de válvula de bola Ø 6" 150# WCB',
    hallazgo:
      'ASME B16.10 permite patrón corto (15.50" / 393.7 mm) o patrón largo (18.00" / 457.2 mm) para válvulas de bola bridadas Ø 6" Clase 150.',
    accionRequerida:
      'Medir longitud cara-a-cara en sitio antes de pedir repuestos de sellos/bola o reemplazos completos.',
  },
];

function makeStudItem(cfg: {
  codigo: string;
  descripcionComputo: string;
  nps: string;
  dia: string;
  thread: string;
  len: string;
  lenMm: string;
  diaMm: string;
  cantidad: number;
  uso: string;
  torque: string;
  pesoUnitKg: number;
  bcdMm: string;
  holes: string;
  alerta?: CatalogEquipmentItem['alertaTecnica'];
}): CatalogEquipmentItem {
  return {
    codigo: cfg.codigo,
    capitulo: '6.3',
    capituloTitulo: CATALOG_CHAPTERS[0].titulo,
    nombre: `Espárrago ASTM A193 B7 ${cfg.dia} × ${cfg.len} (${cfg.nps})`,
    descripcionComputo: cfg.descripcionComputo,
    familia: 'esparragos',
    blueprintKind: 'stud_bolt',
    imageSrc: CATALOG_IMAGES.flangeIsolation,
    imageAlt: `Espárragos ASTM A193 Gr. B7 ${cfg.dia} × ${cfg.len} con dos tuercas hexagonales pesadas ASTM A194 Gr. 2H`,
    nps: cfg.nps,
    clase: 'Clase 150 RF · ASME B16.5',
    cantidadComputo: cfg.cantidad,
    unidad: 'und.',
    pesoAproxKg: cfg.pesoUnitKg,
    torqueRef: cfg.torque,
    normas: ['ASTM A193 Gr. B7', 'ASTM A194 Gr. 2H', 'ASME B1.1', 'ASME B18.2.2', 'ASME PCC-1'],
    materiales: [
      { parte: 'Espárrago roscado', especificacion: 'Acero aleado Cr-Mo ASTM A193 Gr. B7 (mín. 125 ksi tracción / 105 ksi fluencia)' },
      { parte: 'Tuercas (2 por espárrago)', especificacion: 'Acero al carbono templado/revenido ASTM A194 Gr. 2H, serie pesada hexagonal' },
      { parte: 'Recubrimiento recomendado', especificacion: 'Óxido negro aceitado o fluoropolímero PTFE/Xylan® en ambiente costero/industrial' },
      { parte: 'Lubricante en montaje', especificacion: 'Pasta anti-agarrotante de disulfuro de molibdeno / grafito (factor K ≈ 0.17)' },
    ],
    dimensiones: [
      { label: 'Diámetro nominal y paso de rosca', valorIn: `${cfg.dia} (${cfg.thread})`, valorMm: `Ø ${cfg.diaMm} mm` },
      { label: 'Longitud efectiva de rosca', valorIn: cfg.len, valorMm: `${cfg.lenMm} mm`, nota: 'Medida de punta a punta según ASME B16.5' },
      { label: 'Diámetro círculo de pernos (BCD) ref.', valorIn: `Brida ${cfg.nps}`, valorMm: `${cfg.bcdMm} mm`, nota: `${cfg.holes} perforaciones por junta` },
      { label: 'Aplicación en TK 23-01', valorIn: cfg.uso, valorMm: `${cfg.cantidad} conjuntos` },
    ],
    componentes: [
      {
        id: `${cfg.codigo}-stud`,
        nombre: `Espárrago totalmente roscado ${cfg.dia} × ${cfg.len}`,
        especificacion: `${cfg.thread} · ASTM A193 Gr. B7`,
        material: 'ASTM A193 Gr. B7',
        unidad: 'pza',
        cantidadPorUnidad: 1,
        categoriaBom: 'Espárragos y Pernos',
      },
      {
        id: `${cfg.codigo}-nut`,
        nombre: `Tuerca hexagonal pesada ${cfg.dia}`,
        especificacion: `${cfg.thread} · ASME B18.2.2`,
        material: 'ASTM A194 Gr. 2H',
        unidad: 'pza',
        cantidadPorUnidad: 2,
        categoriaBom: 'Tuercas y Arandelas',
      },
    ],
    certificados: [
      'Certificado de calidad de material MTR (EN 10204 3.1) por colada',
      'Prueba de dureza Brinell/Rockwell según ASTM A193/A194',
      'Estampado legible "B7" en extremo de espárrago y "2H" en cada tuerca',
    ],
    recomendacionCompra: `Suministrar ${cfg.cantidad} espárragos totalmente roscados ${cfg.dia} (${cfg.thread}) × ${cfg.len}, material ASTM A193 Gr. B7, cada uno con 2 tuercas hexagonales pesadas ASTM A194 Gr. 2H estampadas. Entregar con certificado MTR 3.1 por lote y empaque anticorrosivo.`,
    alertaTecnica: cfg.alerta,
  };
}

function makeHexBoltItem(cfg: {
  codigo: string;
  descripcionComputo: string;
  nps: string;
  cantidad: number;
  bocas: string;
  alerta?: CatalogEquipmentItem['alertaTecnica'];
}): CatalogEquipmentItem {
  return {
    codigo: cfg.codigo,
    capitulo: '6.3',
    capituloTitulo: CATALOG_CHAPTERS[0].titulo,
    nombre: `Perno hexagonal ASTM A193 B7 Ø 3/4" × 3-1/2" (${cfg.nps})`,
    descripcionComputo: cfg.descripcionComputo,
    familia: 'pernos',
    blueprintKind: 'hex_bolt',
    imageSrc: CATALOG_IMAGES.flangeIsolation,
    imageAlt: `Pernos hexagonales Ø 3/4" × 3-1/2" ASTM A193 Gr. B7 con tuercas ASTM A194 Gr. 2H para bocas de visita ${cfg.nps}`,
    nps: cfg.nps,
    clase: 'API 650 Shell/Roof Manhole',
    cantidadComputo: cfg.cantidad,
    unidad: 'und.',
    pesoAproxKg: 0.34,
    torqueRef: '120–160 ft-lb (lubricado, K=0.17)',
    normas: ['API Std 650', 'ASTM A193 Gr. B7', 'ASTM A194 Gr. 2H', 'ASTM F436', 'ASME B18.2.1'],
    materiales: [
      { parte: 'Perno de cabeza hexagonal', especificacion: 'ASTM A193 Gr. B7, cabeza hexagonal pesada o estándar rosca UNC' },
      { parte: 'Tuerca hexagonal pesada', especificacion: 'ASTM A194 Gr. 2H (1 por perno)' },
      { parte: 'Arandela plana endurecida (rec.)', especificacion: 'ASTM F436 Tipo 1 Ø 3/4" para proteger asiento de tapa manhole' },
    ],
    dimensiones: [
      { label: 'Diámetro y rosca', valorIn: '3/4" - 10 UNC', valorMm: 'Ø 19.05 mm' },
      { label: 'Longitud bajo cabeza', valorIn: '3-1/2"', valorMm: '88.9 mm' },
      { label: 'Cantidad en diseño API 650', valorIn: cfg.bocas, valorMm: `${cfg.cantidad} conjuntos` },
      { label: 'Agujero de brida manhole', valorIn: '7/8"', valorMm: '22.2 mm' },
    ],
    componentes: [
      {
        id: `${cfg.codigo}-bolt`,
        nombre: 'Perno cabeza hexagonal Ø 3/4" × 3-1/2"',
        especificacion: '3/4"-10 UNC · ASTM A193 Gr. B7',
        material: 'ASTM A193 Gr. B7',
        unidad: 'pza',
        cantidadPorUnidad: 1,
        categoriaBom: 'Espárragos y Pernos',
      },
      {
        id: `${cfg.codigo}-nut`,
        nombre: 'Tuerca hexagonal pesada Ø 3/4"',
        especificacion: '3/4"-10 UNC · ASME B18.2.2',
        material: 'ASTM A194 Gr. 2H',
        unidad: 'pza',
        cantidadPorUnidad: 1,
        categoriaBom: 'Tuercas y Arandelas',
      },
      {
        id: `${cfg.codigo}-wash`,
        nombre: 'Arandela plana endurecida Ø 3/4" (recomendada)',
        especificacion: 'ASTM F436 Tipo 1',
        material: 'Acero endurecido',
        unidad: 'pza',
        cantidadPorUnidad: 2,
        categoriaBom: 'Tuercas y Arandelas',
      },
    ],
    certificados: [
      'MTR 3.1 (EN 10204) de pernos y tuercas',
      'Verificación dimensional de paso y longitud bajo cabeza',
    ],
    recomendacionCompra: `Suministrar ${cfg.cantidad} pernos de cabeza hexagonal Ø 3/4"-10 UNC × 3-1/2" en material ASTM A193 Gr. B7, cada uno con tuerca hexagonal pesada ASTM A194 Gr. 2H (incluir arandelas planas ASTM F436 para asiento uniforme en tapas de bocas de visita ${cfg.nps}).`,
    alertaTecnica: cfg.alerta,
  };
}

function makeFiberGasketItem(cfg: {
  codigo: string;
  descripcionComputo: string;
  nps: string;
  idIn: string;
  idMm: string;
  odIn: string;
  odMm: string;
  bcdIn: string;
  bcdMm: string;
  holes: number;
  cantidad: number;
  alerta?: CatalogEquipmentItem['alertaTecnica'];
}): CatalogEquipmentItem {
  return {
    codigo: cfg.codigo,
    capitulo: '6.3',
    capituloTitulo: CATALOG_CHAPTERS[0].titulo,
    nombre: `Empacadura fibra comprimida 1/8" para boca de visita ${cfg.nps}`,
    descripcionComputo: cfg.descripcionComputo,
    familia: 'empacadura_fibra',
    blueprintKind: 'fiber_gasket',
    imageSrc: CATALOG_IMAGES.flangeIsolation,
    imageAlt: `Empacadura de fibra comprimida sin asbesto de 1/8" para boca de visita ${cfg.nps} API 650`,
    nps: cfg.nps,
    clase: 'API 650 · Espesor 1/8" (3.2 mm)',
    cantidadComputo: cfg.cantidad,
    unidad: 'und.',
    pesoAproxKg: cfg.nps.includes('30') ? 0.65 : 0.48,
    normas: ['API Std 650', 'ASTM F104 (F712100)', 'ASME B16.21', 'Libre de Asbesto (CNAF)'],
    materiales: [
      { parte: 'Lámina selladora', especificacion: 'Fibra aramida / mineral comprimida con aglutinante elastomérico NBR (CNAF) apta para hidrocarburos' },
      { parte: 'Resistencia química', especificacion: 'Diésel, crudo, combustibles derivados y agua industrial (hasta ~250 °C / 40 bar)' },
    ],
    dimensiones: [
      { label: 'Diámetro interno (ID)', valorIn: cfg.idIn, valorMm: `${cfg.idMm} mm` },
      { label: 'Diámetro externo anillo (OD)', valorIn: cfg.odIn, valorMm: `${cfg.odMm} mm`, nota: 'Tipo anillo API 650 (interior al círculo de pernos)' },
      { label: 'Espesor nominal', valorIn: '1/8" (0.125")', valorMm: '3.2 mm' },
      { label: 'Círculo de pernos (BCD) ref.', valorIn: cfg.bcdIn, valorMm: `${cfg.bcdMm} mm`, nota: `${cfg.holes} pernos Ø 3/4" en agujeros Ø 7/8"` },
    ],
    componentes: [
      {
        id: `${cfg.codigo}-gasket`,
        nombre: `Empacadura anillo CNAF 1/8" para ${cfg.nps}`,
        especificacion: `ID ${cfg.idIn} × OD ${cfg.odIn} × 1/8"`,
        material: 'Fibra aramida / NBR libre de asbesto',
        unidad: 'pza',
        cantidadPorUnidad: 1,
        categoriaBom: 'Empacaduras',
      },
    ],
    certificados: [
      'Hoja técnica de lámina CNAF libre de asbesto (ASTM F104)',
      'Certificado de compatibilidad química con hidrocarburos / diésel',
    ],
    recomendacionCompra: `Suministrar ${cfg.cantidad} empacadura(s) de una sola pieza en lámina de fibra comprimida libre de asbesto (aramida + NBR) espesor 1/8" (3.2 mm), corte CNC exacto ID ${cfg.idIn} × OD ${cfg.odIn} para boca de visita ${cfg.nps} API 650.`,
    alertaTecnica: cfg.alerta,
  };
}

function makeSpiralGasketItem(cfg: {
  codigo: string;
  descripcionComputo: string;
  nps: string;
  d1Mm: string;
  d2Mm: string;
  d3Mm: string;
  d4Mm: string;
  d1In: string;
  d4In: string;
  cantidad: number;
  uso: string;
}): CatalogEquipmentItem {
  return {
    codigo: cfg.codigo,
    capitulo: '6.3',
    capituloTitulo: CATALOG_CHAPTERS[0].titulo,
    nombre: `Empacadura espirometálica AISI 304L 1/8" (${cfg.nps})`,
    descripcionComputo: cfg.descripcionComputo,
    familia: 'empacadura_espirometalica',
    blueprintKind: 'spiral_gasket',
    imageSrc: CATALOG_IMAGES.flangeIsolation,
    imageAlt: `Empacadura espirometálica ASME B16.20 AISI 304L con anillo centrador y relleno de grafito para ${cfg.nps}`,
    nps: cfg.nps,
    clase: 'Clase 150 RF · ASME B16.20',
    cantidadComputo: cfg.cantidad,
    unidad: 'und.',
    pesoAproxKg: cfg.nps.includes('8') ? 0.52 : 0.14,
    normas: ['ASME B16.20', 'ASME B16.5 Class 150', 'API 601'],
    materiales: [
      { parte: 'Devanado metálico (fleje)', especificacion: 'Acero inoxidable austenítico AISI 304L' },
      { parte: 'Relleno sellador', especificacion: 'Grafito flexible de alta pureza (≥ 95% C) / servicio hidrocarburos y espuma' },
      { parte: 'Anillo centrador externo', especificacion: 'Acero al carbono pintado (código color amarillo/verde ASME) o AISI 304L' },
      { parte: 'Anillo interno (opcional)', especificacion: 'AISI 304L (recomendado en servicio de alta velocidad o corrosivo)' },
    ],
    dimensiones: [
      { label: 'ID anillo interno (d1)', valorIn: cfg.d1In, valorMm: `${cfg.d1Mm} mm` },
      { label: 'ID elemento sellador (d2)', valorIn: '—', valorMm: `${cfg.d2Mm} mm` },
      { label: 'OD elemento sellador (d3)', valorIn: '—', valorMm: `${cfg.d3Mm} mm` },
      { label: 'OD anillo centrador (d4)', valorIn: cfg.d4In, valorMm: `${cfg.d4Mm} mm` },
      { label: 'Espesor anillo / devanado', valorIn: '1/8" comprimida (0.175" libre)', valorMm: '3.0–3.3 mm anillo / 4.45 mm devanado' },
      { label: 'Aplicación', valorIn: cfg.uso, valorMm: `${cfg.cantidad} und.` },
    ],
    componentes: [
      {
        id: `${cfg.codigo}-swg`,
        nombre: `Empacadura espirometálica ${cfg.nps} Cl. 150 RF`,
        especificacion: `ASME B16.20 · d4=${cfg.d4Mm} mm · 1/8" comp.`,
        material: 'AISI 304L / Grafito flexible',
        unidad: 'pza',
        cantidadPorUnidad: 1,
        categoriaBom: 'Empacaduras',
      },
    ],
    certificados: [
      'Certificado MTR 3.1 de fleje AISI 304L',
      'Marcaje troquelado en anillo externo (ASME B16.20, tamaño, clase, material)',
    ],
    recomendacionCompra: `Suministrar ${cfg.cantidad} empacadura(s) espirometálica(s) ${cfg.nps} Clase 150 RF bajo ASME B16.20, devanado AISI 304L + relleno grafito flexible, espesor nominal comprimido 1/8", con anillo centrador externo (marcado troquelado).`,
  };
}

function makeCathodicKitItem(cfg: {
  codigo: string;
  nps: string;
  odIn: string;
  odMm: string;
  bcdIn: string;
  bcdMm: string;
  holeDiaIn: string;
  holes: number;
  boltDiaIn: string;
  cantidad: number;
}): CatalogEquipmentItem {
  return {
    codigo: cfg.codigo,
    capitulo: '6.3',
    capituloTitulo: CATALOG_CHAPTERS[0].titulo,
    nombre: `Kit de aislamiento catódico Tipo E para brida ${cfg.nps} Cl. 150`,
    descripcionComputo: `kit de aislamiento catódico para ${cfg.nps}`,
    familia: 'aislamiento_catodico',
    blueprintKind: 'cathodic_kit',
    imageSrc: CATALOG_IMAGES.flangeIsolation,
    imageAlt: `Kit de aislamiento catódico Tipo E G10/PTFE con camisas y arandelas aislantes para brida ${cfg.nps} Clase 150`,
    nps: cfg.nps,
    clase: 'Clase 150 RF · Tipo E (Cara completa)',
    cantidadComputo: cfg.cantidad,
    unidad: 'und.',
    pesoAproxKg: cfg.nps.includes('16') ? 3.4 : cfg.nps.includes('14') ? 2.6 : 1.35,
    normas: ['API RP 651', 'NACE SP0169 / SP0286', 'ASME B16.5 Class 150', 'NEMA G10 / FR4'],
    materiales: [
      { parte: 'Empacadura aislante Tipo E', especificacion: 'Retenedor NEMA G10 (resina epóxica reforzada con fibra de vidrio) espesor 1/8" + anillo sello interno PTFE virgen activado' },
      { parte: 'Camisas aislantes (sleeves)', especificacion: 'G10 o Mylar® alta rigidez dieléctrica, espesor de pared 1/32" (0.8 mm)' },
      { parte: 'Arandelas aislantes', especificacion: 'NEMA G10 de 1/8" (3.2 mm) — 2 por espárrago' },
      { parte: 'Arandelas metálicas respaldo', especificacion: 'Acero cincado / SS 304 de 1/8" (3.2 mm) — 2 por espárrago (evitan punzonamiento)' },
    ],
    dimensiones: [
      { label: 'OD empacadura Tipo E (full face)', valorIn: cfg.odIn, valorMm: `${cfg.odMm} mm` },
      { label: 'Círculo de pernos (BCD)', valorIn: cfg.bcdIn, valorMm: `${cfg.bcdMm} mm` },
      { label: 'Agujeros / Ø perforación', valorIn: `${cfg.holes} × ${cfg.holeDiaIn}`, valorMm: `${cfg.holes} agujeros` },
      { label: 'Diámetro espárrago compatible', valorIn: cfg.boltDiaIn, valorMm: `Camisa ID ${cfg.boltDiaIn}` },
      { label: 'Espesor empacadura / arandelas', valorIn: '1/8" cada elemento', valorMm: '3.2 mm (pared camisa 0.8 mm)' },
      { label: 'Rigidez dieléctrica / absorción agua', valorIn: '700–800 V/mil', valorMm: '28–31 kV/mm · < 0.1% agua' },
    ],
    componentes: [
      {
        id: `${cfg.codigo}-gask`,
        nombre: `Empacadura dieléctrica Tipo E G10/PTFE ${cfg.nps} Cl. 150`,
        especificacion: `OD ${cfg.odIn} · Espesor 1/8" · Cara completa`,
        material: 'NEMA G10 + sello PTFE',
        unidad: 'pza',
        cantidadPorUnidad: 1,
        categoriaBom: 'Aislamiento Catódico',
      },
      {
        id: `${cfg.codigo}-slv`,
        nombre: `Camisa aislante para perno ${cfg.boltDiaIn} (${cfg.nps})`,
        especificacion: 'Pared 1/32" (0.8 mm) · Longitud según bridas + empacadura',
        material: 'G10 / Mylar®',
        unidad: 'pza',
        cantidadPorUnidad: cfg.holes,
        categoriaBom: 'Aislamiento Catódico',
      },
      {
        id: `${cfg.codigo}-iwash`,
        nombre: `Arandela aislante G10 Ø ${cfg.boltDiaIn}`,
        especificacion: 'Espesor 1/8" (3.2 mm) — 2 por espárrago',
        material: 'NEMA G10',
        unidad: 'pza',
        cantidadPorUnidad: cfg.holes * 2,
        categoriaBom: 'Aislamiento Catódico',
      },
      {
        id: `${cfg.codigo}-mwash`,
        nombre: `Arandela metálica de respaldo Ø ${cfg.boltDiaIn}`,
        especificacion: 'Espesor 1/8" (3.2 mm) — 2 por espárrago',
        material: 'Acero cincado / SS 304',
        unidad: 'pza',
        cantidadPorUnidad: cfg.holes * 2,
        categoriaBom: 'Tuercas y Arandelas',
      },
    ],
    certificados: [
      'Certificado de rigidez dieléctrica G10 (≥ 700 V/mil) y resistencia compresiva (≥ 50,000 psi)',
      'Prueba de aislamiento eléctrico en sitio con Megger / checker RF (> 1 MΩ antes de energizar PC)',
      'Certificado dimensional de coincidencia con brida ASME B16.5 / B16.47',
    ],
    recomendacionCompra: `Suministrar ${cfg.cantidad} kit completo de aislamiento catódico Tipo E (cara completa) para brida ${cfg.nps} Clase 150 (${cfg.holes} pernos ${cfg.boltDiaIn}), compuesto por: 1 empacadura G10/PTFE 1/8", ${cfg.holes} camisas aislantes 1/32", ${cfg.holes * 2} arandelas aislantes G10 1/8" y ${cfg.holes * 2} arandelas metálicas respaldo SS304/cincadas 1/8". Verificar patrón de brida en campo antes de fabricar.`,
    alertaTecnica: {
      nivel: cfg.nps.includes('14') || cfg.nps.includes('16') ? 'alta' : 'media',
      titulo: `Validar patrón de brida y longitud de pernos en ${cfg.nps}`,
      detalle: `Se calcula con ASME B16.5 Clase 150 (${cfg.holes} pernos ${cfg.boltDiaIn}). En boquillas grandes (14"/16") debe confirmarse si la brida es Serie A o B, y sumar ~1/2" a la longitud del espárrago por las 4 arandelas (2 aislantes + 2 metálicas).`,
      accionSugerida: 'Verificar OD, BCD y Nº de perforaciones en el TK 23-01 antes de emitir orden de compra definitiva.',
    },
  };
}

function makeValveItem(cfg: {
  codigo: string;
  capitulo: '6.4' | '6.5' | '6.7';
  nombreBase: string;
  descripcionComputo: string;
  familia: 'valvula_alivio' | 'valvula_compuerta' | 'valvula_bola' | 'valvula_retencion';
  nps: string;
  clase: string;
  cantidad: number;
  pesoKg: number;
  ftfIn: string;
  ftfMm: string;
  flangeOdIn: string;
  flangeOdMm: string;
  bcdIn: string;
  holes: string;
  heightIn: string;
  torqueRef: string;
  alerta?: CatalogEquipmentItem['alertaTecnica'];
}): CatalogEquipmentItem {
  const chapterObj = CATALOG_CHAPTERS.find((c) => c.codigo === cfg.capitulo)!;
  const imgMap = {
    valvula_alivio: CATALOG_IMAGES.reliefValve,
    valvula_compuerta: CATALOG_IMAGES.gateValve,
    valvula_bola: CATALOG_IMAGES.ballValve,
    valvula_retencion: CATALOG_IMAGES.checkValve,
  } as const;
  const bpMap = {
    valvula_alivio: 'relief_valve',
    valvula_compuerta: 'gate_valve',
    valvula_bola: 'ball_valve',
    valvula_retencion: 'check_valve',
  } as const;
  const normasMap = {
    valvula_alivio: ['API Std 526 / 527', 'API Std 576', 'ASME BPVC Sec. VIII', 'ASME B16.11 (SW)'],
    valvula_compuerta: cfg.nps.includes('1"')
      ? ['API Std 602', 'ASME B16.34', 'ASME B16.11 (SW)', 'API Std 598']
      : ['API Std 600', 'ASME B16.34', 'ASME B16.10', 'ASME B16.5', 'API Std 598'],
    valvula_bola: ['API Std 6D / 608', 'API Std 607 (Fire-Safe)', 'ASME B16.10', 'ASME B16.5', 'API Std 598'],
    valvula_retencion: ['API Std 594 / BS 1868', 'ASME B16.34', 'ASME B16.10', 'ASME B16.5', 'API Std 598'],
  } as const;

  const isMaint = cfg.capitulo === '6.5';
  const isInstall = cfg.capitulo === '6.7';
  const isPSV = cfg.familia === 'valvula_alivio';

  const componentes: SubComponentSpec[] = isMaint
    ? isPSV
      ? [
          {
            id: `${cfg.codigo}-psv-kit`,
            nombre: 'Kit sellos y resortes inspección PSV Ø 1"',
            especificacion: 'Boquilla/disco acero inox, empaque tapa y sello de calibración plomo',
            material: 'AISI 316 / Grafito / Alambre inox',
            unidad: 'kit',
            cantidadPorUnidad: 1,
            categoriaBom: 'Kits de Mantenimiento',
          },
          {
            id: `${cfg.codigo}-psv-tag`,
            nombre: 'Placa metálica de calibración 225 psig',
            especificacion: 'Acero inox grabada con TAG, presión ajuste, fecha y próx. calib.',
            material: 'AISI 304',
            unidad: 'pza',
            cantidadPorUnidad: 1,
            categoriaBom: 'Accesorios de Montaje',
          },
        ]
      : [
          {
            id: `${cfg.codigo}-pack`,
            nombre: `Juego empaquetadura de vástago grafito (${cfg.nps})`,
            especificacion: 'Anillos moldeados grafito flexible API 622 (bajas emisiones)',
            material: 'Grafito trenzado con hilo Inconel®',
            unidad: 'jgo',
            cantidadPorUnidad: 1,
            categoriaBom: 'Kits de Mantenimiento',
          },
          {
            id: `${cfg.codigo}-bgask`,
            nombre: `Empacadura de bonete / tapa (${cfg.nps})`,
            especificacion:
              cfg.familia === 'valvula_bola'
                ? 'Junta de cuerpo y sellos asiento RPTFE/PTFE + anillo fire-safe'
                : 'Espirometálica AISI 304L/grafito o lámina grafito reforzada',
            material: cfg.familia === 'valvula_bola' ? 'RPTFE / Grafito' : 'AISI 304L / Grafito',
            unidad: 'pza',
            cantidadPorUnidad: 1,
            categoriaBom: 'Empacaduras',
          },
          {
            id: `${cfg.codigo}-lap`,
            nombre: `Insumos lapidado, limpieza y pintura anticorrosiva (${cfg.nps})`,
            especificacion: 'Pasta abrasiva SiC, solvente dieléctrico, imprimante/esmalte PDVSA',
            material: 'Consumibles de taller API 598',
            unidad: 'kit',
            cantidadPorUnidad: 1,
            categoriaBom: 'Kits de Mantenimiento',
          },
        ]
    : isInstall
      ? [
          {
            id: `${cfg.codigo}-tag`,
            nombre: `Etiqueta metálica TAG y precinto seguridad (${cfg.nps})`,
            especificacion: 'Aluminio anodizado / SS 304 con cadena de fijación',
            material: 'AISI 304',
            unidad: 'pza',
            cantidadPorUnidad: 1,
            categoriaBom: 'Accesorios de Montaje',
          },
          {
            id: `${cfg.codigo}-lube`,
            nombre: `Dosis grasa anti-agarrotante y pintura retoque (${cfg.nps})`,
            especificacion: 'Lubricante MoS2 (K=0.17) + retoque tuercas/caras',
            material: 'Consumible montaje',
            unidad: 'lote',
            cantidadPorUnidad: 1,
            categoriaBom: 'Accesorios de Montaje',
          },
        ]
      : [
          {
            id: `${cfg.codigo}-cap`,
            nombre: `Tapas plásticas protectoras de brida/extremos (${cfg.nps})`,
            especificacion: 'Polietileno HD para resguardo de cara serrada RF en traslado',
            material: 'PEAD',
            unidad: 'par',
            cantidadPorUnidad: 1,
            categoriaBom: 'Accesorios de Montaje',
          },
          {
            id: `${cfg.codigo}-idtag`,
            nombre: `Tarjeta de identificación desmontaje/taller (${cfg.nps})`,
            especificacion: 'TAG, posición en TK 23-01, condición de retiro',
            material: 'Plástico resistente a hidrocarburos',
            unidad: 'pza',
            cantidadPorUnidad: 1,
            categoriaBom: 'Accesorios de Montaje',
          },
        ];

  const materiales = isPSV
    ? [
        { parte: 'Cuerpo / bonete', especificacion: 'Acero forjado ASTM A105 / WCB, extremos socket weld (SW) Ø 1"' },
        { parte: 'Tobera y disco', especificacion: 'Acero inoxidable AISI 316 endurecido (lapidado espejo)' },
        { parte: 'Resorte calibrado', especificacion: 'Acero aleado/cromado para rango 50–300 psi (set 225 psig)' },
        { parte: 'Palanca / capuchón', especificacion: 'Palanca de levante manual con precinto de plomo calibrado' },
      ]
    : [
        { parte: 'Cuerpo y bonete/tapa', especificacion: 'Acero al carbono fundido ASTM A216 Gr. WCB (forjado A105 en Ø 1")' },
        {
          parte: 'Trim / internos',
          especificacion:
            cfg.familia === 'valvula_bola'
              ? 'Esfera maciza AISI 316 espejo + asientos RPTFE/PTFE (fire-safe API 607)'
              : cfg.familia === 'valvula_retencion'
                ? 'Clapeta/disco y bisagra Trim 8 (AISI 410 / recub. Stellite®)'
                : 'Cuña flexible y asientos Trim 8 (13% Cr AISI 410 + Stellite® 6)',
        },
        { parte: 'Vástago / empaquetadura', especificacion: 'AISI 410/316 + anillos de grafito flexible trenzado API 622' },
        { parte: 'Tornillería bonete', especificacion: 'Espárragos ASTM A193 Gr. B7 / tuercas ASTM A194 Gr. 2H' },
      ];

  const dimensiones: DimensionRow[] = [
    { label: 'Diámetro nominal / conexión', valorIn: `${cfg.nps} · ${cfg.clase}`, valorMm: `Cara-a-cara: ${cfg.ftfMm} mm` },
    { label: 'Longitud cara a cara (ASME B16.10)', valorIn: cfg.ftfIn, valorMm: `${cfg.ftfMm} mm` },
    { label: 'OD brida / extremo', valorIn: cfg.flangeOdIn, valorMm: `${cfg.flangeOdMm} mm`, nota: cfg.holes },
    { label: 'Círculo de pernos (BCD)', valorIn: cfg.bcdIn, valorMm: cfg.bcdIn === 'N/A (SW)' ? 'Soldadura enchufe' : 'Ver tabla B16.5' },
    { label: 'Altura total aprox. (H)', valorIn: cfg.heightIn, valorMm: 'Referencial (verificar en campo)' },
    { label: 'Peso unitario estimado', valorIn: `${(cfg.pesoKg * 2.2046).toFixed(1)} lb`, valorMm: `${cfg.pesoKg} kg` },
  ];

  const phasePrefix =
    cfg.capitulo === '6.4'
      ? 'Desmontaje de '
      : cfg.capitulo === '6.5'
        ? 'Mantenimiento de '
        : 'Instalación de ';

  return {
    codigo: cfg.codigo,
    capitulo: cfg.capitulo,
    capituloTitulo: chapterObj.titulo,
    nombre: `${phasePrefix}${cfg.nombreBase}`,
    descripcionComputo: cfg.descripcionComputo,
    familia: cfg.familia,
    blueprintKind: bpMap[cfg.familia],
    imageSrc: imgMap[cfg.familia],
    imageAlt: `${cfg.nombreBase} ${cfg.clase} — referencia visual industrial`,
    nps: cfg.nps,
    clase: cfg.clase,
    cantidadComputo: cfg.cantidad,
    unidad: 'und.',
    pesoAproxKg: cfg.pesoKg,
    torqueRef: cfg.torqueRef,
    normas: [...normasMap[cfg.familia]],
    materiales,
    dimensiones,
    componentes,
    certificados: isMaint
      ? isPSV
        ? [
            'Certificado de calibración y prueba pop-test a 225 psig (API 576 / API 527)',
            'Acta de hermeticidad en asiento (prueba burbuja / presión 90% del set)',
            'Precinto y etiqueta metálica con fecha y vigencia',
          ]
        : [
            'Protocolo de prueba hidrostática cuerpo y asiento (API 598)',
            'Registro dimensional de desgaste y lapidado de asientos',
            'Acta de entrega-recepción firmada por PDVSA y contratista',
          ]
      : isInstall
        ? [
            'Protocolo de torque controlado en estrella (ASME PCC-1)',
            'Prueba de estanqueidad en línea y verificación de alineación',
          ]
        : [
            'Registro fotográfico y hoja de TAG previo al desmontaje',
            'Verificación de aislamiento/energía cero (SAS/LOTO) antes de intervenir',
          ],
    recomendacionCompra: isMaint
      ? `Contratar servicio de mantenimiento mayor en banco + kits de sellos/empaquetaduras para ${cfg.cantidad} und. de ${cfg.nombreBase} (${cfg.clase}) con prueba API ${isPSV ? '576/527 (225 psig)' : '598'} certificada.`
      : isInstall
        ? `Incluir accesorios de montaje (etiquetas TAG, lubricante MoS2, retoque pintura y control de torque PCC-1) para ${cfg.cantidad} und. de ${cfg.nombreBase} (${cfg.clase}). Verificar que espárragos y empacaduras correspondan al Cap. 6.3.`
        : `Prever tapas protectoras de brida, izaje certificado (peso aprox. ${cfg.pesoKg} kg/und.) y etiquetas TAG para desmontar ${cfg.cantidad} und. de ${cfg.nombreBase} (${cfg.clase}).`,
    alertaTecnica: cfg.alerta,
  };
}

function makeRuptureDiscItem(cfg: {
  codigo: string;
  capitulo: '6.6' | '6.7';
  descripcionComputo: string;
}): CatalogEquipmentItem {
  const isSupply = cfg.capitulo === '6.6';
  const chapterObj = CATALOG_CHAPTERS.find((c) => c.codigo === cfg.capitulo)!;
  return {
    codigo: cfg.codigo,
    capitulo: cfg.capitulo,
    capituloTitulo: chapterObj.titulo,
    nombre: isSupply
      ? 'Suministro disco de ruptura Ø 8" (19–23 psi) con porta disco'
      : 'Instalación disco de ruptura Ø 8" (19–23 psi) con porta disco',
    descripcionComputo: cfg.descripcionComputo,
    familia: 'disco_ruptura',
    blueprintKind: 'rupture_disc',
    imageSrc: CATALOG_IMAGES.ruptureDisc,
    imageAlt: 'Disco de ruptura industrial Ø 8 pulgadas (19 a 23 psi) con porta disco inserto en acero inoxidable para brida Clase 150 RF',
    nps: '8"',
    clase: 'Clase 150 RF · 19–23 psig @ 72 °F',
    cantidadComputo: 1,
    unidad: 'und.',
    pesoAproxKg: 14.5,
    torqueRef: '150–200 ft-lb (bridas) · Pre-torque holder según fabricante',
    normas: ['ASME BPVC Sec. VIII Div. 1 (UD Stamp)', 'ASME B16.5 Class 150', 'ISO 4126-2', 'API Std 520'],
    materiales: [
      { parte: 'Disco de ruptura (membrana)', especificacion: 'Acero inoxidable AISI 316L (o Inconel® 625 / Monel según fluido espuma/vapor)' },
      { parte: 'Porta disco inserto (2 piezas)', especificacion: 'Anillo entrada + anillo salida en AISI 316L o acero al carbono CS con sellos RF' },
      { parte: 'Etiqueta / lengüeta de flujo', especificacion: 'AISI 316 soldada con láser indicando presión burst, lote, fecha y flecha sentido de flujo' },
      { parte: 'Empacaduras de sello (2 und.)', especificacion: 'PTFE / grafito flexible compatibles con brida 8" Cl. 150 RF' },
    ],
    dimensiones: [
      { label: 'Tamaño nominal / brida compatible', valorIn: '8" Class 150 RF', valorMm: 'DN 200 (PN 20)' },
      { label: 'Presión de ruptura calibrada', valorIn: '19–23 psig @ 72 °F', valorMm: '1.31–1.59 bar(g)', nota: 'Tolerancia típica ±5% bajo ASME Sec. VIII' },
      { label: 'OD porta disco inserto (centrado)', valorIn: '~11.00" (entre pernos)', valorMm: '~279 mm', nota: 'Encaja dentro del BCD 11.75" (8 agujeros)' },
      { label: 'Altura total cara-a-cara holder (H)', valorIn: '2.0"–4-1/16"', valorMm: '51–103 mm', nota: 'Perfil bajo Fike/BS&B ~2–3"; Zook RAH 4-1/16"' },
      { label: 'Peso conjunto aprox.', valorIn: '~32 lb', valorMm: '~14.5 kg' },
    ],
    componentes: [
      {
        id: `${cfg.codigo}-disc`,
        nombre: 'Disco de ruptura Ø 8" calibrado 19–23 psig',
        especificacion: 'Acción inversa / ranurado en cruz · AISI 316L · Con etiqueta de flujo',
        material: 'AISI 316L',
        unidad: 'pza',
        cantidadPorUnidad: 1,
        categoriaBom: 'Disco y Porta Disco',
      },
      {
        id: `${cfg.codigo}-holder`,
        nombre: 'Porta disco inserto 2 piezas Ø 8" Cl. 150 RF',
        especificacion: 'Anillo entrada + salida mecanizados, tornillos de pre-torque',
        material: 'AISI 316L / CS',
        unidad: 'jgo',
        cantidadPorUnidad: 1,
        categoriaBom: 'Disco y Porta Disco',
      },
      {
        id: `${cfg.codigo}-gask`,
        nombre: 'Empacadura de brida para montaje porta disco Ø 8"',
        especificacion: '2 piezas (entrada y salida) Cl. 150 RF',
        material: 'PTFE / Grafito / SS 304L',
        unidad: 'par',
        cantidadPorUnidad: 1,
        categoriaBom: 'Empacaduras',
      },
      {
        id: `${cfg.codigo}-longstud`,
        nombre: 'Espárragos extra largos Ø 3/4" × 7"–8-1/2" B7/2H (VERIFICAR H)',
        especificacion: 'Requeridos en reemplazo de 4-1/2" por espesor del porta disco',
        material: 'ASTM A193 B7 / A194 2H',
        unidad: 'pza',
        cantidadPorUnidad: 8,
        categoriaBom: 'Espárragos y Pernos',
      },
    ],
    certificados: [
      'Certificado oficial de prueba de estallido de lote (ASME Sec. VIII Div. 1 / UD Stamp)',
      'Certificado MTR 3.1 del disco y porta disco',
      'Registro fotográfico de flecha de flujo antes de apretar bridas',
    ],
    recomendacionCompra: isSupply
      ? 'Suministrar 1 conjunto completo de disco de ruptura Ø 8" (DN200) para brida ASME B16.5 Class 150 RF, presión calibrada 19 a 23 psig @ 72 °F, con porta disco inserto de 2 piezas pre-torquedo, 2 empacaduras y 8 espárragos B7 extra largos según altura H confirmada en hoja de datos del fabricante (BS&B, Fike o Zook).'
      : 'Verificar sentido de flujo en la lengüeta metálica, asentar disco sin deformaciones en el porta disco pre-torqueado, instalar entre bridas 8" Cl. 150 RF usando espárragos extra largos lubricados (K=0.17) y aplicar secuencia en estrella ASME PCC-1.',
    alertaTecnica: {
      nivel: 'alta',
      titulo: 'Confirmar longitud de espárragos extra largos y disco de repuesto',
      detalle:
        'El porta disco Ø 8" añade 2" a 4-1/16" entre bridas; los espárragos estándar de 4-1/2" (6.3.7) resultan cortos. Adicionalmente se recomienda evaluar la compra de 1 disco adicional de repuesto (mismo lote) para contingencia durante prueba.',
      accionSugerida: 'Confirmar marca/modelo del porta disco antes de cortar espárragos extra largos.',
    },
  };
}

export const VALVES_FLANGES_CATALOG: CatalogEquipmentItem[] = [
  // === 6.3 SUMINISTROS DE ACCESORIOS DE JUNTAS BRIDADAS Y AISLAMIENTO CATÓDICO ===
  makeStudItem({
    codigo: '6.3.1',
    descripcionComputo:
      'Espárragos Ø 5/8" x 3-3/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en bridas de válvulas compuerta del sistema de bajo-bajo de NPS 2"',
    nps: '2"',
    dia: '5/8"',
    thread: '5/8"-11 UNC',
    len: '3-3/4"',
    lenMm: '95.3',
    diaMm: '15.88',
    cantidad: 24,
    uso: '6 juntas bridadas × 4 espárragos (válvulas sistema bajo-bajo)',
    torque: '90–120 ft-lb',
    pesoUnitKg: 0.24,
    bcdMm: '120.7',
    holes: '4 agujeros Ø 3/4"',
  }),
  makeStudItem({
    codigo: '6.3.2',
    descripcionComputo:
      'Espárragos Ø 7/8" x 4-3/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvula de venteo de NPS 10"',
    nps: '10"',
    dia: '7/8"',
    thread: '7/8"-9 UNC',
    len: '4-3/4"',
    lenMm: '120.7',
    diaMm: '22.23',
    cantidad: 12,
    uso: '1 junta bridada × 12 espárragos (válvula venteo NPS 10")',
    torque: '240–320 ft-lb',
    pesoUnitKg: 0.62,
    bcdMm: '362.0',
    holes: '12 agujeros Ø 1"',
  }),
  makeStudItem({
    codigo: '6.3.3',
    descripcionComputo:
      'Espárragos Ø 5/8" x 4-3/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvula de venteo de NPS 12"',
    nps: '12"',
    dia: '5/8"',
    thread: '5/8"-11 UNC',
    len: '4-3/4"',
    lenMm: '120.7',
    diaMm: '15.88',
    cantidad: 12,
    uso: '1 junta bridada × 12 espárragos (válvula venteo NPS 12")',
    torque: '90–120 ft-lb',
    pesoUnitKg: 0.30,
    bcdMm: '431.8',
    holes: '12 agujeros (ASME B16.5 = Ø 1")',
    alerta: {
      nivel: 'alta',
      titulo: 'Discrepancia de diámetro: Ø 5/8" vs estándar Ø 7/8"',
      detalle:
        'Una brida estándar ASME B16.5 Clase 150 de NPS 12" tiene 12 perforaciones de Ø 1" y lleva espárragos Ø 7/8"-9 UNC × 4-3/4", no Ø 5/8".',
      accionSugerida: 'Medir el diámetro de perforación y perno existente en la válvula de venteo NPS 12" antes de emitir la compra.',
    },
  }),
  makeStudItem({
    codigo: '6.3.4',
    descripcionComputo:
      'Espárragos Ø 1" x 5-1/4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H para válvula de compuerta de NPS 14"',
    nps: '14"',
    dia: '1"',
    thread: '1"-8 UN',
    len: '5-1/4"',
    lenMm: '133.4',
    diaMm: '25.40',
    cantidad: 24,
    uso: '2 juntas bridadas × 12 espárragos (válvula compuerta NPS 14")',
    torque: '360–480 ft-lb',
    pesoUnitKg: 0.92,
    bcdMm: '476.3',
    holes: '12 agujeros Ø 1-1/8"',
    alerta: {
      nivel: 'media',
      titulo: 'Confirmar longitud si se intercala kit catódico 6.3.16',
      detalle:
        'El kit catódico Tipo E agrega 1/8" empacadura + 2 arandelas aislantes + 2 metálicas (~1/2" total). Verificar que 5-1/4" deje al menos 2 hilos salientes fuera de cada tuerca 2H.',
      accionSugerida: 'Si se instala kit catódico en esa junta, considerar longitud 5-3/4"–6".',
    },
  }),
  makeStudItem({
    codigo: '6.3.5',
    descripcionComputo:
      'Espárragos Ø 1" x 5-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H para válvula de compuerta de NPS 16"',
    nps: '16"',
    dia: '1"',
    thread: '1"-8 UN',
    len: '5-1/2"',
    lenMm: '139.7',
    diaMm: '25.40',
    cantidad: 32,
    uso: '2 juntas bridadas × 16 espárragos (válvula compuerta NPS 16")',
    torque: '360–480 ft-lb',
    pesoUnitKg: 0.96,
    bcdMm: '539.8',
    holes: '16 agujeros Ø 1-1/8"',
    alerta: {
      nivel: 'media',
      titulo: 'Confirmar longitud si se intercala kit catódico 6.3.17',
      detalle:
        'Verificar que 5-1/2" permita mínimo 2 hilos libres después de cada tuerca al sumar arandelas aislantes G10 y metálicas de respaldo.',
      accionSugerida: 'Considerar 6" en la junta aislada eléctricamente.',
    },
  }),
  makeStudItem({
    codigo: '6.3.6',
    descripcionComputo:
      'Espárragos Ø 3/4" x 4" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvulas de compuerta y de bola de NPS 6"',
    nps: '6"',
    dia: '3/4"',
    thread: '3/4"-10 UNC',
    len: '4"',
    lenMm: '101.6',
    diaMm: '19.05',
    cantidad: 32,
    uso: '4 juntas bridadas × 8 espárragos (compuerta + bola NPS 6")',
    torque: '150–200 ft-lb',
    pesoUnitKg: 0.39,
    bcdMm: '241.3',
    holes: '8 agujeros Ø 7/8"',
  }),
  makeStudItem({
    codigo: '6.3.7',
    descripcionComputo:
      'Espárragos Ø 3/4" x 4-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H en válvulas de compuerta y de retención de NPS 8"',
    nps: '8"',
    dia: '3/4"',
    thread: '3/4"-10 UNC',
    len: '4-1/2"',
    lenMm: '114.3',
    diaMm: '19.05',
    cantidad: 40,
    uso: '5 juntas bridadas × 8 espárragos (compuerta, check y espuma NPS 8")',
    torque: '150–200 ft-lb',
    pesoUnitKg: 0.43,
    bcdMm: '298.5',
    holes: '8 agujeros Ø 7/8"',
    alerta: {
      nivel: 'media',
      titulo: 'No alcanza para el porta disco de ruptura Ø 8"',
      detalle:
        'Para la junta con porta disco (6.6.1 / 6.7.10) se necesitan 8 espárragos B7 extra largos (~7"–8-1/2"), además de confirmar la longitud en la junta con kit catódico 6.3.15.',
      accionSugerida: 'Añadir 8 espárragos extra largos según fabricante del porta disco.',
    },
  }),
  makeHexBoltItem({
    codigo: '6.3.8',
    descripcionComputo:
      'Pernos hexagonales de Ø 3/4" x 3-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H bocas de visita de NPS 24" del cuerpo y techo del tanque',
    nps: '24" MH',
    cantidad: 146,
    bocas: '5 bocas × 28 pernos API 650 = 140 (+ 6 repuestos)',
    alerta: {
      nivel: 'media',
      titulo: 'Conteo 146 und. (+6 sobre teórico de 5 × 28)',
      detalle:
        'Bajo API 650, una boca de visita de 24" utiliza 28 pernos (140 en 5 bocas). Las 6 und. extra equivalen al ~4% de repuesto o variación en techo.',
      accionSugerida: 'Verificar conteo de agujeros en las 5 tapas antes de reducir o mantener la reserva.',
    },
  }),
  makeHexBoltItem({
    codigo: '6.3.9',
    descripcionComputo:
      'Pernos hexagonales de Ø 3/4" x 3-1/2" material ASTM A-193 Gr B7 y material de las tuercas ASTM A-194 2H bocas de visita de NPS 30" del cuerpo del tanque',
    nps: '30" MH',
    cantidad: 42,
    bocas: '1 boca × 42 pernos API 650 exactos',
  }),
  makeFiberGasketItem({
    codigo: '6.3.10',
    descripcionComputo:
      'Empacaduras de fibra comprimidas de 1/8" de espesor para bocas de visita de NPS 24" del cuerpo y techo del tanque',
    nps: '24" MH',
    idIn: '24.00"',
    idMm: '609.6',
    odIn: '29.38" (29-3/8")',
    odMm: '746.3',
    bcdIn: '30.25" (30-1/4")',
    bcdMm: '768.4',
    holes: 28,
    cantidad: 5,
  }),
  makeFiberGasketItem({
    codigo: '6.3.11',
    descripcionComputo:
      'Empacaduras de fibra comprimidas de 1/8" de espesor para bocas de visita de NPS 30" del cuerpo del tanque',
    nps: '30" MH',
    idIn: '30.00"',
    idMm: '762.0',
    odIn: '35.38" (35-3/8")',
    odMm: '898.7',
    bcdIn: '36.25" (36-1/4")',
    bcdMm: '920.8',
    holes: 42,
    cantidad: 1,
    alerta: {
      nivel: 'media',
      titulo: 'Espesor confirmado: 1/8" (3.2 mm)',
      detalle: 'Verificado directamente contra documento contractual GTEC-IM-ET-2023-009 Rev. 4.',
      accionSugerida: 'Solicitar en una sola pieza (anillo continuo cortado en CNC).',
    },
  }),
  makeSpiralGasketItem({
    codigo: '6.3.12',
    descripcionComputo:
      'Empacaduras espirometálicas AISI SS 304 L de 1/8" de espesor para bridas de NPS 2"',
    nps: '2"',
    d1Mm: '55.6',
    d2Mm: '69.9',
    d3Mm: '85.9',
    d4Mm: '104.9',
    d1In: '2.19"',
    d4In: '4.13"',
    cantidad: 5,
    uso: 'Bridas de proceso / líneas NPS 2" Cl. 150 RF',
  }),
  makeSpiralGasketItem({
    codigo: '6.3.13',
    descripcionComputo:
      'Empacaduras espirometálicas AISI SS 304 L de 1/8" de espesor para la tubería de NPS 8" del sistema de espuma',
    nps: '8"',
    d1Mm: '215.9',
    d2Mm: '233.4',
    d3Mm: '263.7',
    d4Mm: '279.4',
    d1In: '8.50"',
    d4In: '11.00"',
    cantidad: 4,
    uso: 'Tubería y válvulas sistema contra incendios / espuma NPS 8"',
  }),
  makeSpiralGasketItem({
    codigo: '6.3.14',
    descripcionComputo:
      'Empacaduras espirometálicas AISI SS 304 L de 1/8" de espesor en válvula de compuerta de NPS 2" del sistema de medición bajo bajo',
    nps: '2"',
    d1Mm: '55.6',
    d2Mm: '69.9',
    d3Mm: '85.9',
    d4Mm: '104.9',
    d1In: '2.19"',
    d4In: '4.13"',
    cantidad: 4,
    uso: 'Válvulas compuerta sistema de medición bajo-bajo NPS 2"',
  }),
  makeCathodicKitItem({
    codigo: '6.3.15',
    nps: '8"',
    odIn: '13.50"',
    odMm: '342.9',
    bcdIn: '11.75"',
    bcdMm: '298.5',
    holeDiaIn: '7/8"',
    holes: 8,
    boltDiaIn: '3/4"',
    cantidad: 1,
  }),
  makeCathodicKitItem({
    codigo: '6.3.16',
    nps: '14"',
    odIn: '21.00"',
    odMm: '533.4',
    bcdIn: '18.75"',
    bcdMm: '476.3',
    holeDiaIn: '1-1/8"',
    holes: 12,
    boltDiaIn: '1"',
    cantidad: 1,
  }),
  makeCathodicKitItem({
    codigo: '6.3.17',
    nps: '16"',
    odIn: '23.50"',
    odMm: '596.9',
    bcdIn: '21.25"',
    bcdMm: '539.8',
    holeDiaIn: '1-1/8"',
    holes: 16,
    boltDiaIn: '1"',
    cantidad: 1,
  }),

  // === 6.4 DESMONTAJE DE VÁLVULAS ===
  makeValveItem({
    codigo: '6.4.1',
    capitulo: '6.4',
    nombreBase: 'Válvula de alivio (PSV) Ø 1" 800# (225 psig)',
    descripcionComputo: 'Válvulas de alivio Ø 1" 800 # ajustada a 225 psig',
    familia: 'valvula_alivio',
    nps: '1"',
    clase: '800# SW · Set 225 psig',
    cantidad: 2,
    pesoKg: 4.2,
    ftfIn: '~4.5" (SW)',
    ftfMm: '114',
    flangeOdIn: 'SW Ø 1.335"',
    flangeOdMm: '33.9',
    bcdIn: 'N/A (SW)',
    holes: 'Socket Weld (ASME B16.11)',
    heightIn: '~11.5"',
    torqueRef: 'N/A (soldada/roscada SW)',
  }),
  makeValveItem({
    codigo: '6.4.2',
    capitulo: '6.4',
    nombreBase: 'Válvula de compuerta Ø 1" 800#',
    descripcionComputo: 'Válvulas de compuertas de Ø 1" 800 #',
    familia: 'valvula_compuerta',
    nps: '1"',
    clase: '800# SW / API 602',
    cantidad: 4,
    pesoKg: 3.1,
    ftfIn: '4.38" (111 mm)',
    ftfMm: '111',
    flangeOdIn: 'SW Ø 1.335"',
    flangeOdMm: '33.9',
    bcdIn: 'N/A (SW)',
    holes: 'Socket Weld / bonete apernado',
    heightIn: '~7.8" (abierta)',
    torqueRef: 'N/A (SW)',
  }),
  makeValveItem({
    codigo: '6.4.3',
    capitulo: '6.4',
    nombreBase: 'Válvula de compuerta Ø 2" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 2" 150 # WCB',
    familia: 'valvula_compuerta',
    nps: '2"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 19,
    ftfIn: '7.00"',
    ftfMm: '178',
    flangeOdIn: '6.00"',
    flangeOdMm: '152.4',
    bcdIn: '4.75"',
    holes: '4 × Ø 3/4" (pernos 5/8")',
    heightIn: '~16.2" (abierta)',
    torqueRef: '90–120 ft-lb',
  }),
  makeValveItem({
    codigo: '6.4.4',
    capitulo: '6.4',
    nombreBase: 'Válvula de bola Ø 6" 150# WCB',
    descripcionComputo: 'Válvula de bola de Ø 6" 150 # WCB',
    familia: 'valvula_bola',
    nps: '6"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 88,
    ftfIn: '15.50" (corto) / 18.00" (largo)',
    ftfMm: '394 / 457',
    flangeOdIn: '11.00"',
    flangeOdMm: '279.4',
    bcdIn: '9.50"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~14.5" (palanca/engranaje)',
    torqueRef: '150–200 ft-lb',
    alerta: {
      nivel: 'media',
      titulo: 'Confirmar patrón corto vs largo en campo',
      detalle: 'ASME B16.10 contempla 15.50" (patrón corto) o 18.00" (largo) para bolas Ø 6" Cl. 150.',
      accionSugerida: 'Medir cara-a-cara antes de desmontar/sustituir.',
    },
  }),
  makeValveItem({
    codigo: '6.4.5',
    capitulo: '6.4',
    nombreBase: 'Válvula de compuerta Ø 6" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 6" 150 # WCB',
    familia: 'valvula_compuerta',
    nps: '6"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 82,
    ftfIn: '10.50"',
    ftfMm: '267',
    flangeOdIn: '11.00"',
    flangeOdMm: '279.4',
    bcdIn: '9.50"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~31.0" (abierta)',
    torqueRef: '150–200 ft-lb',
  }),
  makeValveItem({
    codigo: '6.4.6',
    capitulo: '6.4',
    nombreBase: 'Válvula de compuerta Ø 8" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 8" 150 # WCB',
    familia: 'valvula_compuerta',
    nps: '8"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 132,
    ftfIn: '11.50"',
    ftfMm: '292',
    flangeOdIn: '13.50"',
    flangeOdMm: '342.9',
    bcdIn: '11.75"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~38.5" (abierta)',
    torqueRef: '150–200 ft-lb',
  }),
  makeValveItem({
    codigo: '6.4.7',
    capitulo: '6.4',
    nombreBase: 'Válvula de retención (Swing Check) Ø 8" 150# WCB',
    descripcionComputo: 'Válvula de retención de Ø 8" 150 # WCB',
    familia: 'valvula_retencion',
    nps: '8"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 118,
    ftfIn: '19.50"',
    ftfMm: '495.3',
    flangeOdIn: '13.50"',
    flangeOdMm: '342.9',
    bcdIn: '11.75"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~18.0" (tapa apernada)',
    torqueRef: '150–200 ft-lb',
  }),
  makeValveItem({
    codigo: '6.4.8',
    capitulo: '6.4',
    nombreBase: 'Válvula de compuerta Ø 14" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 14" 150 # WCB',
    familia: 'valvula_compuerta',
    nps: '14"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 385,
    ftfIn: '15.00"',
    ftfMm: '381',
    flangeOdIn: '21.00"',
    flangeOdMm: '533.4',
    bcdIn: '18.75"',
    holes: '12 × Ø 1-1/8" (pernos 1")',
    heightIn: '~61.0" (requiere grúa)',
    torqueRef: '360–480 ft-lb',
  }),
  makeValveItem({
    codigo: '6.4.9',
    capitulo: '6.4',
    nombreBase: 'Válvula de compuerta Ø 16" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 16" 150 # WCB',
    familia: 'valvula_compuerta',
    nps: '16"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 515,
    ftfIn: '16.00"',
    ftfMm: '406',
    flangeOdIn: '23.50"',
    flangeOdMm: '596.9',
    bcdIn: '21.25"',
    holes: '16 × Ø 1-1/8" (pernos 1")',
    heightIn: '~69.0" (requiere grúa)',
    torqueRef: '360–480 ft-lb',
  }),

  // === 6.5 MANTENIMIENTO DE VÁLVULAS ===
  makeValveItem({
    codigo: '6.5.1',
    capitulo: '6.5',
    nombreBase: 'Válvula de alivio (PSV) Ø 1" (disparo 225 psig)',
    descripcionComputo: 'Válvulas de alivio Ø 1" con disparo a 225 psig',
    familia: 'valvula_alivio',
    nps: '1"',
    clase: '800# SW · Set 225 psig',
    cantidad: 2,
    pesoKg: 4.2,
    ftfIn: '~4.5" (SW)',
    ftfMm: '114',
    flangeOdIn: 'SW Ø 1.335"',
    flangeOdMm: '33.9',
    bcdIn: 'N/A (SW)',
    holes: 'Socket Weld (ASME B16.11)',
    heightIn: '~11.5"',
    torqueRef: 'Calibración API 576 / 527',
  }),
  makeValveItem({
    codigo: '6.5.2',
    capitulo: '6.5',
    nombreBase: 'Válvula de compuerta Ø 1" 800#',
    descripcionComputo: 'Válvulas de compuertas de Ø 1" 800 #',
    familia: 'valvula_compuerta',
    nps: '1"',
    clase: '800# SW / API 602',
    cantidad: 4,
    pesoKg: 3.1,
    ftfIn: '4.38"',
    ftfMm: '111',
    flangeOdIn: 'SW Ø 1.335"',
    flangeOdMm: '33.9',
    bcdIn: 'N/A (SW)',
    holes: 'Bonete apernado API 602',
    heightIn: '~7.8"',
    torqueRef: 'Prueba API 598',
  }),
  makeValveItem({
    codigo: '6.5.3',
    capitulo: '6.5',
    nombreBase: 'Válvula de compuerta Ø 2" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 2" 150# WCB',
    familia: 'valvula_compuerta',
    nps: '2"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 4,
    pesoKg: 19,
    ftfIn: '7.00"',
    ftfMm: '178',
    flangeOdIn: '6.00"',
    flangeOdMm: '152.4',
    bcdIn: '4.75"',
    holes: '4 × Ø 3/4"',
    heightIn: '~16.2"',
    torqueRef: '90–120 ft-lb',
    alerta: {
      nivel: 'alta',
      titulo: 'Discrepancia contractual: 4 und. vs 1 und. en 6.4.3 / 6.7.3',
      detalle:
        'La tabla impresa indica 4 und. en mantenimiento (6.5.3), mientras desmontaje (6.4.3) e instalación (6.7.3) indican solamente 1 und.',
      accionSugerida: 'Confirmar cantidad física real con inspección PDVSA antes de comprar 4 kits de reparación.',
    },
  }),
  makeValveItem({
    codigo: '6.5.4',
    capitulo: '6.5',
    nombreBase: 'Válvula de bola Ø 6" 150# WCB',
    descripcionComputo: 'Válvula de bola de Ø 6" 150# WCB',
    familia: 'valvula_bola',
    nps: '6"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 88,
    ftfIn: '15.50" / 18.00"',
    ftfMm: '394 / 457',
    flangeOdIn: '11.00"',
    flangeOdMm: '279.4',
    bcdIn: '9.50"',
    holes: '8 × Ø 7/8"',
    heightIn: '~14.5"',
    torqueRef: 'Prueba API 598 / 607',
  }),
  makeValveItem({
    codigo: '6.5.5',
    capitulo: '6.5',
    nombreBase: 'Válvula de compuerta Ø 6" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 6" 150# WCB',
    familia: 'valvula_compuerta',
    nps: '6"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 82,
    ftfIn: '10.50"',
    ftfMm: '267',
    flangeOdIn: '11.00"',
    flangeOdMm: '279.4',
    bcdIn: '9.50"',
    holes: '8 × Ø 7/8"',
    heightIn: '~31.0"',
    torqueRef: 'Prueba API 598',
  }),
  makeValveItem({
    codigo: '6.5.6',
    capitulo: '6.5',
    nombreBase: 'Válvula de compuerta Ø 8" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 8" 150# WCB',
    familia: 'valvula_compuerta',
    nps: '8"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 132,
    ftfIn: '11.50"',
    ftfMm: '292',
    flangeOdIn: '13.50"',
    flangeOdMm: '342.9',
    bcdIn: '11.75"',
    holes: '8 × Ø 7/8"',
    heightIn: '~38.5"',
    torqueRef: 'Prueba API 598',
  }),
  makeValveItem({
    codigo: '6.5.7',
    capitulo: '6.5',
    nombreBase: 'Válvula de retención (Swing Check) Ø 8" 150# WCB',
    descripcionComputo: 'Válvula de retención de Ø 8" 150# WCB',
    familia: 'valvula_retencion',
    nps: '8"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 118,
    ftfIn: '19.50"',
    ftfMm: '495.3',
    flangeOdIn: '13.50"',
    flangeOdMm: '342.9',
    bcdIn: '11.75"',
    holes: '8 × Ø 7/8"',
    heightIn: '~18.0"',
    torqueRef: 'Prueba API 598',
  }),
  makeValveItem({
    codigo: '6.5.8',
    capitulo: '6.5',
    nombreBase: 'Válvula de compuerta Ø 14" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 14" 150 # WCB',
    familia: 'valvula_compuerta',
    nps: '14"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 385,
    ftfIn: '15.00"',
    ftfMm: '381',
    flangeOdIn: '21.00"',
    flangeOdMm: '533.4',
    bcdIn: '18.75"',
    holes: '12 × Ø 1-1/8"',
    heightIn: '~61.0"',
    torqueRef: 'Prueba API 598',
  }),
  makeValveItem({
    codigo: '6.5.9',
    capitulo: '6.5',
    nombreBase: 'Válvula de compuerta Ø 16" 150# WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 16" 150 # WCB',
    familia: 'valvula_compuerta',
    nps: '16"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 515,
    ftfIn: '16.00"',
    ftfMm: '406',
    flangeOdIn: '23.50"',
    flangeOdMm: '596.9',
    bcdIn: '21.25"',
    holes: '16 × Ø 1-1/8"',
    heightIn: '~69.0"',
    torqueRef: 'Prueba API 598',
  }),

  // === 6.6 SUMINISTRO DE DISCO DE RUPTURA ===
  makeRuptureDiscItem({
    codigo: '6.6.1',
    capitulo: '6.6',
    descripcionComputo: 'Disco de ruptura de Ø 8" (19 a 23 psi) con porta disco',
  }),

  // === 6.7 INSTALACIÓN DE VÁLVULAS Y DISCO DE RUPTURA ===
  makeValveItem({
    codigo: '6.7.1',
    capitulo: '6.7',
    nombreBase: 'Válvula de alivio Ø 1" (rango 50–300 psi SW)',
    descripcionComputo: 'Válvulas de alivio Ø 1" con rango de ajuste 50-300 PSI # SW',
    familia: 'valvula_alivio',
    nps: '1"',
    clase: 'SW · Rango 50–300 psi',
    cantidad: 2,
    pesoKg: 4.2,
    ftfIn: '~4.5" (SW)',
    ftfMm: '114',
    flangeOdIn: 'SW Ø 1.335"',
    flangeOdMm: '33.9',
    bcdIn: 'N/A (SW)',
    holes: 'Socket Weld',
    heightIn: '~11.5"',
    torqueRef: 'Set final 225 psig verificado',
    alerta: {
      nivel: 'alta',
      titulo: 'Validar rating 800# vs texto "50-300 PSI # SW"',
      detalle:
        'Partida 6.4.1 indica clase 800# ajustada a 225 psig; verificar que la presión de prueba y etiqueta coincidan al instalar.',
      accionSugerida: 'Confirmar estampado de cuerpo y certificado de calibración.',
    },
  }),
  makeValveItem({
    codigo: '6.7.2',
    capitulo: '6.7',
    nombreBase: 'Válvula de compuerta Ø 1" Clase 150# SW',
    descripcionComputo: 'Válvulas de compuertas de Ø 1" CLASE 150 # SW',
    familia: 'valvula_compuerta',
    nps: '1"',
    clase: '150# / 800# SW (verificar)',
    cantidad: 4,
    pesoKg: 3.1,
    ftfIn: '4.38"',
    ftfMm: '111',
    flangeOdIn: 'SW Ø 1.335"',
    flangeOdMm: '33.9',
    bcdIn: 'N/A (SW)',
    holes: 'Socket Weld',
    heightIn: '~7.8"',
    torqueRef: 'Soldadura SW / inspección visual',
    alerta: {
      nivel: 'alta',
      titulo: 'Discrepancia de clase: 150# SW vs 800# en 6.4.2 / 6.5.2',
      detalle:
        'El cómputo 6.7.2 dice CLASE 150# SW, mientras desmontaje (6.4.2) y mantenimiento (6.5.2) especifican 800#.',
      accionSugerida: 'Unificar especificación real en campo antes de instalar.',
    },
  }),
  makeValveItem({
    codigo: '6.7.3',
    capitulo: '6.7',
    nombreBase: 'Válvula de compuerta Ø 2" Clase 150# RF WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 2" CLASE 150 # RF WCB',
    familia: 'valvula_compuerta',
    nps: '2"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 19,
    ftfIn: '7.00"',
    ftfMm: '178',
    flangeOdIn: '6.00"',
    flangeOdMm: '152.4',
    bcdIn: '4.75"',
    holes: '4 × Ø 3/4" (pernos 5/8")',
    heightIn: '~16.2"',
    torqueRef: '90–120 ft-lb',
  }),
  makeValveItem({
    codigo: '6.7.4',
    capitulo: '6.7',
    nombreBase: 'Válvula de bola Ø 6" Clase 150# RF WCB',
    descripcionComputo: 'Válvula de bola de Ø 6" CLASE 150# RF WCB',
    familia: 'valvula_bola',
    nps: '6"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 88,
    ftfIn: '15.50" / 18.00"',
    ftfMm: '394 / 457',
    flangeOdIn: '11.00"',
    flangeOdMm: '279.4',
    bcdIn: '9.50"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~14.5"',
    torqueRef: '150–200 ft-lb',
  }),
  makeValveItem({
    codigo: '6.7.5',
    capitulo: '6.7',
    nombreBase: 'Válvula de compuerta Ø 6" Clase 150# RF WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 6" CLASE 150# RF WCB',
    familia: 'valvula_compuerta',
    nps: '6"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 82,
    ftfIn: '10.50"',
    ftfMm: '267',
    flangeOdIn: '11.00"',
    flangeOdMm: '279.4',
    bcdIn: '9.50"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~31.0"',
    torqueRef: '150–200 ft-lb',
  }),
  makeValveItem({
    codigo: '6.7.6',
    capitulo: '6.7',
    nombreBase: 'Válvula de compuerta Ø 8" Clase 150# RF WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 8" CLASE 150# RF WCB',
    familia: 'valvula_compuerta',
    nps: '8"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 132,
    ftfIn: '11.50"',
    ftfMm: '292',
    flangeOdIn: '13.50"',
    flangeOdMm: '342.9',
    bcdIn: '11.75"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~38.5"',
    torqueRef: '150–200 ft-lb',
  }),
  makeValveItem({
    codigo: '6.7.7',
    capitulo: '6.7',
    nombreBase: 'Válvula de retención Ø 8" Clase 150# RF WCB',
    descripcionComputo: 'Válvula de retención de Ø 8" CLASE 150# RF WCB',
    familia: 'valvula_retencion',
    nps: '8"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 118,
    ftfIn: '19.50"',
    ftfMm: '495.3',
    flangeOdIn: '13.50"',
    flangeOdMm: '342.9',
    bcdIn: '11.75"',
    holes: '8 × Ø 7/8" (pernos 3/4")',
    heightIn: '~18.0"',
    torqueRef: '150–200 ft-lb',
  }),
  makeValveItem({
    codigo: '6.7.8',
    capitulo: '6.7',
    nombreBase: 'Válvula de compuerta Ø 14" Clase 150# RF WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 14" CLASE 150 # RF WCB',
    familia: 'valvula_compuerta',
    nps: '14"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 385,
    ftfIn: '15.00"',
    ftfMm: '381',
    flangeOdIn: '21.00"',
    flangeOdMm: '533.4',
    bcdIn: '18.75"',
    holes: '12 × Ø 1-1/8" (pernos 1")',
    heightIn: '~61.0"',
    torqueRef: '360–480 ft-lb',
  }),
  makeValveItem({
    codigo: '6.7.9',
    capitulo: '6.7',
    nombreBase: 'Válvula de compuerta Ø 16" Clase 150# RF WCB',
    descripcionComputo: 'Válvula de compuerta de Ø 16" CLASE 150 # RF WCB',
    familia: 'valvula_compuerta',
    nps: '16"',
    clase: '150# RF · ASTM A216 WCB',
    cantidad: 1,
    pesoKg: 515,
    ftfIn: '16.00"',
    ftfMm: '406',
    flangeOdIn: '23.50"',
    flangeOdMm: '596.9',
    bcdIn: '21.25"',
    holes: '16 × Ø 1-1/8" (pernos 1")',
    heightIn: '~69.0"',
    torqueRef: '360–480 ft-lb',
  }),
  makeRuptureDiscItem({
    codigo: '6.7.10',
    capitulo: '6.7',
    descripcionComputo: 'Disco de ruptura de Ø 8" 19-23 PSI CON PORTA DISCO',
  }),
];

export interface ConsolidatedBomLine {
  key: string;
  categoria: SubComponentSpec['categoriaBom'];
  nombre: string;
  especificacion: string;
  material: string;
  unidad: string;
  cantidadTotal: number;
  origenCodigos: string[];
}

export function buildConsolidatedBomLines(
  items: CatalogEquipmentItem[],
  selectionMap: Record<string, { included: boolean; qty: number }>
): ConsolidatedBomLine[] {
  const map = new Map<string, ConsolidatedBomLine>();

  items.forEach((item) => {
    const sel = selectionMap[item.codigo];
    const included = sel ? sel.included : true;
    const qty = sel ? Math.max(0, Number(sel.qty) || 0) : item.cantidadComputo;
    if (!included || qty <= 0) return;

    item.componentes.forEach((comp) => {
      const key = `${comp.categoriaBom}|${comp.nombre}|${comp.material}|${comp.unidad}`;
      const existing = map.get(key);
      const added = comp.cantidadPorUnidad * qty;
      if (existing) {
        existing.cantidadTotal += added;
        if (!existing.origenCodigos.includes(item.codigo)) {
          existing.origenCodigos.push(item.codigo);
        }
      } else {
        map.set(key, {
          key,
          categoria: comp.categoriaBom,
          nombre: comp.nombre,
          especificacion: comp.especificacion,
          material: comp.material,
          unidad: comp.unidad,
          cantidadTotal: added,
          origenCodigos: [item.codigo],
        });
      }
    });
  });

  const order: Array<SubComponentSpec['categoriaBom']> = [
    'Espárragos y Pernos',
    'Tuercas y Arandelas',
    'Empacaduras',
    'Aislamiento Catódico',
    'Disco y Porta Disco',
    'Kits de Mantenimiento',
    'Accesorios de Montaje',
  ];

  return Array.from(map.values()).sort((a, b) => {
    const ia = order.indexOf(a.categoria);
    const ib = order.indexOf(b.categoria);
    if (ia !== ib) return ia - ib;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

export const CATALOG_REQUISITION_STORAGE_KEY = 'sgm_valves_flanges_bom_v1';
