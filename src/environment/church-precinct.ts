/** Photo-informed urban platforms, restricted to the church's immediate street.
 * OSM supplies XY footprints; elevations remain explicit artistic estimates,
 * not new IGN measurements. Main carriageway and terrain are never deformed.
 */
import type { ChurchTerrace } from './church-terrace';
export type PrecinctPoint = readonly [number, number];
type P3 = readonly [number, number, number];
type Tint = readonly [number, number, number];
export interface PrecinctBatch { positions: number[]; indices: number[]; colors: number[]; }
export interface PrecinctBuilding { readonly id: number; readonly footprint: readonly PrecinctPoint[]; }
export interface PrecinctBarrier { readonly a: PrecinctPoint; readonly b: PrecinctPoint; readonly bottom: number; readonly top: number; readonly width: number; }
export interface ChurchPrecinct {
  readonly paving: PrecinctBatch;
  readonly stone: PrecinctBatch;
  readonly props: PrecinctBatch;
  readonly barriers: readonly PrecinctBarrier[];
  readonly buildings: readonly PrecinctBuilding[];
  readonly houseBases: ReadonlyMap<number, number>;
}
export const CHURCH_LOW_HOUSES = [818885707, 818885708, 818885706] as const;
// Actual OSM N-120 centreline alongside these footprints, not a moved road.
export const churchRoadXAt = (z: number): number => 3087.53 + (3095.37 - 3087.53) * (z - 3935.05) / (4019.83 - 3935.05);
const empty = (): PrecinctBatch => ({ positions: [], indices: [], colors: [] });
function face(batch: PrecinctBatch, points: readonly P3[], color: Tint): void {
  const start = batch.positions.length / 3;
  for (const p of points) { batch.positions.push(...p); batch.colors.push(...color, 1); }
  for (let i=1;i<points.length-1;i++) batch.indices.push(start,start+i,start+i+1);
}
function box(batch: PrecinctBatch, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: Tint): void {
  const p: P3[] = [[x-sx/2,y-sy/2,z-sz/2],[x+sx/2,y-sy/2,z-sz/2],[x+sx/2,y-sy/2,z+sz/2],[x-sx/2,y-sy/2,z+sz/2],
    [x-sx/2,y+sy/2,z-sz/2],[x+sx/2,y+sy/2,z-sz/2],[x+sx/2,y+sy/2,z+sz/2],[x-sx/2,y+sy/2,z+sz/2]];
  for (const ids of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]) face(batch,ids.map(i=>p[i]!),color);
}
function beam(batch: PrecinctBatch, a: P3, b: P3, width: number, color: Tint): void {
  const dx=b[0]-a[0],dz=b[2]-a[2],length=Math.hypot(dx,dz);
  if (length<.01) return;
  const nx=-dz/length*width/2,nz=dx/length*width/2;
  const corners: P3[] = [[a[0]+nx,a[1]-width/2,a[2]+nz],[b[0]+nx,b[1]-width/2,b[2]+nz],
    [b[0]-nx,b[1]-width/2,b[2]-nz],[a[0]-nx,a[1]-width/2,a[2]-nz],
    [a[0]+nx,a[1]+width/2,a[2]+nz],[b[0]+nx,b[1]+width/2,b[2]+nz],
    [b[0]-nx,b[1]+width/2,b[2]-nz],[a[0]-nx,a[1]+width/2,a[2]-nz]];
  for (const ids of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]) face(batch,ids.map(i=>corners[i]!),color);
}

export function createChurchPrecinct(
  heightAt: (x: number,z: number)=>number,
  roadHeightAt: (x: number,z: number)=>number,
  terrace: ChurchTerrace,
  buildings: readonly PrecinctBuilding[],
): ChurchPrecinct {
  const paving=empty(),stone=empty(),props=empty(),barriers: PrecinctBarrier[]=[],houseBases=new Map<number,number>(),solidProps:PrecinctBuilding[]=[];
  const stoneColor: Tint=[.48,.435,.355],capColor: Tint=[.59,.565,.5],metal: Tint=[.032,.04,.036];
  const pavingColor: Tint=[.31,.30,.275];
  const lowHouses=buildings.filter(b=>CHURCH_LOW_HOUSES.includes(b.id as typeof CHURCH_LOW_HOUSES[number]));
  const sharedHouseBase=Math.max(...lowHouses.flatMap(h=>h.footprint.map(([x,z])=>Math.max(heightAt(x,z)+.04,roadHeightAt(churchRoadXAt(z)+3.5,z)+.8))));
  const wall=(a:PrecinctPoint,b:PrecinctPoint,topA:number,topB:number,width=.38):void=>{
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.ceil(length);
    const nx=-(b[1]-a[1])/length*width/2,nz=(b[0]-a[0])/length*width/2;
    for(let i=0;i<steps;i++) {
      const t=i/steps,u=(i+1)/steps;
      const x0=a[0]+(b[0]-a[0])*t,z0=a[1]+(b[1]-a[1])*t,x1=a[0]+(b[0]-a[0])*u,z1=a[1]+(b[1]-a[1])*u;
      const y0=topA+(topB-topA)*t,y1=topA+(topB-topA)*u;
      for(const side of [-1,1]) face(stone,[[x0+nx*side,heightAt(x0+nx*side,z0+nz*side)-.15,z0+nz*side],
        [x1+nx*side,heightAt(x1+nx*side,z1+nz*side)-.15,z1+nz*side],[x1+nx*side,y1,z1+nz*side],[x0+nx*side,y0,z0+nz*side]],stoneColor);
      face(stone,[[x0-nx,y0,z0-nz],[x1-nx,y1,z1-nz],[x1+nx,y1,z1+nz],[x0+nx,y0,z0+nz]],capColor);
    }
    barriers.push({a,b,bottom:Math.min(heightAt(...a),heightAt(...b))-.2,top:Math.max(topA,topB),width});
  };
  const rail=(a:PrecinctPoint,b:PrecinctPoint,ya:number,yb:number,wood=false):void=>{
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.max(1,Math.ceil(length/1.5)),tint:Tint=wood?[.25,.24,.16]:metal;
    for(let i=0;i<=count;i++){const t=i/count;box(props,a[0]+(b[0]-a[0])*t,ya+(yb-ya)*t+.49,a[1]+(b[1]-a[1])*t,.07,.98,.07,tint);}
    for(const h of wood?[.45,.9]:[.12,.95]) beam(props,[a[0],ya+h,a[1]],[b[0],yb+h,b[1]],wood?.07:.045,tint);
    if(!wood) for(let d=.15;d<length;d+=.18){const t=d/length;box(props,a[0]+(b[0]-a[0])*t,ya+(yb-ya)*t+.53,a[1]+(b[1]-a[1])*t,.022,.76,.022,metal);}
    barriers.push({a,b,bottom:Math.min(ya,yb),top:Math.max(ya,yb)+.98,width:.07});
  };
  const terraceOffset=paving.positions.length/3;
  paving.positions.push(...terrace.positions);paving.indices.push(...terrace.indices.map(i=>i+terraceOffset));
  for(let i=0;i<terrace.positions.length/3;i++)paving.colors.push(...pavingColor,1);
  // The unchanged mapped tails at both ends are also solid. Their two-metre
  // visual cells live in the existing village batch, outside our paving extent.
  const firstZ=terrace.rows[0]!.right[1],lastZ=terrace.rows.at(-1)!.right[1];
  for(let i=1;i<terrace.wallPoints.length;i++){
    const a=terrace.wallPoints[i-1]!,b=terrace.wallPoints[i]!;
    for(const [lo,hi] of [[a[1],Math.min(b[1],firstZ)],[Math.max(a[1],lastZ),b[1]]]){
      if(hi!<=lo!)continue;
      const point=(z:number):PrecinctPoint=>[a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]),z];
      const p=point(lo!),q=point(hi!);
      barriers.push({a:p,b:q,bottom:Math.min(heightAt(...p),heightAt(...q))-.2,top:Math.max(heightAt(...p),heightAt(...q))+.57,width:terrace.wallWidth});
    }
  }
  // Existing western retaining wall and raised footpath: rails share exactly
  // the terrace's row elevations, including its declining southern ramp.
  for(let i=1;i<terrace.rows.length;i++) {
    const a=terrace.rows[i-1]!.right,b=terrace.rows[i]!.right;
    const ya=terrace.positions[(i-1)*6+4]!+.08,yb=terrace.positions[i*6+4]!+.08;
    const half=terrace.wallWidth/2,wa:PrecinctPoint=[a[0]+half,a[1]],wb:PrecinctPoint=[b[0]+half,b[1]];
    wall(wa,wb,Math.max(ya,heightAt(...wa)+.57),Math.max(yb,heightAt(...wb)+.57),terrace.wallWidth);
    const leftA=terrace.rows[i-1]!.left,leftB=terrace.rows[i]!.left;
    wall(leftA,leftB,terrace.positions[(i-1)*6+1]!,terrace.positions[i*6+1]!, .1);
    if(a[1]>=3952&&b[1]<=4000) rail(a,b,ya,yb);
  }
  // Frontage platforms for the actual three low eastern footprints. Each base
  // is level; the connecting northern/southern pieces ramp over >=6m.
  for(const id of CHURCH_LOW_HOUSES) {
    const house=buildings.find(b=>b.id===id); if(!house) throw new Error(`iglesia: missing neighbouring footprint ${id}`);
    const z0=Math.min(...house.footprint.map(p=>p[1])),z1=Math.max(...house.footprint.map(p=>p[1]));
    const xm=Math.min(...house.footprint.map(p=>p[0]));
    const base=sharedHouseBase;
    houseBases.set(id,base);
    const lo=Math.ceil(z0),hi=Math.floor(z1);
    const frontAt=(z:number)=>churchRoadXAt(z)+5.25;
    for(let z=lo;z<hi;z++) {
      const x0=frontAt(z),x1=frontAt(z+1);
      face(paving,[[x0,base,z],[x0,base,z+1],[xm+.02,base,z+1],[xm+.02,base,z]],pavingColor);
      // Narrow low sidewalk stays beside road; high level is explained by wall.
      const outer0=churchRoadXAt(z)+4.15,outer1=churchRoadXAt(z+1)+4.15;
      const ground0=roadHeightAt(outer0,z)+.04,ground1=roadHeightAt(outer1,z+1)+.04;
      face(paving,[[outer0,ground0,z],[outer1,ground1,z+1],[x1-.2,ground1,z+1],[x0-.2,ground0,z]],capColor);
    }
    wall([frontAt(lo),lo],[frontAt(hi),hi],base+.08,base+.08);
    // The nearest paved forecourt remains open at its southern ramp for access.
    if(id===818885707) {
      const zStart=lo-6;
      for(let z=zStart;z<lo;z++){
        const t0=(z-zStart)/6,t1=(z+1-zStart)/6;
        const xa=frontAt(z),xb=frontAt(z+1),endX=xm+.02;
        const y0=roadHeightAt(xa,z)+.04+(base-roadHeightAt(xa,z)-.04)*t0;
        const y1=roadHeightAt(xb,z+1)+.04+(base-roadHeightAt(xb,z+1)-.04)*t1;
        face(paving,[[xa,y0,z],[xb,y1,z+1],[endX,y1,z+1],[endX,y0,z]],pavingColor);
        wall([xa,z],[xb,z+1],y0,y1);
      }
    }
    if(id===818885706) rail([frontAt(lo)+.12,lo+.3],[frontAt(hi)+.12,hi-.3],base+.08,base+.08,true);
  }
  // Close short gaps between platform pieces with a ramp, not exposed DEM facets.
  const houses=CHURCH_LOW_HOUSES.map(id=>buildings.find(b=>b.id===id)!).sort((a,b)=>Math.min(...a.footprint.map(p=>p[1]))-Math.min(...b.footprint.map(p=>p[1])));
  for(let i=1;i<houses.length;i++){
    const a=houses[i-1]!,b=houses[i]!,z0=Math.floor(Math.max(...a.footprint.map(p=>p[1]))),z1=Math.ceil(Math.min(...b.footprint.map(p=>p[1])));
    if(z1<=z0) continue;
    const y0=houseBases.get(a.id)!,y1=houseBases.get(b.id)!,xmax=Math.min(...a.footprint.map(p=>p[0]),...b.footprint.map(p=>p[0]));
    for(let z=z0;z<z1;z++){const t0=(z-z0)/(z1-z0),t1=(z+1-z0)/(z1-z0),x0=churchRoadXAt(z)+5.25,x1=churchRoadXAt(z+1)+5.25;
      face(paving,[[x0,y0+(y1-y0)*t0,z],[x1,y0+(y1-y0)*t1,z+1],[xmax,y0+(y1-y0)*t1,z+1],[xmax,y0+(y1-y0)*t0,z]],pavingColor);
      wall([x0,z],[x1,z+1],y0+(y1-y0)*t0,y0+(y1-y0)*t1);
    }
  }
  // Bins visible in the reference: two blue bodies, lid lips, feet and panels,
  // packed into the shared prop batch rather than individual meshes.
  const binBase=houseBases.get(818885708)!;
  for(const [i,z] of [3990.7,3992.5].entries()){
    const x=churchRoadXAt(z)+6.25,blue:Tint=i?[.025,.075,.29]:[.035,.095,.36];
    box(props,x,binBase+.9,z,1.15,1.7,1.45,blue);box(props,x,binBase+1.78,z,1.23,.13,1.52,[.055,.13,.4]);
    for(const dz of [-.5,.5]) box(props,x,binBase+.075,z+dz,.85,.15,.12,metal);
    box(props,x-.58,binBase+.95,z,.035,.65,.7,[.25,.35,.51]);
    const ring:PrecinctPoint[]=[[x-.575,z-.725],[x+.575,z-.725],[x+.575,z+.725],[x-.575,z+.725]];
    for(let j=0;j<4;j++)barriers.push({a:ring[j]!,b:ring[(j+1)%4]!,bottom:binBase,top:binBase+1.85,width:.03});
    solidProps.push({id:-1-i,footprint:ring});
    for(const h of [.36,1.35]) box(props,x-.59,binBase+h,z,.055,.055,1.34,[.07,.17,.45]);
  }
  // Traditional black lanterns on final terrace surface; 3.4m poles and compact
  // four-sided glazed heads, not live point lights/shadow maps per lamp.
  for(const z of [3959,3993]){
    const index=terrace.rows.findIndex((row,i)=>i<terrace.rows.length-1&&row.right[1]<=z&&terrace.rows[i+1]!.right[1]>=z);
    if(index<0)throw new Error('iglesia: lamp outside terrace');
    const a=terrace.rows[index]!.right,b=terrace.rows[index+1]!.right,t=(z-a[1])/(b[1]-a[1]);
    const x=a[0]+(b[0]-a[0])*t-.5,y=terrace.positions[index*6+4]!+(terrace.positions[(index+1)*6+4]!-terrace.positions[index*6+4]!)*t;
    barriers.push({a:[x,z],b:[x,z],bottom:y,top:y+4.11,width:.32});
    box(props,x,y+.12,z,.32,.24,.32,metal);box(props,x,y+1.65,z,.075,3.3,.075,metal);
    box(props,x,y+3.32,z,.42,.07,.42,metal);box(props,x,y+3.62,z,.29,.5,.29,[.23,.255,.235]);
    for(const dx of [-.18,.18])for(const dz of [-.18,.18])box(props,x+dx,y+3.6,z+dz,.035,.56,.035,metal);
    box(props,x,y+3.9,z,.47,.12,.47,metal);box(props,x,y+4.03,z,.08,.16,.08,metal);
  }
  // A narrow garden accompanies the church; the wall-side walking strip stays
  // clear. Only five compact planted shrubs/cypresses, all in the prop batch.
  for(let i=1;i<terrace.rows.length;i++){
    const a=terrace.rows[i-1]!,b=terrace.rows[i]!;
    if(a.left[1]<3965||b.left[1]>3983||a.right[0]-a.left[0]<3.4||b.right[0]-b.left[0]<3.4)continue;
    const ya=terrace.positions[(i-1)*6+1]!+.015,yb=terrace.positions[i*6+1]!+.015;
    face(props,[[a.left[0]+.3,ya,a.left[1]],[b.left[0]+.3,yb,b.left[1]],[b.right[0]-1.65,yb,b.right[1]],[a.right[0]-1.65,ya,a.right[1]]],[.15,.19,.075]);
  }
  for(const z of [3966,3970,3975,3979,3982]){
    const row=terrace.rows.reduce((best,row)=>Math.abs(row.left[1]-z)<Math.abs(best.left[1]-z)?row:best,terrace.rows[0]!);
    if(row.right[0]-row.left[0]<3)continue;
    const index=terrace.rows.indexOf(row),x=(row.left[0]+row.right[0]-1.65)/2,y=terrace.positions[index*6+1]!+.02;
    const tall=z===3966||z===3982,h=tall?2.5:.8,r=tall?.43:.55;
    box(props,x,y+.23,z,.08,.45,.08,[.19,.135,.075]);
    for(let band=0;band<3;band++){
      const bottom=y+.18+band*h*.23,top=y+.18+h*(.7+band*.15),radius=r*(1-band*.21);
      for(let k=0;k<7;k++){const a=k*Math.PI*2/7,b=(k+1)*Math.PI*2/7;
        face(props,[[x+Math.cos(a)*radius,bottom,z+Math.sin(a)*radius],[x+Math.cos(b)*radius,bottom,z+Math.sin(b)*radius],[x,top,z]],k%2?[.08,.13,.052]:[.10,.16,.063]);
      }
    }
  }
  // Urban foundations close every façade edge down to the original ground.
  // Full footprint platforms live beneath inaccessible buildings, not over road.
  for(const building of buildings.filter(b=>b.id===90614388||CHURCH_LOW_HOUSES.includes(b.id as typeof CHURCH_LOW_HOUSES[number]))) {
    const base=building.id===90614388?terrace.baseY:houseBases.get(building.id)!;
    for(let i=0;i<building.footprint.length;i++)wall(building.footprint[i]!,building.footprint[(i+1)%building.footprint.length]!,base,base,.1);
  }
  return {paving,stone,props,barriers,houseBases,buildings:[...buildings.filter(b=>b.id===90614388||CHURCH_LOW_HOUSES.includes(b.id as typeof CHURCH_LOW_HOUSES[number])),...solidProps]};
}
