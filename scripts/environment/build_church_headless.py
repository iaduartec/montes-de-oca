#!/usr/bin/env python3
"""Export the existing focal-site church MeshBatch as a reproducible GLB."""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'scripts/environment/build_focal_sites.py'
BUILDINGS = ROOT / 'public/village/buildings.json'
OUT = ROOT / 'public/village/focal-sites'
MANIFEST = OUT / 'manifest.json'


def import_builder():
    spec = importlib.util.spec_from_file_location('focal_sites_builder', SOURCE)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    module.bpy = None  # Explicit headless backend even if bpy is installed.
    return module


def add_view(binary: bytearray, payload: bytes, target: int) -> dict:
    while len(binary) % 4:
        binary.append(0)
    offset = len(binary)
    binary.extend(payload)
    return {'buffer': 0, 'byteOffset': offset, 'byteLength': len(payload), 'target': target}


def accessor(gltf: dict, binary: bytearray, values: list, fmt: str, component: int,
             kind: str, target: int, bounds: bool = False) -> int:
    payload = struct.pack('<' + fmt * len(values), *values)
    view = add_view(binary, payload, target)
    dims = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[kind]
    item = {'bufferView': len(gltf['bufferViews']), 'componentType': component,
            'count': len(values) // dims, 'type': kind}
    if bounds:
        item['min'] = [min(values[i::dims]) for i in range(dims)]
        item['max'] = [max(values[i::dims]) for i in range(dims)]
    gltf['bufferViews'].append(view)
    gltf['accessors'].append(item)
    return len(gltf['accessors']) - 1


def build_bytes(batch) -> tuple[bytes, int, float]:
    positions: list[float] = []
    colors: list[float] = []
    normals: list[float] = []
    indices: list[int] = []
    vertex_cache = {}
    for face, color in zip(batch.faces, batch.colors):
        # Make each authored polygon a convex triangle fan; use transformed
        # coordinates (x, z, -y). This rotation preserves orientation, so
        # retain winding and outward/upward normals.
        transformed = [(batch.vertices[i][0], batch.vertices[i][2], -batch.vertices[i][1]) for i in face]
        for k in range(1, len(face) - 1):
            tri = [transformed[0], transformed[k], transformed[k + 1]]
            a, b, c = tri
            ux, uy, uz = b[0]-a[0], b[1]-a[1], b[2]-a[2]
            vx, vy, vz = c[0]-a[0], c[1]-a[1], c[2]-a[2]
            nx, ny, nz = uy*vz-uz*vy, uz*vx-ux*vz, ux*vy-uy*vx
            length = math.sqrt(nx*nx+ny*ny+nz*nz)
            if length < 1e-10:
                continue
            unit = (nx/length, ny/length, nz/length)
            rgba = tuple(max(0, min(255, round(channel*255))) for channel in color)
            for point in tri:
                # Weld only equal position/flat normal/linear palette vertices.
                # Sharp creases and colour boundaries remain separate.
                key = tuple(round(v, 6) for v in (*point, *unit)) + rgba
                index = vertex_cache.get(key)
                if index is None:
                    index = len(positions)//3
                    vertex_cache[key] = index
                    positions.extend(point)
                    normals.extend(unit)
                    colors.extend(rgba)
                indices.append(index)
    if not positions or not all(math.isfinite(v) for v in positions + colors + normals):
        raise ValueError('church geometry has empty or non-finite attributes')
    gltf = {
        'asset': {'version': '2.0', 'generator': 'build_church_headless.py; MeshBatch source'},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'mesh': 0, 'name': 'focal:church'}],
        'meshes': [{'name': 'focal:church', 'primitives': [{'attributes': {}, 'indices': 0, 'material': 0}]}],
        'materials': [{'name': 'focal:church:vertex-colors', 'pbrMetallicRoughness': {
            'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.9},
            'doubleSided': True}],
        'buffers': [{'byteLength': 0}], 'bufferViews': [], 'accessors': [],
    }
    binary = bytearray()
    p = accessor(gltf, binary, positions, 'f', 5126, 'VEC3', 34962, True)
    n = accessor(gltf, binary, normals, 'f', 5126, 'VEC3', 34962)
    c = accessor(gltf, binary, colors, 'B', 5121, 'VEC4', 34962)
    gltf['accessors'][c]['normalized'] = True
    i = accessor(gltf, binary, indices, 'H' if len(positions)//3 <= 65535 else 'I',
                 5123 if len(positions)//3 <= 65535 else 5125, 'SCALAR', 34963)
    gltf['meshes'][0]['primitives'][0]['attributes'] = {'POSITION': p, 'NORMAL': n, 'COLOR_0': c}
    gltf['meshes'][0]['primitives'][0]['indices'] = i
    gltf['buffers'][0]['byteLength'] = len(binary)
    json_bytes = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode('utf8')
    while len(json_bytes) % 4:
        json_bytes += b' '
    while len(binary) % 4:
        binary.append(0)
    total = 12 + 8 + len(json_bytes) + 8 + len(binary)
    glb = struct.pack('<4sII', b'glTF', 2, total)
    glb += struct.pack('<I4s', len(json_bytes), b'JSON') + json_bytes
    glb += struct.pack('<I4s', len(binary), b'BIN\x00') + binary
    return glb, len(indices)//3, max(positions[1::3]) - min(positions[1::3])


def generate() -> tuple[bytes, dict]:
    builder = import_builder()
    building = next(item for item in json.loads(BUILDINGS.read_text())['buildings'] if item['id'] == 90614388)
    obj, anchor = builder.make_church(building, None)
    glb, triangles, extent = build_bytes(obj.batch)
    return glb, {'anchorWorldXZ': [round(anchor[0], 3), round(anchor[1], 3)],
                 'triangles': triangles, 'verticalExtentM': round(extent, 2)}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    glb, metrics = generate()
    manifest = json.loads(MANIFEST.read_text())
    entry = manifest['assets']['church']
    manifest['sources']['church']['userPhotoReference'] = {
        'file': '/home/ubuntu/mission-bridge/references/montes-de-oca-offroad/villafranca/iglesia-trasera.jpg',
        'providedBy': 'user', 'author': None, 'license': None, 'captureDate': None,
        'use': 'rear elevation visual reference only; no photo pixels included',
    }
    manifest['sources']['church']['reconstruction'] = 'stylized low-poly approximation authored by MeshBatch in build_focal_sites.py and exported headlessly; no surveyed architectural record'
    manifest['sources']['church']['tooling'] = 'scripts/environment/build_church_headless.py; Python standard library; no Blender installation required'
    entry.update(metrics)
    entry.update({'bytes': len(glb), 'sha256': hashlib.sha256(glb).hexdigest(),
                  'blend': None,
                  'authoringSource': 'scripts/environment/build_focal_sites.py::make_church (shared MeshBatch geometry; .blend intentionally not regenerated)',
                  'meshes': 1, 'reconstruction': 'stylized approximation; headless export from shared MeshBatch source',
                  'features': ['OSM 90614388 footprint', 'cross gable roofs with continuous ceramic eaves', 'belfry', 'extended tower shaft above nave ridge', 'clock face high on shaft',
                               'higher eastern sanctuary and stepped nave bodies', 'stone corner piers', 'high rectangular east-side window',
                               'existing approximately 22 m tower silhouette; not surveyed']})
    if args.check:
        current_glb = (OUT / 'church.glb').read_bytes()
        current_manifest = json.loads(MANIFEST.read_text())
        current_entry = current_manifest['assets']['church']
        if glb != current_glb:
            raise SystemExit('church.glb differs from reproducible headless output')
        if entry != current_entry:
            raise SystemExit('church manifest entry differs from reproducible output')
        print(f"OK church headless GLB: {len(glb)} bytes, {metrics['triangles']} triangles, extent {metrics['verticalExtentM']} m")
        return
    (OUT / 'church.glb').write_bytes(glb)
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f"Built church.glb: {len(glb)} bytes, {metrics['triangles']} triangles, extent {metrics['verticalExtentM']} m")


if __name__ == '__main__':
    main()
