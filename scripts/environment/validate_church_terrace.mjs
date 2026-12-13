import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { createChurchTerrace, CHURCH_ANCHOR, CHURCH_BUILDING_ID, CHURCH_RETAINING_WALL_ID } from '../../src/environment/church-terrace.ts';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const importMath = async path => {
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText.replaceAll("'@babylonjs/core/Maths/math.vector'", JSON.stringify(pathToFileURL(resolve('node_modules/@babylonjs/core/Maths/math.vector.js')).href));
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
};
const { createHeightfield } = await importMath('src/heightfield.ts');
const { createRenderedRoadSurface } = await importMath('src/world/road-surface.ts');
const config = json('public/terrain/config.json');
const samplers = new Map([3, 4].map(z => [`3,${z}`, createHeightfield(json(`public/terrain/tiles/tile_3_${z}.json`).grid, config.worldScale)]));
const heightAt = (x, z) => samplers.get(`${Math.floor(x/1000)},${Math.floor(z/1000)}`).heightAt(x,z) - config.verticalDatum * config.worldScale;
const church = json('public/village/buildings.json').buildings.find(b => b.id === CHURCH_BUILDING_ID);
const wall = json('public/village/mapped-walls.json').walls.find(w => w.id === CHURCH_RETAINING_WALL_ID);
const terrace = createChurchTerrace(church.footprint, wall.points, wall.widthM, heightAt);
const surface = createRenderedRoadSurface({heightAt, normalAt: () => { throw Error('test must sample actual terrace facets'); }}, [
  { class:'PATH', positions:terrace.positions, indices:terrace.indices, roles:new Uint8Array(terrace.positions.length/3) },
]);
assert.equal(terrace.baseY, heightAt(CHURCH_ANCHOR.x, CHURCH_ANCHOR.z), 'access and church share one datum');
assert.ok(terrace.positions.every(Number.isFinite), 'no degenerate coordinates at footprint corners');
for (const row of terrace.rows) assert.ok(row.left[0] < row.right[0], 'path remains west of the retaining wall');
for (const z of [3965,3972,3978,3983]) {
  const x = 3084.5;
  const contact = surface.sampleAt(x,z);
  assert.ok(contact && Math.abs(contact.height-terrace.baseY) < 1e-8, 'east access supports church at its existing base');
  assert.ok(contact.normal.y > .999, 'plateau contacts match the level paving');
  assert.ok(terrace.wallTopAt(x,z) >= contact.height, 'wall reaches the access surface');
  assert.ok(contact.height-heightAt(x,z) > 1, 'regression: original one-metre-plus void is filled');
}
for (const row of [terrace.rows[0], terrace.rows.at(-1)]) {
  const x = (row.left[0]+row.right[0])/2, z = row.left[1];
  const contact = surface.sampleAt(x,z);
  assert.ok(contact && Math.abs(contact.height-heightAt(x,z)-.04) < .01, 'ramp rejoins existing ground without a step');
}
for (const z of [3945,3965,3975,3985,4005]) {
  const x = 3087.53+(3095.37-3087.53)*(z-3935.05)/(4019.83-3935.05);
  for (const offset of [-3.75,-2,0,2,3.75]) assert.equal(surface.sampleAt(x+offset,z), null, 'terrace does not lift any part of the N-120 carriageway');
}
assert.equal(surface.sampleAt(3030,3975), null, 'unrelated village surfaces remain untouched');
assert.ok(terrace.indices.length/3 < 500, 'bounded access geometry budget');
console.log(`PASS church terrace: shared datum, east-side support, ramps, wall and N-120 clearance; ${terrace.indices.length/3} paving triangles`);
