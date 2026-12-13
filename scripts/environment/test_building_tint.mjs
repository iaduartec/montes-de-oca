import assert from 'node:assert/strict';
import { buildingRoofTint, buildingTint } from '../../src/environment/building-tint.ts';

const first = buildingTint(818885707);
assert.deepEqual(buildingTint(818885707), first, 'un edificio conserva el mismo tono entre cargas');
assert.equal(first.length, 3, 'el tinte RGB tiene tres canales');
const plazaOchre = [1.04, 0.9, 0.68];
assert.deepEqual(buildingTint(818885703), plazaOchre, 'el primer volumen ocre de la plaza conserva su paleta curada');
assert.deepEqual(buildingTint(818885704), plazaOchre, 'el segundo volumen ocre de la plaza conserva la misma paleta');
assert.ok(buildingTint(818885706).every((channel) => channel >= 0.9 && channel <= 1.1), 'la casa de piedra contigua conserva el tinte neutro');
assert.deepEqual(buildingTint(818885695), [1.06, 0.72, 0.62], 'el edificio del cruce conserva la paleta terracota de El Pájaro');
assert.ok(buildingTint(818885696).every((channel) => channel >= 0.9 && channel <= 1.1), 'el edificio vecino al cruce conserva el tinte neutro');
assert.deepEqual(buildingTint(818885685), [0.98, 0.92, 0.82], 'Mesón Alba conserva su paleta de piedra cálida');
assert.deepEqual(buildingTint(818885684), [0.98, 0.92, 0.82], 'el anexo contiguo comparte la paleta de Mesón Alba');
assert.ok(buildingTint(818885683).every((channel) => channel >= 0.9 && channel <= 1.1), 'el vecino mantiene el tinte neutral junto a Mesón Alba');
assert.deepEqual(buildingTint(479316159), [1.3, 1.26, 1.16], 'el consultorio mantiene un tinte claro para la piedra de fachada');
for (const tint of [first, ...Array.from({ length: 32 }, (_, i) => buildingTint(1000 + i))]) {
  for (const channel of tint) {
    assert.ok(channel >= 0.9 && channel <= 1.1, `el canal ${channel} queda dentro del margen sutil`);
  }
}
const unique = new Set(Array.from({ length: 32 }, (_, i) => buildingTint(1000 + i).join(',')));
assert.ok(unique.size >= 24, `la mayoría de fachadas obtiene matices distintos (${unique.size}/32)`);

const firstRoof = buildingRoofTint(818885707);
assert.deepEqual(buildingRoofTint(818885707), firstRoof, 'un tejado conserva su tono entre cargas');
assert.equal(firstRoof.length, 3, 'el tinte del tejado tiene tres canales');
for (const tint of [firstRoof, ...Array.from({ length: 32 }, (_, i) => buildingRoofTint(2000 + i))]) {
  for (const channel of tint) {
    assert.ok(channel >= 0.8 && channel <= 1.2, `el tejado queda en una variación cálida moderada (${channel})`);
  }
}
const uniqueRoofs = new Set(Array.from({ length: 32 }, (_, i) => buildingRoofTint(2000 + i).join(',')));
assert.ok(uniqueRoofs.size >= 24, `los tejados obtienen matices distintos (${uniqueRoofs.size}/32)`);

console.log(`building tint: walls ${unique.size}/32, roofs ${uniqueRoofs.size}/32 distinct, deterministic`);
