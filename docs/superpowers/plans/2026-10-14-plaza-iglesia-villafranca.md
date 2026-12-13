# Plaza de la Iglesia (Villafranca Montes de Oca) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la zona de la Plaza de la Iglesia de Villafranca Montes de Oca sea reconocible como el lugar real desde la N-120 y la plaza, con conducción suave, colisiones correctas y sin regresión de rendimiento.

**Architecture:** REAL → GEOMETRÍA → COTAS → CARRETERA → ARQUITECTURA → MATERIALES → DETALLE. Primero causa raíz de terreno/carretera (terreno manda la jerarquía: terrain → road → kerb → sidewalk → wall → plaza → buildings), luego plataforma de plaza como geometría urbana propia (NO deformar el terrain para fingirla), luego iglesia/torre/ocre como landmarks versionados en `public/village/focal-sites/` + loader existente, por último materiales/vegetación. Cada bloque termina con capturas BEFORE/AFTER misma cámara y checkpoint PASS/PARTIAL/FAIL.

**Tech Stack:** Babylon.js 8.56.2, TypeScript, Vite 7, MDT IGN (EPSG:25830, mundo en metros, `verticalDatum: 870`), OSM vía `public/roads/roads.json` + `public/village/buildings.json`, capturas CDP con `node /tmp/opencode/cap_baseline.mjs` (variante de `scripts/runtime/capture_runtime.mjs`).

**Spec:** Metaprompt del usuario 2026-10-14 (misión Plaza de la Iglesia; refs `42.3883, -3.3088`; fotos `fotos/Iglesia_plaza.jpg`, `fotos/Villafranca_Montes_de_Oca_Burgos_Camino_Frances_Iglesia_Santiago.jpg`, aerials en `fotos/Villafranca montes de oca (vistas aereas)/`; Definition of Done de 21 puntos).

## Global Constraints

- Repo real: `/home/ubuntu/.worktrees/montes-de-oca`, rama `main`, HEAD `caef87e`. (La ruta `/home/kiri_/projects/montes-de-oca-offroad` del metaprompt NO existe en esta máquina.)
- NO commit, NO push, NO deploy sin mostrar antes el resultado al usuario.
- NO sobrescribir el diff local previo: `M src/environment/village.ts` (mobiliario: paso de postes 36 m, despeje de spawn 24 m, flecha de cable escalada). Cualquier tarea que toque `village.ts` lo conserva y lo menciona en el diff-review.
- Escala 1 unidad = 1 metro; proyección SOLO vía `wgs84ToWorld()` (`src/config.ts`) — prohibido colocar a ojo lo que tenga coordenada.
- `outputs/babylon-game-overhaul-kit/` es histórico: no usar.
- Codex/GPT prohibido en este proyecto (ver `.gitignore`/AGENTS del repo); reviewer independiente = mejor modelo disponible del harness (opus/kimi), NO GPT.
- Dev server: `npm run dev` (Vite, `http://127.0.0.1:5173/`); capturas siempre con `quality=HIGH`, viewport 1280×720, ayuda de diagnóstico visible (la fuerza el modo cámara libre) y 0 errores de consola.
- Reglas de juego del repo (`AGENTS.md` del worktree): verificar visualmente con misma cámara/ajustes; distinguir observado de estimado; no afirmar sin evidencia.

## Review Focus

- La plaza elevada puede romper la circulación a pie/coche si la plataforma crea escalones con colisión: se espera que el personaje recorra la plaza y el coche NO suba bordillos (verificar ambos).
- Los cables de postes (lógica local modificada en el árbol) pueden cruzar la iglesia/torre: se espera vano máximo acotado y despeje del hito (evidencia: BASELINE B muestra cables sobre la iglesia).
- El halo de terreno BLANCO alrededor de iglesia/plaza puede ser flatten-disc sin ortofoto o plano del GLB: se espera identificar la causa real antes de pintar encima.
- Los muros grises planos de la iglesia son el defecto visual dominante desde N-120: se espera mampostería de piedra clara con variación, NO un color plano distinto.
- El edificio ocre puede no existir como tal (en BASELINE C el entorno es gris/blanco): se espera localizar el way OSM correspondiente antes de decidir MODIFY vs REPLACE.

---

## 0. REPO MAP (FASE 0 — verificado 2026-10-14)

| Archivo | Responsabilidad | Relación con la plaza | Riesgo |
|---|---|---|---|
| `src/config.ts` (`wgs84ToWorld`) | ÚNICA conversión WGS84→mundo (UTM 30N) | Toda coordenada real entra por aquí | Alto si se duplica; no tocar |
| `public/terrain/config.json` | Origen SW (`lon -3.34604719, lat 42.35274241`), bounds E 471500–477500 / N 4689000–4695000, datum 870 | Marco geográfico | No tocar |
| `src/terrain.ts` | Malla MDT, `heightAt`, flatten/audit de datum | Halo blanco + cotas bajo iglesia/plaza | Alto |
| `src/road-draping.ts` | Cintas de carretera sobre terreno, perfiles de despeje | N-120 suave, bordes blancos, encuentro terreno | Alto |
| `src/world/road-surface.ts` + `surfaces.ts` | Superficie de conducción (física) | Saltos/cabeceos en N-120 | Alto |
| `src/road-visuals.ts` | Color/marcas por clase (`N-120`→`ROAD`) | Asfalto, línea central | Medio |
| `public/roads/roads.json` (436 vías) | Red OSM; N-120 = way `719482698` | Trazado intocable (decisión BU-V-7033: coincide con PNOA) | No mover la vía |
| `src/environment/village.ts` (1920 líneas) | Edificios OSM procedurales, mobiliario, muros (TIENE DIFF LOCAL) | Edificio ocre, muros, postes/cables | Alto + diff local |
| `src/environment/village-landmarks.ts` | Carga `church.glb` (3067.357, 3976.874, cubre way 90614388) + `plaza.glb` (3063.04, 4012.346) | Iglesia y plaza actuales | Medio |
| `public/village/focal-sites/{church,plaza}.glb` + `manifest.json` | Geometría versionada de hitos (aprox. estilizada, NO levantamiento) | Base a mejorar | Medio |
| `public/village/buildings.json` | Huellas OSM; iglesia way `90614388` (12.8 m, 4 plantas, piedra/pizarra) | Huella real de la iglesia | Bajo (leer) |
| `src/environment/village-pilot.ts` | Estilos curatoriales por way OSM | Posible gancho para el ocre | Bajo |
| `src/gameplay/first-route.ts` | Ruta misión; inicio en N-120 (3087.53, 3935.05) | Test de conducción | No tocar |
| `src/main.ts` (etiquetas minimapa iglesia/plaza) | Spawn, cámara libre `?px/py/pz/tx/ty/tz` | Capturas | No tocar salvo necesidad |
| `src/environment/{facade-materials,building-tint,roof-shape,…}.ts` | Materiales procedurales | Piedra clara, teja, ocre | Medio |
| `output/baseline-plaza-iglesia/` (gitignored) | 4 PNG + `baseline-report.json` (FASE 0) | BEFORE oficial | No borrar |

Coordenadas REAL→MUNDO (derivación, no a ojo): mundo X = E_UTM − 471500, Z = N_UTM − 4689000 (ver `_doc` del config). Iglesia ancla (3067.357, 3976.874) → E 474567.4, N 4692976.9. Plaza ancla (3063.04, 4012.346). N-120 way `719482698` pasa por spawn (3087.53, 3935.05, ~90 m al S de la iglesia).

## 1. BASELINE (hecho en FASE 0 — no repetir)

Capturas: `output/baseline-plaza-iglesia/{A-n120-iglesia,B-iglesia-torre,C-plaza-ocre,D-carretera-terreno}.png`. Cámaras fijas documentadas en `/tmp/opencode/cap_baseline.mjs` (VIEWS A–D). Métricas BEFORE (SwiftShader, solo referencia relativa): drawCalls 52–55, triángulos 825–918k, meshes 49–54, 0 errores consola.

Hallazgos (observado, no estimado):
1. Muros de iglesia en GRIS PLANO sin piedra (defecto dominante desde N-120). Silueta correcta: torre con campanario abierto + cúpula, cubiertas cruzadas de teja.
2. HALO DE TERRENO BLANCO alrededor de iglesia/plaza y franjas blancas en bordes de N-120.
3. Cables de luz cruzan SOBRE la iglesia (vista B).
4. Plaza: plataforma gris + barandillas oscuras + bancos + NPCs existen; niveles y escaleras por verificar de cerca.
5. Edificio ocre NO localizado en vista C (entorno gris/blanco) — localizar way OSM antes de actuar.
6. N-120 visualmente continua; sin saltos evidentes en foto (el test de conducción dirá).

## 2. Matriz REAL vs ACTUAL (preliminar; el implementador la confirma)

| Elemento | Real (fotos) | Juego (BEFORE) | Error | Acción |
|---|---|---|---|---|
| N-120 | Asfalto gris, línea central | Continua oscura, franjas blancas en bordes | Bordes | MODIFY bordes/faldón |
| Iglesia muros | Mampostería piedra clara con variación | Gris plano | Material | MODIFY |
| Torre | Fuste + reloj + campanario con campanas + cúpula/aguja ~22 m | Silueta ok; verificar reloj | Detalle | MODIFY (reloj+piedra) |
| Plaza | Elevada, pavimento adoquín, muretes, barandilla, bancos, arbolado joven | Plataforma gris + barandillas + bancos | Cotas/detalle | MODIFY |
| Muro junto a N-120 | Piedra de contención | Existe parcial | Completitud | MODIFY |
| Escaleras | Acceso enlosado con barandilla | Por verificar | ? | VERIFY→MODIFY |
| Edificio ocre | 3–4 plantas, fachada ocre,Gas? cubierta teja, ventanas regulares | No localizado | Localizar | VERIFY→MODIFY/REPLACE |
| Vegetación | Gran perenne izq., caducos, parterres | Genérica | Ajuste local | MODIFY leve |
| Terreno | Laderas labradas, sin blanco | Halo blanco | Causa raíz | MODIFY causa raíz |

## 3. Tabla de concurrencia (obligatoria antes de delegar)

| Task | Agent | Scope escritura | Lectura |
|---|---|---|---|
| T1 terreno+N-120 | terrain (deepseek) | `src/terrain.ts`, `src/road-draping.ts`, `src/world/*` | roads.json, village.ts (solo leer) |
| T2 plaza | implementador | `public/village/focal-sites/plaza.*` + loader mínimo | village.ts (leer), T1 |
| T3 iglesia/torre | visual (spark) | `public/village/focal-sites/church.*` + materiales | T1 cotas finales |
| T4 ocre/entorno | implementador | `src/environment/village-pilot.ts` o GLB focal nuevo | buildings.json |
| T5 materiales/vegetación | visual | `facade-materials.ts`, datos vegetación | T2–T4 |
| T6 validación | implementador | ninguno (solo capturas/tests) | todo |
| REVIEW | reviewer (opus/kimi) | ninguno | diff + AFTER |

Si dos tareas quieren el mismo archivo → SERIALIZAR. `village.ts` solo lo toca UNA tarea (T4 si hace falta; si no, ninguna) y conserva el diff local.

---

### Task 1: Terreno + N-120 (causa raíz) — CHECKPOINT A

**Files:**
- Modify: `src/terrain.ts` y/o `src/road-draping.ts` y/o `src/world/road-surface.ts` (solo los que la causa raíz exija; mínimo posible)
- Test: `output/checkpoint-a/*.png` (re-captura VIEWS A y D con el mismo script)

**Interfaces:**
- Consumes: halo blanco localizado, cotas bajo iglesia/plaza/N-120 medidas con `terrain.heightAt`
- Produces: cotas finales iglesia/plaza (números) para T2/T3; N-120 sin saltos

- [ ] **Step 1: Localizar la causa del halo blanco.** Medir con `terrain.heightAt` en ancla iglesia (3067.357, 3976.874), plaza (3063.04, 4012.346) y N-120 (3087.53, 3935.05); inspeccionar si el blanco es flatten-disc sin ortofoto, vértices sin UV, o plano del GLB. Registrar causa en el commit message del daily-report (no commit en git).
- [ ] **Step 2: Corregir causa raíz** (NO geometría tapa-juntas). Jerarquía terrain → road → kerb → sidewalk → wall → plaza → buildings; la N-120 NO se mueve (BU-V-7033).
- [ ] **Step 3: Test de conducción.** Recorrer N-120 ambos sentidos por la zona (usar `scripts/runtime/capture_driving_priorities.mjs --help` o API de depuración del vehículo); el vehículo NO salta/cabecea/se inclina sin motivo.
- [ ] **Step 4: Verificar.** `npm run typecheck && npm run test:road-surface && npm run test:roads` → PASS. Re-capturar VIEWS A y D; comparar con BEFORE. Checkpoint A: PASS/PARTIAL/FAIL.

### Task 2: Plaza (plataforma urbana propia) — CHECKPOINT B

**Files:**
- Modify: `public/village/focal-sites/plaza.glb` (regenerar vía script versionado si existe builder; si el GLB es manual, documentar procedencia en `manifest.json`) y `manifest.json`
- Test: `output/checkpoint-b/C-plaza-ocre.png` misma cámara

**Interfaces:**
- Consumes: cotas finales de T1
- Produces: plataforma + muro + barandilla + escaleras con colisiones peatonales

- [ ] **Step 1: Verificar escaleras y niveles** con captura cercana a pie (cámara a 1.7 m sobre plataforma, `?px=3055&py=<cota+1.7>&pz=4000&tx=3070&tz=4012` ajustando cota con heightAt).
- [ ] **Step 2: Reconstruir plataforma**: explanada elevada sobre N-120, aceras, bordillos, muros de contención de piedra, barandilla característica, bancos y árboles principales. NO deformar el terrain.
- [ ] **Step 3: Colisiones.** El personaje recorre la plaza a pie; el coche no sube bordillos. Sin colliders invisibles en accesos.
- [ ] **Step 4: Verificar.** `npm run typecheck && npm run test:village && npm run build` → PASS. Captura C AFTER. Checkpoint B.

### Task 3: Iglesia Santiago (hito específico) — CHECKPOINT C

**Files:**
- Modify: `public/village/focal-sites/church.glb` + `manifest.json` (fuentes y aproximaciones)
- Test: `output/checkpoint-c/{A,B}-*.png` mismas cámaras

**Interfaces:**
- Consumes: cotas finales de T1, huella way 90614388 (15 vértices, ver §0)
- Produces: iglesia reconocible desde N-120

- [ ] **Step 1: Piedra clara.** Sustituir gris plano por mampostería clara con variación (reutilizar `facade-materials.ts`; NO material plano distinto). Conservar silueta: nave, transepto cruzado, campanario abierto con campanas, reloj, cúpula/aguja.
- [ ] **Step 2: Huecos y accesos.** Ventanas altas de nave, portada, huecos de campanario. Ritmo coherente con `fotos/Iglesia_plaza.jpg`, sin precisión centimétrica.
- [ ] **Step 3: Despeje.** Ningún cable/poste cruza el hito (coordinar con lógica de `village.ts` SIN tocar su diff local: usar radios de despeje por coordenada, no reordenar su código).
- [ ] **Step 4: Verificar.** `npm run typecheck && npm run test:focal-sites && npm run build` → PASS. Capturas A/B AFTER. Checkpoint C.

### Task 4: Edificio ocre + entorno próximo — CHECKPOINT D

**Files:**
- Modify: preferencia (1) `src/environment/village-pilot.ts` (añadir way OSM con estilo ocre) o (2) nuevo GLB focal si el procedural no da la lectura; SOLO si hay que tocar `village.ts`, una única tarea lo hace conservando el diff local
- Test: `output/checkpoint-d/C-plaza-ocre.png` misma cámara

- [ ] **Step 1: Localizar el way OSM** del edificio ocre tras la iglesia (buscar en `public/village/buildings.json` por proximidad a (3090, 3990)±40 m y `levels>=3`).
- [ ] **Step 2: Fachada ocre**, 3–4 plantas, ritmo regular de ventanas, cubierta de teja, altura coherente. Sustituir volúmenes genéricos gigantes que rompan la lectura (solo los que afecten a la plaza).
- [ ] **Step 3: Verificar.** `npm run typecheck && npm run test:village && npm run build` → PASS. Checkpoint D. NO rehacer Villafranca.

### Task 5: Materiales + vegetación — CHECKPOINT E

**Files:**
- Modify: `src/environment/facade-materials.ts` (si falta variante), datos de vegetación validados por script (`--check`)
- Test: comparativa A/B/C AFTER

- [ ] **Step 1: Paleta.** Piedra clara iglesia, piedra irregular muros, pavimento envejecido plaza, asfalto gris N-120 con variación discreta, teja rojiza, barandilla verde oscura (segunda foto de referencia), ocre. Roughness/normals/tiling donde aporte; nada de microdetalle que cueste GPU.
- [ ] **Step 2: Vegetación respaldada.** Gran perenne a la izquierda de la iglesia, caducos y parterres de la plaza. Nada inventado.
- [ ] **Step 3: Verificar.** Suite de vegetación + `npm test` completo → PASS. Checkpoint E.

### Task 6: Performance + colisiones + validación — CHECKPOINT F

- [ ] **Step 1: Métricas.** Registrar FPS/meshes/drawcalls/materiales/texturas/sombras/colliders ANTES (baseline §1) y DESPUÉS con el mismo harness; diferencia explicada. Presupuesto: sin regresión importante (drawCalls/meshes acotados; instancing/LOD solo con ventaja real).
- [ ] **Step 2: Batería completa.** `npm run build && npm run typecheck && npm test` → PASS. Recorrido N-120 ambos sentidos, entrada/salida del área, plaza a pie, escaleras, colliders, consola limpia, sin z-fighting/bleed/gaps/flotantes.
- [ ] **Step 3: Screenshots finales** A–D AFTER comparables con BEFORE y referencias.

### Task 7: Review adversarial + diff-review (bloqueante)

- [ ] **Step 1: Entregar al reviewer** objetivo, referencias, BEFORE/AFTER, diff, tests, métricas, decisiones. El reviewer busca geometría falsa, parches, regresiones, escala y deuda; puede emitir REJECT con blockers → se vuelve a implementar.
- [ ] **Step 2: Diff-review del orquestador.** Sin cambios fuera de alcance, sin código muerto/assets sin usar/logs temporales, sin hardcodes injustificados. Limpiar ruido.
- [ ] **Step 3: Mostrar resultado al usuario.** Sin commit/push/deploy hasta su visto bueno. Entrega en el formato §23 del metaprompt (ESTADO, CAMBIOS ≤8, ARCHIVOS, VALIDACIÓN, COMPARACIÓN VISUAL, PERFORMANCE, BLOCKERS, SIGUIENTES MEJORAS por incremento visual/tiempo).

## Self-Review (contra spec/metaprompt)

1. Cobertura: fases 8–14 → T1–T5; checkpoints A–F → cada task cierra con el suyo; ciclo visual §16 en cada task; review §19–20 → T7; git §21 y DoD §22 → constraints + T7. OK.
2. Placeholders: ninguno (comandos y archivos exactos; cotas y way OSM por medir/localizar en T1/T4 como pasos explícitos).
3. Tipos: `V2`, `wgs84ToWorld(config, lon, lat): V2`, anclas existentes; sin nuevas firmas globales.
4. Review Focus: 5 riesgos con verificación asignada (T2 colisiones, T3 cables, T1 halo, T3 piedra, T4 ocre). OK.
