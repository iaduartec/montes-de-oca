import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import {createChurchTerrace,CHURCH_BUILDING_ID,CHURCH_RETAINING_WALL_ID} from '../../src/environment/church-terrace.ts';
import {createChurchPrecinct,churchRoadXAt,CHURCH_LOW_HOUSES} from '../../src/environment/church-precinct.ts';
import {createChurchCollision} from '../../src/environment/church-collision.ts';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
async function math(path){const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText.replaceAll("'@babylonjs/core/Maths/math.vector'",JSON.stringify(pathToFileURL(resolve('node_modules/@babylonjs/core/Maths/math.vector.js')).href));return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);}
const {createHeightfield}=await math('src/heightfield.ts'),{createRenderedRoadSurface}=await math('src/world/road-surface.ts');
const config=read('public/terrain/config.json'),samplers=new Map([3,4].map(z=>[z,createHeightfield(read(`public/terrain/tiles/tile_3_${z}.json`).grid,1)]));
const heightAt=(x,z)=>samplers.get(Math.floor(z/1000)).heightAt(x,z)-config.verticalDatum;
const buildings=read('public/village/buildings.json').buildings,church=buildings.find(b=>b.id===CHURCH_BUILDING_ID),wall=read('public/village/mapped-walls.json').walls.find(w=>w.id===CHURCH_RETAINING_WALL_ID);
const terrace=createChurchTerrace(church.footprint,wall.points,wall.widthM,heightAt),precinct=createChurchPrecinct(heightAt,(x,z)=>heightAt(x,z)+.12,terrace,buildings);
const surface=createRenderedRoadSurface({heightAt,normalAt:()=>{throw Error('physical contact must use actual facets');}},[{class:'PATH',positions:precinct.paving.positions,indices:precinct.paving.indices,roles:new Uint8Array(precinct.paving.positions.length/3)}]);
for(const batch of [precinct.paving,precinct.stone,precinct.props]){
 assert.ok(batch.positions.every(Number.isFinite)&&batch.colors.every(Number.isFinite));assert.equal(batch.positions.length/3,batch.colors.length/4);
 assert.ok(batch.indices.every(i=>Number.isInteger(i)&&i>=0&&i<batch.positions.length/3));
}
for(const id of CHURCH_LOW_HOUSES)assert.ok(buildings.find(b=>b.id===id).footprint.every(p=>precinct.houseBases.get(id)>=heightAt(...p)),`house ${id} sits above terrain`);
const y=precinct.houseBases.get(818885708);
for(const z of [3960,3968,3972,3988]) {const contact=surface.sampleAt(churchRoadXAt(z)+5.6,z);assert.ok(contact&&Math.abs(contact.height-y)<1e-6,'forecourt matches the level house base');assert.ok(contact.normal.y>.99);}
for(let z=3940;z<=4008;z+=.5)for(const offset of [-3.75,-2,0,2,3.75])assert.equal(surface.sampleAt(churchRoadXAt(z)+offset,z),null,'authored platforms never fill the N-120');
const collision=createChurchCollision(precinct);
const wallRow=terrace.rows.reduce((a,b)=>Math.abs(b.right[1]-3975)<Math.abs(a.right[1]-3975)?b:a);
assert.ok(collision.blockedAt(...wallRow.right,76,.3),'mapped church retaining wall blocks horizontal crossing');
for(const p of [wall.points[0],wall.points.at(-1)])assert.ok(collision.blockedAt(...p,heightAt(...p),.3),'unchanged ends of mapped church wall are also solid');
assert.ok(collision.blockedAt(3074,3975,78,.3),'church interior blocked');
assert.ok(collision.blockedAt(3118,3961,y,.3),'house interior blocked');
assert.ok(collision.blockedAt(churchRoadXAt(3990.7)+6.25,3990.7,y,.3),'bin interior is solid');
assert.ok(collision.resolve([3000,3975],[3200,3975],75,.3).blocked,'long swept path cannot bypass the area bounds');
assert.ok(!collision.blockedAt(churchRoadXAt(3975),3975,74,1),'main lane remains open');
const crossed=collision.resolve([3094,3975],[3080,3975],75,.3);assert.ok(crossed.blocked&&crossed.x>3084,'swept movement cannot tunnel through retaining wall');
assert.deepEqual(collision.resolve([2000,2000],[2001,2000],0,2),{x:2001,z:2000,blocked:false},'other map cells unchanged');
const walkway=surface.sampleAt(3084.5,3975);assert.ok(walkway&&walkway.height===terrace.baseY,'terrace support remains intact');
const total=[precinct.paving,precinct.stone,precinct.props].reduce((s,b)=>s+b.indices.length/3,0);assert.ok(total<15000,'local static geometry budget');
console.log(`PASS church precinct: finite batches, frontage support, clear N-120, swept obstacles, preserved datum; ${total} triangles in 3 batches`);
