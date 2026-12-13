/** Raised access on the church side of OSM retaining wall 474646355.
 * The church's existing flat base supplies the vertical datum; this is an
 * authored urban surface, not a modification of the IGN terrain or N-120.
 */
export const CHURCH_BUILDING_ID = 90614388;
export const CHURCH_RETAINING_WALL_ID = 474646355;
export const CHURCH_ANCHOR = { x: 3067.357, z: 3976.874 };
type Point = readonly [number, number];

export interface ChurchTerrace {
  readonly baseY: number;
  readonly wallWidth: number;
  readonly wallPoints: readonly Point[];
  readonly positions: readonly number[];
  readonly indices: readonly number[];
  readonly rows: readonly { left: Point; right: Point }[];
  wallTopAt(x: number, z: number): number;
}

export function createChurchTerrace(
  footprint: readonly Point[],
  wall: readonly Point[],
  wallWidth: number,
  heightAt: (x: number, z: number) => number,
): ChurchTerrace {
  const baseY = heightAt(CHURCH_ANCHOR.x, CHURCH_ANCHOR.z);
  const minZ = Math.min(...footprint.map(p => p[1]));
  const maxZ = Math.max(...footprint.map(p => p[1]));
  const rampLength = 18;
  const startZ = Math.max(wall[0]![1], minZ - rampLength);
  const endZ = Math.min(wall[wall.length - 1]![1], maxZ + rampLength);
  const weightAt = (z: number): number => {
    const t = Math.max(0, Math.min(1, (z - startZ) / (minZ - startZ), (endZ - z) / (endZ - maxZ)));
    return t * t * (3 - 2 * t);
  };
  const pavingY = (x: number, z: number): number => {
    const ground = heightAt(x, z) + 0.04;
    return ground + Math.max(0, baseY - ground) * weightAt(z);
  };
  const wallXAt = (z: number): number => {
    for (let i = 1; i < wall.length; i++) {
      const a = wall[i - 1]!, b = wall[i]!;
      if (z >= a[1] && z <= b[1]) return a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]);
    }
    throw new Error('iglesia: raised access extends beyond its mapped wall');
  };
  const facadeXAt = (z: number): number => {
    const clampedZ = Math.max(minZ, Math.min(maxZ, z));
    const intersections: number[] = [];
    for (let i = 0; i < footprint.length; i++) {
      const a = footprint[i]!, b = footprint[(i + 1) % footprint.length]!;
      if (clampedZ < Math.min(a[1], b[1]) || clampedZ > Math.max(a[1], b[1])) continue;
      intersections.push(a[1] === b[1] ? Math.max(a[0], b[0]) : a[0] + (b[0] - a[0]) * (clampedZ - a[1]) / (b[1] - a[1]));
    }
    return Math.max(...intersections);
  };
  // Include each mapped corner and each facade setback to avoid cutting across
  // either outline. One-metre subdivisions keep ramp contacts on visible facets.
  const stationZ = new Set([startZ, minZ, maxZ, endZ]);
  for (const [, z] of [...wall, ...footprint]) if (z > startZ && z < endZ) stationZ.add(z);
  for (let z = startZ + 1; z < endZ; z++) stationZ.add(z);
  const positions: number[] = [], indices: number[] = [];
  const rows: { left: Point; right: Point }[] = [];
  for (const z of [...stationZ].sort((a, b) => a - b)) {
    const rightX = wallXAt(z) - wallWidth / 2;
    const weight = weightAt(z);
    const leftX = (rightX - 3) * (1 - weight) + (facadeXAt(z) - 0.05) * weight;
    const left: Point = [leftX, z], right: Point = [rightX, z];
    rows.push({ left, right });
    positions.push(leftX, pavingY(leftX, z), z, rightX, pavingY(rightX, z), z);
    if (rows.length > 1) {
      const a = (rows.length - 2) * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  return {
    baseY, wallWidth, wallPoints:wall, positions, indices, rows,
    wallTopAt: (x, z) => pavingY(x, z) + 0.08,
  };
}
