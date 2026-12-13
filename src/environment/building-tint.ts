export type BuildingTint = readonly [number, number, number];

/** Deliberate facade palettes for landmarks whose identity depends on their color. */
const LANDMARK_TINTS: Readonly<Record<number, BuildingTint>> = {
  // The adjacent three-storey revoco buildings above Plaza de la Iglesia form
  // the ochre block visible behind the church in the supplied references.
  818885703: [1.04, 0.9, 0.68],
  818885704: [1.04, 0.9, 0.68],
  // Three-storey retail footprint at the N-120 / BU-703 junction, the strongest
  // OSM match for El Pájaro's terracotta facade in the supplied photo.
  818885695: [1.06, 0.72, 0.62],
  // OSM cafe node 1502047906 falls inside way 818885685; way 818885684 is its
  // adjacent one-storey annex. Warm stone tint keeps both parts legible together.
  818885685: [0.98, 0.92, 0.82],
  818885684: [0.98, 0.92, 0.82],
  // Mapped consultorio node falls inside public way 479316159; brighten its stone.
  479316159: [1.3, 1.26, 1.16],
};

/** Deterministic RGB multipliers; ordinary houses keep subtle palette variation. */
export function buildingTint(id: number): BuildingTint {
  const landmarkTint = LANDMARK_TINTS[id];
  if (landmarkTint) return landmarkTint;

  let hash = (id ^ 0x9e3779b9) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;

  const brightness = 0.95 + ((hash & 0xffff) / 0xffff) * 0.1;
  const warm = 0.985 + (((hash >>> 16) & 0xff) / 0xff) * 0.03;
  const cool = 0.985 + (((hash >>> 24) & 0xff) / 0xff) * 0.03;
  return [brightness * warm, brightness, brightness * cool];
}

/** A wider, warm roof palette keeps clay tile varied without changing materials. */
export function buildingRoofTint(id: number): BuildingTint {
  let hash = (id ^ 0x85ebca6b) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0xc2b2ae35) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 0x27d4eb2f) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;

  const brightness = 0.88 + ((hash & 0xffff) / 0xffff) * 0.24;
  const red = 0.98 + (((hash >>> 16) & 0xff) / 0xff) * 0.05;
  const blue = 0.93 + (((hash >>> 24) & 0xff) / 0xff) * 0.05;
  return [brightness * red, brightness, brightness * blue];
}
