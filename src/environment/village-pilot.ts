/**
 * Curated first-pass architecture details for the street visible from spawn.
 * Footprints and heights remain sourced from OSM and the IGN MDSnE at runtime;
 * these profiles are explicitly stylistic reconstruction, not surveyed facades.
 */
import type { RoofShape } from './roof-shape';

export interface VillagePilotHouseStyle {
  /** Add subtle low-poly roof courses to a tile-roof silhouette. */
  readonly tileCourses?: boolean;
  /** Add a pale stone corner return on broad street-facing wall planes. */
  readonly stoneReturns?: boolean;
  /** Ensure a small chimney is present when the measured roof permits it. */
  readonly chimney?: boolean;
  readonly porton?: boolean;
  readonly portonWidthM?: number;
  /** Photo-informed local estimates; never new LiDAR measurements. */
  readonly wallHeightM?: number;
  readonly facadeTint?: readonly [number, number, number];
  readonly sparseWindows?: boolean;
  readonly shutters?: boolean;
  /** Curated focal buildings may opt into facade details outside the spawn LOD. */
  readonly forceDetail?: boolean;
  /** Photo-supported roof corrections for a specifically identified landmark. */
  readonly roofKind?: 'teja' | 'chapa' | 'pizarra';
  readonly roofShape?: RoofShape;
  /** Use an existing shared body batch when a named facade needs a mapped surface. */
  readonly facadeMaterialKind?: 'piedra' | 'revoco' | 'teja' | 'ladrillo';
  /** Road-side point used to orient the landmark facade and entrance. */
  readonly facadeFocus?: { readonly x: number; readonly z: number };
  /** Optional lower wall band, measured upward from the local terrain base. */
  readonly facadeBands?: {
    readonly lowerHeightM: number;
    readonly lowerTint: readonly [number, number, number];
  };
}

export const VILLAGE_PILOT_HOUSES: Readonly<Record<number, VillagePilotHouseStyle>> = {
  // First houses to either side of the initial street.
  474364247: { tileCourses: true, stoneReturns: true, chimney: true },
  474364248: { tileCourses: true, chimney: true },
  818885678: { tileCourses: true },
  // Broader footprints down the street, including the southbound view's right edge.
  1509797545: { tileCourses: true, stoneReturns: true },
  1509797544: { tileCourses: true },
  305647007: { tileCourses: true, stoneReturns: true, chimney: true },
  // Calle Mayor 51 and its neighboring three-floor house.
  310458426: { tileCourses: true, chimney: true },
  433198559: { tileCourses: true },
};

/** Photo-led overrides for landmarks that remain in the procedural OSM builder. */
export const VILLAGE_LANDMARK_STYLES: Readonly<Record<number, VillagePilotHouseStyle>> = {
  // Eastern frontage seen in iglesia-trasera.jpg. Shapes remain OSM; heights,
  // colours and garage openings are approximate artistic reconstruction.
  818885707: {forceDetail:true,roofKind:'teja',roofShape:'gable',tileCourses:true,stoneReturns:true,wallHeightM:4.2,facadeMaterialKind:'revoco',facadeTint:[1.12,1.11,1.06],porton:true,portonWidthM:2.8,sparseWindows:true,shutters:false,facadeFocus:{x:3096,z:3961}},
  818885708: {forceDetail:true,roofKind:'teja',roofShape:'shed',tileCourses:true,wallHeightM:3.9,facadeMaterialKind:'revoco',facadeTint:[.87,.81,.74],porton:true,portonWidthM:2.7,sparseWindows:true,shutters:false,facadeFocus:{x:3096,z:3971}},
  818885706: {forceDetail:true,roofKind:'teja',roofShape:'gable',tileCourses:true,stoneReturns:true,wallHeightM:4.2,facadeMaterialKind:'revoco',facadeTint:[1.06,1.02,.94],sparseWindows:true,shutters:false,facadeFocus:{x:3097,z:3989}},
  818885703: {forceDetail:true,roofKind:'teja',roofShape:'gable',tileCourses:true,facadeMaterialKind:'revoco',facadeTint:[1.18,1.02,.55],sparseWindows:false,shutters:false,facadeFocus:{x:3096,z:4002}},
  818885704: {forceDetail:true,roofKind:'teja',roofShape:'gable',tileCourses:true,facadeMaterialKind:'revoco',facadeTint:[1.15,1.02,.61],sparseWindows:false,shutters:false,facadeFocus:{x:3096,z:4007}},
  // Likely El Pájaro footprint: three-storey retail way at the junction.
  // The facade focus is the shared node of the N-120 and BU-703 OSM ways.
  818885695: {
    forceDetail: true,
    roofKind: 'teja',
    roofShape: 'gable',
    tileCourses: true,
    sparseWindows: false,
    shutters: true,
    facadeFocus: { x: 3154.26, z: 4146.45 },
    facadeBands: { lowerHeightM: 3.2, lowerTint: [0.95, 0.91, 0.82] },
  },
  // OSM amenity=cafe node 1502047906 lies inside way 818885685; way 818885684
  // is the attached one-storey annex visible in the supplied Mesón Alba photo.
  818885685: {
    forceDetail: true,
    roofKind: 'teja',
    roofShape: 'gable',
    tileCourses: true,
    stoneReturns: true,
    sparseWindows: false,
    shutters: false,
    facadeFocus: { x: 3133.32, z: 4205.41 },
  },
  818885684: {
    forceDetail: true,
    roofKind: 'teja',
    roofShape: 'gable',
    tileCourses: true,
    sparseWindows: false,
    shutters: false,
    porton: true,
    facadeFocus: { x: 3133.32, z: 4205.41 },
  },
  // OSM doctors node 6068541908 lies inside public building way 479316159.
  // The supplied school/clinic photo supports a light stone upper facade and warm base.
  479316159: {
    forceDetail: true,
    facadeMaterialKind: 'piedra',
    roofKind: 'teja',
    roofShape: 'gable',
    tileCourses: true,
    sparseWindows: false,
    shutters: false,
    facadeFocus: { x: 3105, z: 4052 },
    facadeBands: { lowerHeightM: 3.2, lowerTint: [1.08, 0.96, 0.84] },
  },
};
