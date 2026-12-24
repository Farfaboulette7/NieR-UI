import assert from "node:assert/strict";
import { test } from "node:test";
import { createFlick } from "./stickFlick.ts";

const play = (moves: number[]) => {
  const flick = createFlick();
  return moves.map(flick).filter(Boolean);
};
const rest = [0, 0, 0];

test("un coup de stick, un pas ; même avec une lecture vide au milieu", () => {
  assert.deepEqual(play([1, 2.6, 2.6, 0, 2.6, 1]), [1]);
  assert.deepEqual(play([2.6, 2.6, ...rest, 2.6, 2.6]), [1, 1]);
  assert.deepEqual(play([-2.6, -2.6, ...rest, 2.6]), [-1, 1]);
});

test("le retour au centre et les petits tremblements ne comptent pas", () => {
  assert.deepEqual(play([2.6, 2.6, -0.5, -2.6, ...rest]), [1]);
  assert.deepEqual(play([0.3, ...rest, 0.3, ...rest, 0.3]), []);
});

test("maintenu : une pause, puis il répète", () => {
  assert.equal(play(Array(11).fill(2.6)).length, 1);
  assert.equal(play(Array(12).fill(2.6)).length, 2);
  assert.equal(play(Array(22).fill(2.6)).length, 4);
});
