import { PLANT_GUATIRE_NAME, TankId, withBaseUrl } from './activitiesData';

export type FracTankAssetId = 'FRAC-T23-03';
export type StudioAssetId = TankId | FracTankAssetId;

export interface FracTankReferencePhoto {
  id: string;
  angleLabel: string;
  caption: string;
  src: string;
}

export interface FracTankTechMetadata {
  id: FracTankAssetId;
  kind: 'frac_tank';
  linkedTankId: TankId;
  displayCode: string;
  label: string;
  planta: string;
  serviceType: string;
  coatingSpec: string;
  lengthM: number;
  widthM: number;
  heightM: number;
  skidExtensionM: number;
  volumeM3: number;
  volumeLiters: number;
  volumeBarrels: number;
  baysCount: number;
  referencePhotos: FracTankReferencePhoto[];
}

const LENGTH_M = 10.0;
const WIDTH_M = 2.44;
const HEIGHT_M = 2.44;
const VOLUME_M3 = Number((LENGTH_M * WIDTH_M * HEIGHT_M).toFixed(4));
const VOLUME_LITERS = Math.round(VOLUME_M3 * 1000);
const VOLUME_BARRELS = Number((VOLUME_M3 / 0.1589872949).toFixed(4));

export const FRAC_TANK_T2303: FracTankTechMetadata = {
  id: 'FRAC-T23-03',
  kind: 'frac_tank',
  linkedTankId: 'T-23-03',
  displayCode: 'FRAC T 23-03',
  label: 'Frac Tank T 23-03 (Unidad Rectangular Auxiliar · Saneamiento y Lodos)',
  planta: PLANT_GUATIRE_NAME,
  serviceType: 'Contención Temporal / Saneamiento T 23-03',
  coatingSpec: 'Primer Anticorrosivo Óxido Rojo Industrial',
  lengthM: LENGTH_M,
  widthM: WIDTH_M,
  heightM: HEIGHT_M,
  skidExtensionM: 0.4,
  volumeM3: VOLUME_M3,
  volumeLiters: VOLUME_LITERS,
  volumeBarrels: VOLUME_BARRELS,
  baysCount: 5,
  referencePhotos: [
    {
      id: 'frac-angle-1',
      angleLabel: 'Ángulo 1 · Lateral Frontal y Techo',
      caption:
        'Vista longitudinal completa: 5 paños soldados, emblema Inversora La Experta, 2 bocas de visita en techo, cuello de ganso izquierdo y escalera amarilla derecha.',
      src: withBaseUrl('assets/aistudio/IMG_20261210_141511_474_1295ff12.jpg'),
    },
    {
      id: 'frac-angle-2',
      angleLabel: 'Ángulo 2 · Cabezal A (Tubería y Manway)',
      caption:
        'Cabezal lado izquierdo frente al Tanque T 23-03: tubería cuello de ganso gris con brida inferior, puerta cuadrada empernada de limpieza y barra de arrastre tipo patín.',
      src: withBaseUrl('assets/aistudio/IMG_20261210_141539_154_a3a4d9bc.jpg'),
    },
    {
      id: 'frac-angle-3',
      angleLabel: 'Ángulo 3 · Cabezal B (Escalera y Descarga)',
      caption:
        'Cabezal lado derecho: escalera vertical amarilla con pasamanos curvos sobre techo, válvula inferior de drenaje/descarga con acople y barra patín tubular.',
      src: withBaseUrl('assets/aistudio/IMG_20261210_141517_034_da613173.jpg'),
    },
    {
      id: 'frac-angle-4',
      angleLabel: 'Ángulo 4 · Lateral Posterior y Cabezal A',
      caption:
        'Vista oblicua opuesta confirmando recubrimiento óxido rojo uniforme, rotulado corporativo central, patín corrido inferior y geometría simétrica del techo.',
      src: withBaseUrl('assets/aistudio/IMG_20261210_141541_634_3cc1865d.jpg'),
    },
  ],
};
