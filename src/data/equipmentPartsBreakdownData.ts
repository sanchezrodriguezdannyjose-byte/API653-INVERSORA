import { EquipmentFamily } from './valvesFlangesCatalogData';

export type PartInspectionStatus = 'pendiente' | 'ok' | 'reparar' | 'reemplazar';

export interface ExplodedPartSpec {
  itemNum: number;
  nombre: string;
  material: string;
  funcion: string;
  cantidadEquipo: string;
  accionTipica: 'Reemplazar en mant.' | 'Inspeccionar / lapidar' | 'Inspeccionar / limpiar' | 'Verificar / apretar' | 'Suministro nuevo';
  /** Anchor point on the exploded SVG drawing (viewBox 0 0 600 380) */
  ax: number;
  ay: number;
  /** Callout numbered bubble position */
  lx: number;
  ly: number;
}

export interface FamilyPartsBreakdown {
  familia: EquipmentFamily;
  tituloDiagrama: string;
  normaRef: string;
  partes: ExplodedPartSpec[];
}

export interface PartsRegistryRecord {
  status: PartInspectionStatus;
  nota: string;
  updatedAt?: string;
}

export type PartsRegistryStore = Record<string, Record<number, PartsRegistryRecord>>;

export const PARTS_REGISTRY_STORAGE_KEY = 'sgm_valves_parts_registry_v1';

export const PART_STATUS_LABELS: Record<PartInspectionStatus, string> = {
  pendiente: 'Pendiente',
  ok: 'Buen estado',
  reparar: 'Reparar / lapidar',
  reemplazar: 'Reemplazar',
};

export const FAMILY_PARTS_BREAKDOWN: Record<EquipmentFamily, FamilyPartsBreakdown> = {
  valvula_compuerta: {
    familia: 'valvula_compuerta',
    tituloDiagrama: 'Despiece Completo — Válvula de Compuerta OS&Y (API 600 / 602)',
    normaRef: 'API 600 · ASME B16.34 · Trim 8',
    partes: [
      { itemNum: 1, nombre: 'Cuerpo bridado WCB', material: 'ASTM A216 Gr. WCB', funcion: 'Carcasa de presión con bridas RF serradas', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 270, lx: 112, ly: 326 },
      { itemNum: 2, nombre: 'Anillos de asiento (Seat rings)', material: 'AISI 410 + Stellite® 6', funcion: 'Superficies selladoras contra la cuña', cantidadEquipo: '2', accionTipica: 'Inspeccionar / lapidar', ax: 248, ay: 266, lx: 100, ly: 268 },
      { itemNum: 3, nombre: 'Cuña flexible (Wedge)', material: 'AISI 410 + Stellite® 6', funcion: 'Cierre principal por traslación vertical', cantidadEquipo: '1', accionTipica: 'Inspeccionar / lapidar', ax: 300, ay: 256, lx: 492, ly: 272 },
      { itemNum: 4, nombre: 'Empacadura de bonete', material: 'Espirometálica SS304L / grafito', funcion: 'Sello estático cuerpo–bonete', cantidadEquipo: '1', accionTipica: 'Reemplazar en mant.', ax: 300, ay: 218, lx: 500, ly: 222 },
      { itemNum: 5, nombre: 'Espárragos y tuercas de bonete', material: 'ASTM A193 B7 / A194 2H', funcion: 'Unión estructural cuerpo–bonete', cantidadEquipo: '8–16', accionTipica: 'Verificar / apretar', ax: 356, ay: 205, lx: 508, ly: 174 },
      { itemNum: 6, nombre: 'Bonete apernado (Bonnet)', material: 'ASTM A216 Gr. WCB', funcion: 'Tapa superior y cámara de empaquetadura', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 185, lx: 102, ly: 196 },
      { itemNum: 7, nombre: 'Casquillo asiento trasero (Backseat)', material: 'AISI 410 endurecido', funcion: 'Sello secundario al abrir totalmente', cantidadEquipo: '1', accionTipica: 'Inspeccionar / lapidar', ax: 288, ay: 162, lx: 100, ly: 152 },
      { itemNum: 8, nombre: 'Empaquetadura de vástago', material: 'Grafito trenzado API 622', funcion: 'Evita fugas externas por el vástago', cantidadEquipo: '1 jgo', accionTipica: 'Reemplazar en mant.', ax: 300, ay: 144, lx: 500, ly: 132 },
      { itemNum: 9, nombre: 'Prensaestopas y brida (Gland)', material: 'AISI 410 / ASTM A105', funcion: 'Comprime la empaquetadura axialmente', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 124, lx: 108, ly: 112 },
      { itemNum: 10, nombre: 'Pernos de ojo prensaestopas', material: 'ASTM A193 B7 / 2H', funcion: 'Tensión pareja de la brida prensaestopas', cantidadEquipo: '2', accionTipica: 'Verificar / apretar', ax: 326, ay: 122, lx: 502, ly: 92 },
      { itemNum: 11, nombre: 'Vástago ascendente (OS&Y)', material: 'AISI 410 / 13% Cr', funcion: 'Transmite movimiento de apertura/cierre', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 96, lx: 106, ly: 70 },
      { itemNum: 12, nombre: 'Buje de yugo (Yoke sleeve)', material: 'Bronce ASTM B148 / Ni-Resist', funcion: 'Tuerca roscada donde asciende el vástago', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 72, lx: 496, ly: 52 },
      { itemNum: 13, nombre: 'Volante de maniobra (Handwheel)', material: 'Hierro dúctil / acero', funcion: 'Accionamiento manual con flecha open/close', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 248, ay: 52, lx: 158, ly: 32 },
      { itemNum: 14, nombre: 'Tuerca fijación de volante', material: 'Acero carbono / inox', funcion: 'Fija el volante al buje de yugo', cantidadEquipo: '1', accionTipica: 'Verificar / apretar', ax: 300, ay: 40, lx: 382, ly: 28 },
    ],
  },
  valvula_bola: {
    familia: 'valvula_bola',
    tituloDiagrama: 'Despiece Completo — Válvula de Bola Paso Total (API 6D / 607)',
    normaRef: 'API 6D / 608 · Fire-Safe API 607',
    partes: [
      { itemNum: 1, nombre: 'Cuerpo principal (Body)', material: 'ASTM A216 Gr. WCB', funcion: 'Aloja la esfera y asientos del cierre', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 266, ay: 224, lx: 104, ly: 298 },
      { itemNum: 2, nombre: 'Tapa / brida de cierre lateral', material: 'ASTM A216 Gr. WCB', funcion: 'Cierra el cuerpo partido (2 piezas)', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 368, ay: 214, lx: 498, ly: 288 },
      { itemNum: 3, nombre: 'Esfera perforada (Ball)', material: 'AISI 316 pulido espejo', funcion: 'Obturador esférico de ¼ de vuelta', cantidadEquipo: '1', accionTipica: 'Inspeccionar / lapidar', ax: 296, ay: 196, lx: 96, ly: 210 },
      { itemNum: 4, nombre: 'Asientos blandos (Seats)', material: 'RPTFE / PTFE virgen', funcion: 'Sellado hermético aguas arriba/abajo', cantidadEquipo: '2', accionTipica: 'Reemplazar en mant.', ax: 256, ay: 196, lx: 98, ly: 158 },
      { itemNum: 5, nombre: 'Labio metálico Fire-Safe', material: 'AISI 316 / grafito', funcion: 'Sello secundario metal–metal ante incendio', cantidadEquipo: '2', accionTipica: 'Reemplazar en mant.', ax: 332, ay: 196, lx: 500, ly: 228 },
      { itemNum: 6, nombre: 'Junta de cuerpo (Body seal)', material: 'Grafito flexible / PTFE', funcion: 'Evita fuga entre cuerpo y tapa lateral', cantidadEquipo: '1', accionTipica: 'Reemplazar en mant.', ax: 348, ay: 170, lx: 502, ly: 174 },
      { itemNum: 7, nombre: 'Espárragos y tuercas de cuerpo', material: 'ASTM A193 B7 / A194 2H', funcion: 'Unión de presión entre 2 mitades', cantidadEquipo: '8–12', accionTipica: 'Verificar / apretar', ax: 364, ay: 248, lx: 498, ly: 336 },
      { itemNum: 8, nombre: 'Vástago anti-expulsión (Stem)', material: 'AISI 316', funcion: 'Transmite giro ¼ vuelta con hombro interno', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 296, ay: 126, lx: 112, ly: 108 },
      { itemNum: 9, nombre: 'Arandela de empuje (Thrust washer)', material: 'PTFE reforzado', funcion: 'Reduce fricción y sella el hombro del vástago', cantidadEquipo: '1', accionTipica: 'Reemplazar en mant.', ax: 296, ay: 146, lx: 496, ly: 126 },
      { itemNum: 10, nombre: 'Empaquetadura y O-rings de vástago', material: 'Grafito + Viton® / PTFE', funcion: 'Sellado externo del vástago', cantidadEquipo: '1 jgo', accionTipica: 'Reemplazar en mant.', ax: 296, ay: 112, lx: 492, ly: 82 },
      { itemNum: 11, nombre: 'Palanca / actuador ¼ vuelta', material: 'Acero carbono + funda vinilo', funcion: 'Operación manual e indicador de posición', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 348, ay: 68, lx: 468, ly: 42 },
      { itemNum: 12, nombre: 'Dispositivo antiestático', material: 'Resorte + bola SS 316', funcion: 'Continuidad eléctrica esfera–vástago–cuerpo', cantidadEquipo: '2', accionTipica: 'Inspeccionar / limpiar', ax: 296, ay: 86, lx: 138, ly: 56 },
    ],
  },
  valvula_retencion: {
    familia: 'valvula_retencion',
    tituloDiagrama: 'Despiece Completo — Válvula de Retención Swing Check (BS 1868)',
    normaRef: 'BS 1868 · API 594 · ASME B16.34',
    partes: [
      { itemNum: 1, nombre: 'Cuerpo bridado con flecha flujo', material: 'ASTM A216 Gr. WCB', funcion: 'Carcasa de presión con sentido unidireccional', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 256, lx: 106, ly: 316 },
      { itemNum: 2, nombre: 'Anillo de asiento inclinado', material: 'AISI 410 + Stellite® 6', funcion: 'Sella contra la clapeta evitando contraflujo', cantidadEquipo: '1', accionTipica: 'Inspeccionar / lapidar', ax: 238, ay: 222, lx: 96, ly: 244 },
      { itemNum: 3, nombre: 'Clapeta / disco oscilante', material: 'ASTM A216 WCB + Trim 8', funcion: 'Se levanta con el flujo y cierra por gravedad', cantidadEquipo: '1', accionTipica: 'Inspeccionar / lapidar', ax: 276, ay: 222, lx: 498, ly: 270 },
      { itemNum: 4, nombre: 'Brazo / bisagra (Hinge arm)', material: 'ASTM A216 WCB / SS', funcion: 'Sostiene y guía el giro de la clapeta', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 184, lx: 498, ly: 218 },
      { itemNum: 5, nombre: 'Pasador de bisagra (Hinge pin)', material: 'AISI 410 / 316', funcion: 'Eje pivote de rotación del brazo', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 286, ay: 158, lx: 98, ly: 174 },
      { itemNum: 6, nombre: 'Soporte interno / horquilla', material: 'Acero carbono / inox', funcion: 'Fija el pasador dentro de la cavidad', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 320, ay: 154, lx: 498, ly: 164 },
      { itemNum: 7, nombre: 'Tapón lateral de pasador', material: 'ASTM A105 / SS', funcion: 'Acceso al pasador sin desmontar línea', cantidadEquipo: '2', accionTipica: 'Verificar / apretar', ax: 368, ay: 176, lx: 500, ly: 118 },
      { itemNum: 8, nombre: 'Empacadura de tapa superior', material: 'Espirometálica SS304L / grafito', funcion: 'Sello estático cuerpo–tapa', cantidadEquipo: '1', accionTipica: 'Reemplazar en mant.', ax: 300, ay: 128, lx: 102, ly: 118 },
      { itemNum: 9, nombre: 'Tapa superior apernada (Cover)', material: 'ASTM A216 Gr. WCB', funcion: 'Permite acceso de inspección a internos', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 300, ay: 98, lx: 114, ly: 68 },
      { itemNum: 10, nombre: 'Espárragos y tuercas de tapa', material: 'ASTM A193 B7 / A194 2H', funcion: 'Fijan la tapa superior al cuerpo', cantidadEquipo: '8–12', accionTipica: 'Verificar / apretar', ax: 356, ay: 88, lx: 484, ly: 66 },
    ],
  },
  valvula_alivio: {
    familia: 'valvula_alivio',
    tituloDiagrama: 'Despiece Completo — Válvula de Alivio / Seguridad PSV Ø 1" (API 526/576)',
    normaRef: 'API 526 · API 527 · API 576 (Set 225 psig)',
    partes: [
      { itemNum: 1, nombre: 'Cuerpo de presión SW Ø 1"', material: 'ASTM A105 / WCB', funcion: 'Conexión entrada/descarga socket weld', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 294, ay: 274, lx: 102, ly: 318 },
      { itemNum: 2, nombre: 'Tobera / boquilla (Nozzle)', material: 'AISI 316 endurecido', funcion: 'Conduce el fluido hasta el disco de asiento', cantidadEquipo: '1', accionTipica: 'Inspeccionar / lapidar', ax: 294, ay: 254, lx: 492, ly: 314 },
      { itemNum: 3, nombre: 'Anillo regulador (Blowdown ring)', material: 'AISI 316', funcion: 'Controla diferencial de cierre tras disparo', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 318, ay: 238, lx: 496, ly: 266 },
      { itemNum: 4, nombre: 'Disco de asiento lapidado', material: 'AISI 316 / Stellite®', funcion: 'Cierra herméticamente hasta 225 psig', cantidadEquipo: '1', accionTipica: 'Inspeccionar / lapidar', ax: 294, ay: 224, lx: 96, ly: 248 },
      { itemNum: 5, nombre: 'Porta-disco y guía', material: 'AISI 316 / 410', funcion: 'Centra el disco sobre la tobera sin trabas', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 294, ay: 198, lx: 98, ly: 196 },
      { itemNum: 6, nombre: 'Empaquetadura bonete–cuerpo', material: 'Grafito / PTFE', funcion: 'Sellado cámara interna', cantidadEquipo: '1', accionTipica: 'Reemplazar en mant.', ax: 264, ay: 174, lx: 498, ly: 214 },
      { itemNum: 7, nombre: 'Bonete cerrado (Bonnet)', material: 'ASTM A105 / WCB', funcion: 'Contiene el resorte calibrado', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 294, ay: 148, lx: 100, ly: 146 },
      { itemNum: 8, nombre: 'Resorte helicoidal calibrado', material: 'Acero aleado / cromado', funcion: 'Aplica carga de ajuste (rango 50–300 psi)', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 294, ay: 140, lx: 498, ly: 162 },
      { itemNum: 9, nombre: 'Arandelas apoyo de resorte', material: 'Acero endurecido', funcion: 'Distribuyen fuerza coaxial del resorte', cantidadEquipo: '2', accionTipica: 'Inspeccionar / limpiar', ax: 294, ay: 112, lx: 496, ly: 114 },
      { itemNum: 10, nombre: 'Tornillo de ajuste + contratuerca', material: 'AISI 410 / 304', funcion: 'Calibra exactamente la presión de disparo', cantidadEquipo: '1', accionTipica: 'Verificar / apretar', ax: 294, ay: 78, lx: 104, ly: 90 },
      { itemNum: 11, nombre: 'Palanca de levante y capuchón', material: 'Acero inox / carbono', funcion: 'Prueba manual de apertura y protección', cantidadEquipo: '1', accionTipica: 'Inspeccionar / limpiar', ax: 332, ay: 56, lx: 472, ly: 62 },
      { itemNum: 12, nombre: 'Precinto de plomo y placa TAG', material: 'Alambre inox + AISI 304', funcion: 'Certifica set 225 psig y fecha calibración', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 274, ay: 282, lx: 486, ly: 356 },
    ],
  },
  disco_ruptura: {
    familia: 'disco_ruptura',
    tituloDiagrama: 'Despiece Completo — Disco de Ruptura Ø 8" (19–23 psi) con Porta Disco',
    normaRef: 'ASME BPVC Sec. VIII Div. 1 (UD) · ISO 4126-2',
    partes: [
      { itemNum: 1, nombre: 'Brida de línea entrada Ø 8"', material: 'ASTM A105 Cl. 150 RF', funcion: 'Conexión existente del tanque/sistema espuma', cantidadEquipo: '1 (ext.)', accionTipica: 'Inspeccionar / limpiar', ax: 132, ay: 186, lx: 84, ly: 82 },
      { itemNum: 2, nombre: 'Empacadura entrada Cl. 150 RF', material: 'PTFE / grafito / SS304L', funcion: 'Sella brida entrada con porta disco', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 176, ay: 186, lx: 116, ly: 318 },
      { itemNum: 3, nombre: 'Anillo porta disco entrada (Inlet)', material: 'AISI 316L / CS', funcion: 'Asiento de sujeción lado proceso', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 228, ay: 186, lx: 192, ly: 56 },
      { itemNum: 4, nombre: 'Disco de ruptura calibrado', material: 'AISI 316L ranurado', funcion: 'Membrana calibrated burst 19–23 psig @ 72 °F', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 294, ay: 186, lx: 296, ly: 38 },
      { itemNum: 5, nombre: 'Lengüeta / TAG flecha de flujo', material: 'AISI 316 grabada láser', funcion: 'Visible entre pernos: indica lote y sentido', cantidadEquipo: '1', accionTipica: 'Verificar / apretar', ax: 300, ay: 102, lx: 410, ly: 54 },
      { itemNum: 6, nombre: 'Anillo porta disco salida (Outlet)', material: 'AISI 316L / CS', funcion: 'Contraparte superior que aprisiona el disco', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 358, ay: 186, lx: 492, ly: 118 },
      { itemNum: 7, nombre: 'Tornillos de pre-torque del holder', material: 'Acero inox / aleado', funcion: 'Mantienen el disco asentado antes de montar', cantidadEquipo: '1 jgo', accionTipica: 'Verificar / apretar', ax: 348, ay: 244, lx: 492, ly: 266 },
      { itemNum: 8, nombre: 'Empacadura salida Cl. 150 RF', material: 'PTFE / grafito / SS304L', funcion: 'Sella porta disco con brida de descarga', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 416, ay: 186, lx: 468, ly: 318 },
      { itemNum: 9, nombre: 'Espárragos extra largos B7/2H', material: 'ASTM A193 B7 / 2H', funcion: '8 pernos Ø 3/4" × 7"–8-1/2" según altura H', cantidadEquipo: '8', accionTipica: 'Suministro nuevo', ax: 300, ay: 274, lx: 300, ly: 346 },
    ],
  },
  aislamiento_catodico: {
    familia: 'aislamiento_catodico',
    tituloDiagrama: 'Despiece Completo — Kit de Aislamiento Catódico Tipo E (G10 / PTFE)',
    normaRef: 'API RP 651 · NACE SP0169 / SP0286',
    partes: [
      { itemNum: 1, nombre: 'Empacadura dieléctrica Tipo E', material: 'NEMA G10 (1/8") cara completa', funcion: 'Interrumpe continuidad eléctrica entre bridas', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 300, ay: 188, lx: 300, ly: 48 },
      { itemNum: 2, nombre: 'Anillo sello primario PTFE', material: 'PTFE virgen activado', funcion: 'Sella hermeticamente el fluido en el diámetro interno', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 300, ay: 188, lx: 122, ly: 108 },
      { itemNum: 3, nombre: 'Camisas aislantes (Sleeves)', material: 'G10 / Mylar® (1/32" pared)', funcion: 'Aíslan radialmente el vástago dentro del agujero', cantidadEquipo: '8–16', accionTipica: 'Suministro nuevo', ax: 244, ay: 128, lx: 488, ly: 108 },
      { itemNum: 4, nombre: 'Arandelas aislantes G10', material: 'NEMA G10 (1/8" espesor)', funcion: 'Aíslan la cara de apoyo de cada tuerca', cantidadEquipo: '16–32 (2×perno)', accionTipica: 'Suministro nuevo', ax: 162, ay: 128, lx: 96, ly: 236 },
      { itemNum: 5, nombre: 'Arandelas metálicas respaldo', material: 'Acero cincado / SS 304 (1/8")', funcion: 'Protegen la arandela G10 al torquear', cantidadEquipo: '16–32 (2×perno)', accionTipica: 'Suministro nuevo', ax: 438, ay: 128, lx: 502, ly: 236 },
      { itemNum: 6, nombre: 'Espárrago ASTM A193 Gr. B7', material: 'Acero aleado Cr-Mo B7', funcion: 'Aplica carga axial (sumar ~1/2" a longitud std.)', cantidadEquipo: '8–16', accionTipica: 'Verificar / apretar', ax: 300, ay: 128, lx: 158, ly: 320 },
      { itemNum: 7, nombre: 'Tuercas pesadas ASTM A194 2H', material: 'Acero al carbono 2H', funcion: '2 tuercas por espárrago (prueba Megger >1 MΩ)', cantidadEquipo: '16–32', accionTipica: 'Verificar / apretar', ax: 458, ay: 128, lx: 438, ly: 320 },
    ],
  },
  empacadura_espirometalica: {
    familia: 'empacadura_espirometalica',
    tituloDiagrama: 'Despiece Completo — Empacadura Espirometálica (ASME B16.20)',
    normaRef: 'ASME B16.20 · ASME B16.5 Class 150',
    partes: [
      { itemNum: 1, nombre: 'Anillo centrador externo', material: 'Acero carbono pintado / SS304', funcion: 'Centra la junta entre pernos y actúa como tope', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 378, ay: 160, lx: 492, ly: 112 },
      { itemNum: 2, nombre: 'Devanado metálico espiral', material: 'Fleje AISI 304L en perfil V', funcion: 'Aporta elasticidad y recuperación térmica', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 342, ay: 204, lx: 492, ly: 204 },
      { itemNum: 3, nombre: 'Relleno sellador flexible', material: 'Grafito flexible ≥95% C', funcion: 'Cierra micro-imperfecciones de caras RF', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 248, ay: 224, lx: 106, ly: 274 },
      { itemNum: 4, nombre: 'Anillo interno (opcional/rec.)', material: 'AISI 304L', funcion: 'Evita erosión y pandeo hacia el interior', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 248, ay: 164, lx: 106, ly: 120 },
    ],
  },
  empacadura_fibra: {
    familia: 'empacadura_fibra',
    tituloDiagrama: 'Despiece Completo — Empacadura Fibra Comprimida Manhole (API 650)',
    normaRef: 'API Std 650 · ASTM F104 · 1/8" (3.2 mm)',
    partes: [
      { itemNum: 1, nombre: 'Anillo CNAF 1/8" sin asbesto', material: 'Fibra aramida / aglutinante NBR', funcion: 'Sella tapa contra cuello de boca de visita', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 256, ay: 192, lx: 102, ly: 116 },
      { itemNum: 2, nombre: 'Tapa / cuello manhole API 650', material: 'ASTM A36 / A283', funcion: 'Superficies planas limpias (sin residuos)', cantidadEquipo: '1 (ext.)', accionTipica: 'Inspeccionar / limpiar', ax: 342, ay: 168, lx: 492, ly: 116 },
      { itemNum: 3, nombre: 'Pernos hexagonales 3/4" × 3-1/2"', material: 'ASTM A193 Gr. B7', funcion: '28 pernos (24") o 42 pernos (30")', cantidadEquipo: '28 / 42', accionTipica: 'Verificar / apretar', ax: 344, ay: 248, lx: 486, ly: 266 },
      { itemNum: 4, nombre: 'Tuercas 2H y arandelas F436', material: 'ASTM A194 2H / F436', funcion: 'Distribuyen apriete uniforme (120–160 ft-lb)', cantidadEquipo: '1 jgo/perno', accionTipica: 'Verificar / apretar', ax: 246, ay: 262, lx: 110, ly: 274 },
    ],
  },
  esparragos: {
    familia: 'esparragos',
    tituloDiagrama: 'Despiece Completo — Conjunto Espárrago B7 + Tuercas 2H',
    normaRef: 'ASTM A193 Gr. B7 · ASTM A194 Gr. 2H',
    partes: [
      { itemNum: 1, nombre: 'Varilla totalmente roscada B7', material: 'Acero aleado Cr-Mo ASTM A193 B7', funcion: 'Sujeción de alta resistencia entre bridas RF', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 300, ay: 184, lx: 300, ly: 66 },
      { itemNum: 2, nombre: 'Estampado trazabilidad "B7"', material: 'Troquel en extremo plano', funcion: 'Identifica grado térmico y colada MTR 3.1', cantidadEquipo: '1', accionTipica: 'Verificar / apretar', ax: 164, ay: 184, lx: 112, ly: 114 },
      { itemNum: 3, nombre: 'Tuercas hexagonales pesadas 2H', material: 'ASTM A194 Gr. 2H', funcion: '2 unidades por espárrago (ASME B18.2.2)', cantidadEquipo: '2', accionTipica: 'Suministro nuevo', ax: 432, ay: 184, lx: 492, ly: 118 },
      { itemNum: 4, nombre: 'Lubricante anti-agarrotante', material: 'Pasta MoS2 / grafito (K ≈ 0.17)', funcion: 'Evita gripado y garantiza torque real PCC-1', cantidadEquipo: '1 dosis', accionTipica: 'Suministro nuevo', ax: 300, ay: 212, lx: 300, ly: 308 },
    ],
  },
  pernos: {
    familia: 'pernos',
    tituloDiagrama: 'Despiece Completo — Perno Hexagonal B7 para Manhole API 650',
    normaRef: 'ASTM A193 Gr. B7 · ASTM F436 · ASME B18.2.1',
    partes: [
      { itemNum: 1, nombre: 'Cuerpo y rosca 3/4"-10 UNC', material: 'ASTM A193 Gr. B7', funcion: 'Fija tapa de boca de visita 24" o 30"', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 300, ay: 184, lx: 300, ly: 66 },
      { itemNum: 2, nombre: 'Cabeza hexagonal estampada', material: 'ASTM A193 Gr. B7', funcion: 'Apoyo de dado/llave dinamométrica', cantidadEquipo: '1', accionTipica: 'Verificar / apretar', ax: 162, ay: 184, lx: 108, ly: 118 },
      { itemNum: 3, nombre: 'Tuerca hexagonal pesada 2H', material: 'ASTM A194 Gr. 2H', funcion: 'Cierre posterior en cara de brida manhole', cantidadEquipo: '1', accionTipica: 'Suministro nuevo', ax: 432, ay: 184, lx: 492, ly: 118 },
      { itemNum: 4, nombre: 'Arandelas planas endurecidas', material: 'ASTM F436 Tipo 1', funcion: 'Evitan incrustación en tapa y reducen fricción', cantidadEquipo: '2', accionTipica: 'Suministro nuevo', ax: 300, ay: 214, lx: 300, ly: 308 },
    ],
  },
};
