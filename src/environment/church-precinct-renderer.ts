import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { Scene } from '@babylonjs/core/scene';
import type { ChurchPrecinct, PrecinctBatch } from './church-precinct';

/** Three static material batches for the entire local streetscape. */
export function renderChurchPrecinct(scene: Scene, precinct: ChurchPrecinct): {meshes: readonly Mesh[];dispose():void} {
  const stoneSource=scene.getMaterialByName('church:stone');
  if(!(stoneSource instanceof PBRMaterial)||!stoneSource.albedoTexture||!stoneSource.bumpTexture||!stoneSource.metallicTexture) throw new Error('iglesia: retaining walls require the loaded church stone maps');
  // RawTexture cannot be reconstructed by PBRMaterial.clone serialization:
  // it becomes a blank URL texture. Share the original scene-owned maps.
  const stone=new PBRMaterial('church:retaining-stone',scene);
  stone.albedoTexture=stoneSource.albedoTexture;stone.bumpTexture=stoneSource.bumpTexture;stone.metallicTexture=stoneSource.metallicTexture;
  stone.useRoughnessFromMetallicTextureAlpha=false;stone.useRoughnessFromMetallicTextureGreen=true;stone.useMetallnessFromMetallicTextureBlue=true;
  const paving=new PBRMaterial('church:forecourt',scene),props=new PBRMaterial('church:furniture',scene);
  for(const mat of [stone,paving,props]){mat.albedoColor=Color3.White();mat.metallic=0;mat.roughness=.95;mat.backFaceCulling=false;}
  const size=128,data=new Uint8Array(size*size*4);
  // Original muted concrete/aggregate surface, no imagery or external assets.
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const h=(Math.imul(x+31,374761393)^Math.imul(y+73,668265263))>>>0;
    const grain=226+(h%23);data.set([grain,grain,grain,255],(y*size+x)*4);
  }
  const aggregate=RawTexture.CreateRGBATexture(data,size,size,scene,true,false,Texture.TRILINEAR_SAMPLINGMODE);
  aggregate.gammaSpace=true;aggregate.name='church:aggregate';aggregate.wrapU=aggregate.wrapV=Texture.WRAP_ADDRESSMODE;
  paving.albedoTexture=aggregate;
  const meshes:Mesh[]=[];
  const make=(name:string,batch:PrecinctBatch,material:PBRMaterial):void=>{
    if(batch.indices.length===0)return;
    const normals:number[]=[],uvs:number[]=[];VertexData.ComputeNormals(batch.positions,batch.indices,normals);
    for(let i=0;i<batch.positions.length;i+=3){const x=batch.positions[i]!,y=batch.positions[i+1]!,z=batch.positions[i+2]!;
      const horizontal=Math.abs(normals[i+1]!)>.65;
      uvs.push((horizontal||Math.abs(normals[i+2]!)>=Math.abs(normals[i]!)?x:z)/3.2,(horizontal?z:y)/3.2);
    }
    const vd=new VertexData();vd.positions=batch.positions;vd.indices=batch.indices;vd.normals=normals;vd.uvs=uvs;vd.colors=batch.colors;
    const mesh=new Mesh(name,scene);vd.applyToMesh(mesh);mesh.material=material;mesh.isPickable=true;mesh.receiveShadows=true;mesh.freezeWorldMatrix();meshes.push(mesh);
  };
  make('church:forecourt',precinct.paving,paving);make('church:retaining-walls',precinct.stone,stone);make('church:street-furniture',precinct.props,props);
  return {meshes,dispose:()=>{for(const mesh of meshes)mesh.dispose();stone.dispose();paving.dispose();props.dispose();aggregate.dispose();}};
}
