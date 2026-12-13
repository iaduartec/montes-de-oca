import assert from 'node:assert/strict';

let facadeKits = {};
try {
  facadeKits = await import('../../src/environment/village-facade-kits.ts');
} catch {
  // Fail below with the missing behavior instead of treating an absent module as a test error.
}
const pilot = await import('../../src/environment/village-pilot.ts');

assert.equal(typeof facadeKits.selectVillageFacadeKit, 'function', 'procedural houses have a shared facade-kit selector');
assert.equal(typeof facadeKits.nearestFacadeRoutePoint, 'function', 'route-frontage selection returns the nearest route point');

const ids = Array.from({ length: 90 }, (_, index) => 4_700_000 + index * 101);
const selected = ids.map((id) => facadeKits.selectVillageFacadeKit(id));
assert.deepEqual(
  ids.map((id) => facadeKits.selectVillageFacadeKit(id)),
  selected,
  'a building keeps the same stylistic kit across loads',
);
assert.ok(new Set(selected.map((kit) => kit.id)).size >= 3, 'nearby buildings receive several facade profiles');
assert.ok(selected.every((kit) => typeof kit.tileCourses === 'boolean' && typeof kit.porton === 'boolean'), 'kits select reusable roof and entrance parts');

const footprint = [[5, -2], [10, -2], [10, 2], [5, 2]];
const onStreet = facadeKits.nearestFacadeRoutePoint(footprint, [{ x: 0, z: 0 }, { x: 20, z: 0 }]);
assert.ok(onStreet, 'route frontage is found for a neighboring footprint');
assert.ok(onStreet.distanceM <= 1e-6, `a route touching the footprint edge has zero frontage gap (${onStreet.distanceM})`);
assert.ok(Math.abs(onStreet.x - 5) <= 1, `frontage direction points toward the nearest house edge (${onStreet.x})`);

const far = facadeKits.nearestFacadeRoutePoint(footprint, [{ x: 0, z: 32 }, { x: 20, z: 32 }]);
assert.ok(far && far.distanceM > 28, 'houses outside the configured frontage radius stay unselected');

const elPajaro = pilot.VILLAGE_LANDMARK_STYLES?.[818885695];
assert.equal(pilot.VILLAGE_PILOT_HOUSES[818885695], undefined, 'El Pájaro remains procedural and is not marked as a baked pilot asset');
assert.equal(elPajaro?.forceDetail, true, 'El Pájaro receives landmark facade details outside the spawn route');
assert.equal(elPajaro?.roofKind, 'teja', 'El Pájaro uses the photo-supported tile roof instead of mapped chapa');
assert.equal(elPajaro?.roofShape, 'gable', 'El Pájaro keeps a legible pitched roof silhouette');
assert.deepEqual(elPajaro?.facadeFocus, { x: 3154.26, z: 4146.45 }, 'El Pájaro facade faces the OSM junction node');
assert.deepEqual(elPajaro?.facadeBands, { lowerHeightM: 3.2, lowerTint: [0.95, 0.91, 0.82] }, 'El Pájaro separates the beige ground floor from its terracotta upper floors');

const mesonAlba = pilot.VILLAGE_LANDMARK_STYLES?.[818885685];
const mesonAlbaAnnex = pilot.VILLAGE_LANDMARK_STYLES?.[818885684];
assert.equal(pilot.VILLAGE_PILOT_HOUSES[818885685], undefined, 'Mesón Alba remains a procedural OSM building');
assert.equal(mesonAlba?.forceDetail, true, 'Mesón Alba receives facade details outside spawn LOD');
assert.equal(mesonAlba?.roofKind, 'teja', 'Mesón Alba uses the photo-supported tile roof');
assert.equal(mesonAlba?.roofShape, 'gable', 'Mesón Alba keeps the pitched roof silhouette');
assert.equal(mesonAlba?.tileCourses, true, 'Mesón Alba roof keeps tile courses');
assert.equal(mesonAlba?.stoneReturns, true, 'Mesón Alba receives subtle stone corner returns');
assert.equal(mesonAlba?.sparseWindows, false, 'Mesón Alba keeps a regular window rhythm');
assert.equal(mesonAlba?.shutters, false, 'Mesón Alba windows keep the photographed open trim');
assert.deepEqual(mesonAlba?.facadeFocus, { x: 3133.32, z: 4205.41 }, 'Mesón Alba facade faces the mapped BU-703 frontage');
assert.equal(mesonAlbaAnnex?.forceDetail, true, 'the connected one-storey annex receives roof and storefront detail');
assert.equal(mesonAlbaAnnex?.roofKind, 'teja', 'the annex uses the photo-supported tile roof');
assert.equal(mesonAlbaAnnex?.roofShape, 'gable', 'the annex keeps a pitched roof silhouette');
assert.equal(mesonAlbaAnnex?.porton, true, 'the annex keeps a broad service entrance');

const schools = pilot.VILLAGE_LANDMARK_STYLES?.[479316159];
assert.equal(pilot.VILLAGE_PILOT_HOUSES[479316159], undefined, 'the schools remain procedural instead of becoming a baked asset');
assert.equal(schools?.forceDetail, true, 'the mapped consultorio receives facade details outside spawn LOD');
assert.equal(schools?.facadeMaterialKind, 'piedra', 'the consultorio uses the photographed upper stone facade');
assert.equal(schools?.roofShape, 'gable', 'the schools keep a traditional pitched roof');
assert.equal(schools?.tileCourses, true, 'the school roof carries a subtle tile rhythm');
assert.deepEqual(schools?.facadeFocus, { x: 3105, z: 4052 }, 'the consultorio facade faces its nearest Calle Mayor frontage');
assert.deepEqual(schools?.facadeBands, { lowerHeightM: 3.2, lowerTint: [1.08, 0.96, 0.84] }, 'the lower consultorio level keeps a warm beige band');

console.log('village facade kits: deterministic profiles and route frontage OK');
