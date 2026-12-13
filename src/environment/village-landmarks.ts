import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { MultiMaterial } from '@babylonjs/core/Materials/multiMaterial';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { applyFacadeSurface, attachCampaSurface, CAMPA_TILE_METRES, FACADE_TILE_METRES, type FacadeSurfaceCache } from './facade-materials';
import { classifyChurchSurface, createChurchMaterials, ROOF_TILE_M, STONE_TILE_M, type ChurchMaterialSet } from './church-materials';
/**
 * Optional, small landmark GLBs. OSM/village and water geometry remain the
 * resilient fallback whenever a site asset cannot be loaded.
 */

import { SceneLoader } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/loaders/glTF';
import type { Scene } from '@babylonjs/core/scene';
import type { WorldTerrain } from '../terrain';
import { createRenderedRoadSurface, type RoadSurfaceSampler } from '../world/road-surface';

export interface VillageLandmarkStats {
  readonly sites: number;
  readonly meshes: number;
  readonly triangles: number;
  readonly bytes: number;
  readonly yawRad?: number;
  readonly baseM?: number;
}

export interface VillageLandmarks {
  readonly stats: VillageLandmarkStats;
  readonly coveredBuildingIds: ReadonlySet<number>;
  readonly replacesDam: boolean;
  readonly plazaSurface: RoadSurfaceSampler | null;
  dispose(): void;
}

export interface LoadVillageLandmarksOptions {
  readonly baseUrl?: string;
}

interface LandmarkAsset {
  readonly name: string;
  readonly file: string;
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly bytes: number;
  readonly yawRad?: number;
  readonly baseM?: number;
  readonly coveredBuildingId?: number;
  readonly replacesDam?: boolean;
}

const ASSETS: readonly LandmarkAsset[] = [
  { name: 'ermita-oca', file: '../oca-site/ermita.glb', anchorX: 2820.008064, anchorZ: 2122.016251, bytes: 159116, baseM: 972, coveredBuildingId: 216539679 },
  { name: 'campa-oca', file: '../oca-site/campa.glb', anchorX: 2834.475411, anchorZ: 2169.524367, bytes: 10784, baseM: 972 },
  { name: 'iglesia', file: 'church.glb', anchorX: 3067.357, anchorZ: 3976.874, bytes: 147924, coveredBuildingId: 90614388 },
  { name: 'plaza', file: 'plaza.glb', anchorX: 3063.04, anchorZ: 4012.346, bytes: 119344 },
  { name: 'presa', file: 'dam.glb', anchorX: 2440.325, anchorZ: 1513.065, bytes: 12332, baseM: 1010, replacesDam: true },
];

const churchMaterialSets = new WeakMap<AssetContainer, { sets: ChurchMaterialSet[]; multi: MultiMaterial[] }>();

function disposeChurchResources(container: AssetContainer): void {
  const resources = churchMaterialSets.get(container);
  for (const multi of resources?.multi ?? []) multi.dispose();
  for (const materials of resources?.sets ?? []) materials.dispose();
  churchMaterialSets.delete(container);
}

function resetAndPlace(container: AssetContainer, asset: LandmarkAsset, terrain: WorldTerrain, surfaceCache: FacadeSurfaceCache): number {
  let meshCount = 0;
  const churchMaterials: ChurchMaterialSet[] = [];
  const churchMultiMaterials: MultiMaterial[] = [];
  for (const mesh of container.meshes) {
    if (!(mesh instanceof Mesh) || mesh.getTotalVertices() === 0) continue;
    mesh.computeWorldMatrix(true);
    mesh.bakeTransformIntoVertices(mesh.getWorldMatrix().clone());
    mesh.setParent(null);
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.rotationQuaternion = null;
    // Blender exports the local horizontal frame mirrored into the game.
    mesh.scaling.set(-1, 1, -1);
    mesh.bakeCurrentTransformIntoVertices();
    mesh.rotation.y = asset.yawRad ?? 0;
    if (asset.name === 'iglesia') {
      const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
      const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
      const sourceColors = mesh.getVerticesData(VertexBuffer.ColorKind);
      if (!positions || !normals || !sourceColors || sourceColors.length !== positions.length / 3 * 4) {
        throw new Error('iglesia: GLB must provide positions, normals, and vertex colors for stone projection');
      }
      let maxColor = 0;
      for (const value of sourceColors) maxColor = Math.max(maxColor, value);
      const colorScale = maxColor > 255 ? 1 / 65535 : maxColor > 1 ? 1 / 255 : 1;
      const colors = new Float32Array(sourceColors.length);
      const uvs = new Float32Array(positions.length / 3 * 2);
      const kindByVertex = new Uint8Array(positions.length / 3);
      for (let i = 0; i < positions.length; i += 3) {
        const vertex = i / 3;
        const colorIndex = vertex * 4;
        const red = sourceColors[colorIndex]! * colorScale;
        const green = sourceColors[colorIndex + 1]! * colorScale;
        const blue = sourceColors[colorIndex + 2]! * colorScale;
        const nx = normals[i]!;
        const ny = normals[i + 1]!;
        const nz = normals[i + 2]!;
        // The GLB batches roofs, doors, and masonry into one draw. Project the
        // existing light stone vertex colors onto the shared map; hold all
        // non-stone details at one quiet texel so they retain their palette.
        const surface = classifyChurchSurface(red, green, blue, ny);
        if (surface === 'roof') {
          kindByVertex[vertex] = 1;
          // Roof slope projection: U follows the eave, V follows the slope.
          const horizontal = Math.hypot(nx, nz) || 1;
          uvs[vertex * 2] = (positions[i]! * nz - positions[i + 2]! * nx) / horizontal / ROOF_TILE_M;
          uvs[vertex * 2 + 1] = (positions[i]! * nx + positions[i + 2]! * nz) / horizontal / Math.max(0.25, Math.abs(ny)) / ROOF_TILE_M;
          colors[colorIndex] = red;
          colors[colorIndex + 1] = green;
          colors[colorIndex + 2] = blue;
        } else if (surface === 'stone') {
          kindByVertex[vertex] = 0;
          const along = Math.abs(nx) >= Math.abs(nz)
            ? positions[i + 2]! + asset.anchorZ
            : positions[i]! + asset.anchorX;
          uvs[vertex * 2] = along / STONE_TILE_M;
          uvs[vertex * 2 + 1] = positions[i + 1]! / STONE_TILE_M;
          // Keep source vertex color in linear space; gently age the lowest
          // metre of masonry as visible in the supplied rear church photo.
          const lowerCourse = positions[i + 1]! < 1 ? 0.78 : 1;
          colors[colorIndex] = red * lowerCourse;
          colors[colorIndex + 1] = green * lowerCourse;
          colors[colorIndex + 2] = blue * lowerCourse;
        } else {
          kindByVertex[vertex] = 2;
          uvs[vertex * 2] = 0.5;
          uvs[vertex * 2 + 1] = 0.5;
          colors[colorIndex] = red;
          colors[colorIndex + 1] = green;
          colors[colorIndex + 2] = blue;
        }
        colors[colorIndex + 3] = sourceColors[colorIndex + 3]! * colorScale;
      }
      mesh.setVerticesData(VertexBuffer.ColorKind, colors, true, 4);
      mesh.setVerticesData(VertexBuffer.UVKind, uvs, true, 2);
      const sourceMaterial = mesh.material instanceof PBRMaterial ? mesh.material : container.materials.find(m => m instanceof PBRMaterial) as PBRMaterial | undefined;
      if (!sourceMaterial) throw new Error('iglesia: GLB lacks a PBR material');
      const churchSet = createChurchMaterials(sourceMaterial.getScene(), sourceMaterial, surfaceCache);
      churchMaterials.push(churchSet);
      const multi = new MultiMaterial('church:surface-groups', sourceMaterial.getScene());
      multi.subMaterials.push(churchSet.stone, churchSet.roof, churchSet.details);
      churchMultiMaterials.push(multi);
      churchMaterialSets.set(container, { sets: churchMaterials, multi: churchMultiMaterials });
      mesh.material = multi;
      const indices = mesh.getIndices();
      if (!indices) throw new Error('iglesia: GLB lacks triangle indices');
      // GLB color attributes are face-constant. Majority classification makes
      // the split robust to quantization while preserving source colors and geometry.
      const buckets: number[][] = [[], [], []];
      for (let face = 0; face < indices.length; face += 3) {
        const a = kindByVertex[indices[face]!]!, b = kindByVertex[indices[face + 1]!]!, c = kindByVertex[indices[face + 2]!]!;
        const kind = a === b || a === c ? a : b;
        buckets[kind]!.push(indices[face]!, indices[face + 1]!, indices[face + 2]!);
      }
      const reordered = buckets.flat();
      mesh.setIndices(reordered, null, true);
      mesh.subMeshes = [];
      let indexStart = 0;
      for (let materialIndex = 0; materialIndex < buckets.length; materialIndex++) {
        const count = buckets[materialIndex]!.length;
        if (count > 0) SubMesh.AddToMesh(materialIndex, 0, mesh.getTotalVertices(), indexStart, count, mesh);
        indexStart += count;
      }
    }
    const y = asset.baseM === undefined
      ? terrain.heightAt(asset.anchorX, asset.anchorZ)
      : asset.baseM - terrain.config.verticalDatum * terrain.config.worldScale;
    mesh.position.set(asset.anchorX, y, asset.anchorZ);
    mesh.scaling.set(1, 1, 1);
    mesh.refreshBoundingInfo(true);
    mesh.computeWorldMatrix(true);
    if (asset.name === 'campa-oca' || asset.name === 'ermita-oca') {
      const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
      const normals = mesh.getVerticesData(VertexBuffer.NormalKind)!;
      const uvs = new Float32Array(positions.length / 3 * 2);
      for (let i=0;i<positions.length;i+=3) {
        const nx = normals[i]!, ny = normals[i+1]!, nz = normals[i+2]!;
        const length = Math.hypot(nx, nz);
        if (mesh.material?.name === 'oca-roof' && Math.abs(ny) > 0.25 && length > 0.01) {
          const x = positions[i]! + asset.anchorX, z = positions[i+2]! + asset.anchorZ;
          uvs[i/3*2] = (x * nz - z * nx) / length / FACADE_TILE_METRES;
          uvs[i/3*2+1] = (x * nx + z * nz) / length / Math.abs(ny) / FACADE_TILE_METRES;
          continue;
        }
        const horizontal = asset.name === 'campa-oca' || Math.abs(normals[i+1]!) > 0.7;
        const repeat = asset.name === 'campa-oca' ? CAMPA_TILE_METRES : FACADE_TILE_METRES;
        uvs[i/3*2] = (horizontal || Math.abs(normals[i+2]!) >= Math.abs(normals[i]!) ? positions[i]!+asset.anchorX : positions[i+2]!+asset.anchorZ)/repeat;
        uvs[i/3*2+1] = (horizontal ? positions[i+2]!+asset.anchorZ : positions[i+1]!)/repeat;
      }
      mesh.setVerticesData(VertexBuffer.UVKind,uvs);
    }
    if (asset.name === 'campa-oca') mesh.hasVertexAlpha = true;
    mesh.name = `hito:${asset.name}`;
    mesh.isPickable = false;
    mesh.checkCollisions = false;
    meshCount++;
  }
  if (meshCount === 0) throw new Error(`hito ${asset.name}: el GLB no contiene mallas visibles`);
  if (asset.name === 'campa-oca' || asset.name === 'ermita-oca') {
    for (const material of container.materials) {
      if (!(material instanceof PBRMaterial)) continue;
      if (asset.name === 'campa-oca') {
        attachCampaSurface(material, material.getScene(), surfaceCache);
        material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
      }
      else applyFacadeSurface(material, material.getScene(), surfaceCache);
    }
  }
  container.addAllToScene();
  return meshCount;
}

export async function loadVillageLandmarks(
  scene: Scene,
  terrain: WorldTerrain,
  options: LoadVillageLandmarksOptions = {},
): Promise<VillageLandmarks> {
  const baseUrl = options.baseUrl ?? '/village/focal-sites/';
  const containers: AssetContainer[] = [];
  const surfaceCache: FacadeSurfaceCache = new Map();
  const coveredBuildingIds = new Set<number>();
  let meshes = 0;
  let triangles = 0;
  let bytes = 0;
  let replacesDam = false;
  let sites = 0;
  let plazaSurface: RoadSurfaceSampler | null = null;

  for (const asset of ASSETS) {
    let container: AssetContainer | null = null;
    try {
      container = await SceneLoader.LoadAssetContainerAsync('', `${baseUrl}${asset.file}`, scene);
      const addedMeshes = resetAndPlace(container, asset, terrain, surfaceCache);
      if(asset.name==='plaza') {
        const positions:number[]=[],indices:number[]=[];
        for(const mesh of container.meshes) {
          if(!(mesh instanceof Mesh)||mesh.getTotalVertices()===0)continue;
          const p=mesh.getVerticesData(VertexBuffer.PositionKind)!,colors=mesh.getVerticesData(VertexBuffer.ColorKind)!,sourceIndices=mesh.getIndices()!;
          const start=positions.length/3;
          for(let i=0;i<p.length;i+=3)positions.push(p[i]!+mesh.position.x,p[i+1]!+mesh.position.y,p[i+2]!+mesh.position.z);
          let maxColor=0;for(const c of colors)maxColor=Math.max(maxColor,c);
          const scale=maxColor>255?1/65535:maxColor>1?1/255:1;
          for(let i=0;i<sourceIndices.length;i+=3){
            const ids=[sourceIndices[i]!,sourceIndices[i+1]!,sourceIndices[i+2]!];
            const points=ids.map(id=>positions.slice((start+id)*3,(start+id)*3+3));
            const a=points[0]!,b=points[1]!,c=points[2]!;
            const ny=(b[2]!-a[2]!)*(c[0]!-a[0]!)-(b[0]!-a[0]!)*(c[2]!-a[2]!);
            const gray=ids.every(id=>{const r=colors[id*4]!*scale,g=colors[id*4+1]!*scale,bl=colors[id*4+2]!*scale;return r>.15&&r<.4&&Math.abs(r-g)<.04&&Math.abs(g-bl)<.04;});
            const nearGround=points.every(pt=>{const clearance=pt[1]!-terrain.heightAt(pt[0]!,pt[2]!);return clearance>=.015&&clearance<=.5;});
            if(gray&&nearGround&&Math.abs(ny)>1e-7)indices.push(...ids.map(id=>start+id));
          }
        }
        if(!indices.length)throw new Error('plaza: no walking surface triangles found');
        plazaSurface=createRenderedRoadSurface(terrain,[{class:'PATH',positions,indices,roles:new Uint8Array(positions.length/3)}]);
      }
      containers.push(container);
      meshes += addedMeshes;
      triangles += container.meshes.reduce((sum, mesh) => sum + (mesh instanceof Mesh ? mesh.getTotalIndices() / 3 : 0), 0);
      bytes += asset.bytes;
      sites++;
      if (asset.coveredBuildingId !== undefined) coveredBuildingIds.add(asset.coveredBuildingId);
      if (asset.replacesDam) replacesDam = true;
      console.info(`[hitos] ${asset.name}: ${addedMeshes} mallas cargadas`);
    } catch (error) {
      if (container) disposeChurchResources(container);
      container?.dispose();
      console.warn(`[hitos] ${asset.name} no disponible; se mantiene la geometría base`, error);
    }
  }

  return {
    stats: { sites, meshes, triangles, bytes },
    coveredBuildingIds,
    replacesDam,
    plazaSurface,
    dispose: () => {
      for (const container of containers) {
        disposeChurchResources(container);
        container.dispose();
      }
      for (const textures of surfaceCache.values()) for (const texture of textures) texture.dispose();
    },
  };
}
