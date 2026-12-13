import type { ChurchPrecinct, PrecinctPoint } from './church-precinct';
export interface ChurchMovement { readonly x:number;readonly z:number;readonly blocked:boolean; }
const dist=(p:PrecinctPoint,a:PrecinctPoint,b:PrecinctPoint):number=>{
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)));
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz);
};
function inside(p:PrecinctPoint,ring:readonly PrecinctPoint[]):boolean{
  let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++) {const a=ring[i]!,b=ring[j]!;
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }return hit;
}
/** Local swept-circle obstacle guard at integration level. Off-site O(1) no-op;
 * actor physics, suspension and mission integration retain their existing rules.
 */
export function createChurchCollision(precinct:ChurchPrecinct): {
  resolve(from:PrecinctPoint,to:PrecinctPoint,feetY:number,radius:number):ChurchMovement;
  blockedAt(x:number,z:number,feetY:number,radius:number):boolean;
} {
  const walls=precinct.barriers.map(b=>({...b,minX:Math.min(b.a[0],b.b[0])-b.width,maxX:Math.max(b.a[0],b.b[0])+b.width,
    minZ:Math.min(b.a[1],b.b[1])-b.width,maxZ:Math.max(b.a[1],b.b[1])+b.width}));
  const houses=precinct.buildings.map(b=>({...b,minX:Math.min(...b.footprint.map(p=>p[0])),maxX:Math.max(...b.footprint.map(p=>p[0])),
    minZ:Math.min(...b.footprint.map(p=>p[1])),maxZ:Math.max(...b.footprint.map(p=>p[1]))}));
  const inArea=(x:number,z:number,r:number)=>x+r>=3045&&x-r<=3130&&z+r>=3938&&z-r<=4017;
  const blockedAt=(x:number,z:number,y:number,r:number):boolean=>{
    if(!inArea(x,z,r))return false;
    const p:PrecinctPoint=[x,z];
    for(const h of houses){if(x+r<h.minX||x-r>h.maxX||z+r<h.minZ||z-r>h.maxZ)continue;
      if(inside(p,h.footprint)||h.footprint.some((a,i)=>dist(p,a,h.footprint[(i+1)%h.footprint.length]!)<r))return true;
    }
    for(const b of walls){if(y>=b.top+.03||y+1.6<=b.bottom||x+r<b.minX||x-r>b.maxX||z+r<b.minZ||z-r>b.maxZ)continue;
      if(dist(p,b.a,b.b)<r+b.width/2)return true;
    }return false;
  };
  const resolve=(from:PrecinctPoint,to:PrecinctPoint,y:number,r:number):ChurchMovement=>{
    if(Math.max(from[0],to[0])+r<3045||Math.min(from[0],to[0])-r>3130||Math.max(from[1],to[1])+r<3938||Math.min(from[1],to[1])-r>4017)return{x:to[0],z:to[1],blocked:false};
    // Debug teleports or loading into an obstacle may always leave it; no trap.
    if(blockedAt(...from,y,r))return{x:to[0],z:to[1],blocked:false};
    const steps=Math.max(1,Math.ceil(Math.hypot(to[0]-from[0],to[1]-from[1])/.2));
    let last=from;
    for(let i=1;i<=steps;i++){
      const t=i/steps,p:PrecinctPoint=[from[0]+(to[0]-from[0])*t,from[1]+(to[1]-from[1])*t];
      if(blockedAt(...p,y,r))return{x:last[0],z:last[1],blocked:true};
      last=p;
    }return{x:to[0],z:to[1],blocked:false};
  };
  return {resolve,blockedAt};
}
