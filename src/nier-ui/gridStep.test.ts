import assert from "node:assert/strict";
import { test } from "node:test";
import { gridStep } from "./gridStep.ts";

test("jaquettes : 7 par ligne, dernière ligne incomplète", () => {
  assert.equal(gridStep(0, "down", 10, 7), 7);
  assert.equal(gridStep(6, "down", 10, 7), 9);
  assert.equal(gridStep(8, "down", 10, 7), 8);
  assert.equal(gridStep(6, "right", 10, 7), 7);
  assert.equal(gridStep(9, "right", 10, 7), 9);
  assert.equal(gridStep(0, "left", 10, 7), 0);
});

test("consoles : 5 boutons en tête, puis 6 cartes par ligne", () => {
  assert.equal(gridStep(4, "down", 21, 6, [5]), 10);
  assert.equal(gridStep(10, "up", 21, 6, [5]), 4);
  assert.equal(gridStep(4, "right", 21, 6, [5]), 4);
  assert.equal(gridStep(5, "left", 21, 6, [5]), 5);
});

test("accueil : deux boutons, puis une rangée", () => {
  assert.equal(gridStep(0, "down", 20, 20, [1, 1]), 1);
  assert.equal(gridStep(1, "down", 20, 20, [1, 1]), 2);
  assert.equal(gridStep(12, "up", 20, 20, [1, 1]), 1);
  assert.equal(gridStep(1, "down", 2, 2, [1, 1]), 1);
  assert.equal(gridStep(0, "down", 0, 1), 0);
});
