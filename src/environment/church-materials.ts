import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import type { Scene } from '@babylonjs/core/scene';
import { applyFacadeSurface, type FacadeSurfaceCache } from './facade-materials';

const SIZE = 256;
const STONE_TILE_M = 3.2;
const ROOF_TILE_M = 1.6;

export type ChurchSurfaceKind = 'stone' | 'roof' | 'detail';

/** Pure classifier over the GLB's linear vertex palette; exported for source tests. */
export function classifyChurchSurface(red: number, green: number, blue: number, normalY: number): ChurchSurfaceKind {
  if (red > green * 1.7 && green > blue * 1.6 && red < 0.42) return 'roof';
  const masonry = Math.abs(normalY) < 0.4
    && red > green && green > blue
    && red < 0.7 && green > 0.27 && blue > 0.2
    && red - green < 0.2 && green - blue < 0.18;
  return masonry ? 'stone' : 'detail';
}

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x + seed * 131, 374761393) ^ Math.imul(y + seed * 17, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, cells: number, seed: number): number {
  const px = x / SIZE * cells, py = y / SIZE * cells;
  const ix = Math.floor(px), iy = Math.floor(py);
  const sx0 = px - ix, sy0 = py - iy;
  const sx = sx0 * sx0 * (3 - 2 * sx0), sy = sy0 * sy0 * (3 - 2 * sy0);
  const at = (dx: number, dy: number) => hash((ix + dx) % cells, (iy + dy) % cells, seed);
  return (at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy)
    + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy - 0.5;
}

function makeStoneMaps(scene: Scene, cache: FacadeSurfaceCache): readonly RawTexture[] {
  const existing = cache.get('church:stone');
  if (existing) return existing;

  const height = new Float32Array(SIZE * SIZE);
  const albedo = new Uint8Array(SIZE * SIZE * 4);
  const normal = new Uint8Array(albedo.length);
  const roughness = new Uint8Array(albedo.length);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x, pixel = i * 4;
    // Irregular coursed rubble: blocks repeat at approximately 20–45 cm when
    // the 256 px tile is mapped over 3.2 m. A little warped jointing avoids a grid.
    // Periodic jittered stone centres give irregular polygonal rubble rather
    // than uniform horizontal brick courses. Neighbour cells wrap at the tile.
    const cells=11,px=x/SIZE*cells,py=y/SIZE*cells,ix=Math.floor(px),iy=Math.floor(py);
    let nearest=Infinity,second=Infinity,stoneX=0,stoneY=0;
    for(let oy=-2;oy<=2;oy++)for(let ox=-2;ox<=2;ox++){
      const cx=ix+ox,cy=iy+oy,hx=(cx+cells)%cells,hy=(cy+cells)%cells;
      const sx=cx+.18+hash(hx,hy,5)*.64,sy=cy+.18+hash(hx,hy,7)*.64;
      const d=(px-sx)**2+(py-sy)**2;
      if(d<nearest){second=nearest;nearest=d;stoneX=hx;stoneY=hy;}else if(d<second)second=d;
    }
    const joint=second-nearest<.065;
    const broad=smoothNoise(x,y,5,23)*.7+smoothNoise(x,y,13,29)*.3;
    const fine=hash(x,y,31)-.5,tint=hash(stoneX,stoneY,37)-.5;
    // Neutral warm-grey limestone; the GLB supplies the slight beige palette.
    // The map modulates it instead of multiplying it by another strong brown.
    const shade=tint*.075+broad*.035+fine*.025;
    const value=(joint?.73:.92)+shade;
    albedo.set([Math.round(value*255),Math.round((value-.006)*255),Math.round((value-.025)*255),255],pixel);
    // Shallow relief: joints read in grazing light without a noisy stone bump.
    height[i] = joint ? 0.44 : 0.52 + broad * 0.025 + fine * 0.012;
    roughness.set([255, joint ? 246 : 226 + hash(stoneX, stoneY, 41) * 20, 0, 255], pixel);
  }

  const sample = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + (x + SIZE) % SIZE]!;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const dx = (sample(x - 1, y) - sample(x + 1, y)) * 1.2;
    const dy = (sample(x, y - 1) - sample(x, y + 1)) * 1.2;
    const length = Math.hypot(dx, dy, 1);
    normal.set([128 + 127 * dx / length, 128 + 127 * dy / length, 128 + 127 / length, 255], (y * SIZE + x) * 4);
  }
  const maps = [albedo, normal, roughness].map((data, index) => {
    const texture = RawTexture.CreateRGBATexture(data, SIZE, SIZE, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    texture.name = `church:stone:${['albedo', 'normal', 'roughness'][index]}`;
    texture.gammaSpace = index === 0;
    texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = 4;
    return texture;
  });
  cache.set('church:stone', maps);
  return maps;
}

function applyStone(material: PBRMaterial, scene: Scene, cache: FacadeSurfaceCache): void {
  const [albedo, normal, roughness] = makeStoneMaps(scene, cache);
  material.albedoTexture = albedo!;
  material.bumpTexture = normal!;
  material.bumpTexture.level = 0.38;
  material.metallicTexture = roughness!;
  material.useRoughnessFromMetallicTextureAlpha = false;
  material.useRoughnessFromMetallicTextureGreen = true;
  material.useMetallnessFromMetallicTextureBlue = true;
  material.metallic = 0;
  material.roughness = 0.9;
}

export interface ChurchMaterialSet {
  readonly stone: PBRMaterial;
  readonly roof: PBRMaterial;
  readonly details: PBRMaterial;
  dispose(): void;
}

/** Scene-local material maps for this church only; never changes shared village profiles. */
export function createChurchMaterials(
  scene: Scene,
  source: PBRMaterial,
  surfaceCache: FacadeSurfaceCache,
): ChurchMaterialSet {
  const stone = source.clone('church:stone');
  const roof = source.clone('church:roof');
  const details = source.clone('church:details');
  if (!stone || !roof || !details) throw new Error('iglesia: no se pudieron clonar los materiales GLB');

  applyStone(stone, scene, surfaceCache);
  roof.name = 'pueblo:techo-teja';
  roof.albedoTexture = null;
  roof.bumpTexture = null;
  roof.metallicTexture = null;
  applyFacadeSurface(roof, scene, surfaceCache);
  roof.bumpTexture!.level = 0.32;
  roof.roughness = 0.88;
  details.albedoTexture = null;
  details.bumpTexture = null;
  details.metallicTexture = null;
  details.metallic = 0;
  details.roughness = 0.82;
  return {
    stone, roof, details,
    dispose: () => { stone.dispose(); roof.dispose(); details.dispose(); },
  };
}

export { STONE_TILE_M, ROOF_TILE_M };
