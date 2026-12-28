import assert from "node:assert/strict";
import { test } from "node:test";
import { choices, remap } from "./remap.ts";

const a = { id: "a", pad: "south" };
const b = { id: "b", pad: "east" };
const up = { id: "c-up", pad: "ry-" };
const fast = { id: "fast", pad: "l5", hotkey: true };
const save = { id: "save-state", pad: "", hotkey: true };
const all = [a, b, up, fast, save];
const offered = (button: typeof a, mine = {}) => choices(all, mine, button).map((c) => c.source);

test("deux boutons du jeu échangent leur place, et reviennent", () => {
  const swapped = remap(all, {}, a, "east");
  assert.deepEqual(swapped, { a: "east", b: "south" });
  assert.deepEqual(remap(all, swapped, a, "south"), {});
});

test("un raccourci ne prend pas le bouton du jeu sans rien donner en échange", () => {
  assert.ok(!offered(save).includes("south"));
  assert.ok(!offered(fast).includes("south")); // L5 : le jeu ne le voit pas
  assert.ok(offered(fast, { fast: "ls" }).includes("south"));
  assert.deepEqual(remap(all, { fast: "ls" }, fast, "south"), { fast: "south", a: "ls" });
});

test("boutons arrière : raccourcis seulement ; sticks : jeu seulement", () => {
  assert.ok(offered(save).includes("r4") && !offered(save).includes("ly-"));
  assert.ok(!offered(a).includes("r4") && offered(a).includes("ly-"));
});

test("un raccourci qui perd son bouton reste vide", () => {
  assert.deepEqual(remap(all, {}, save, "l5"), { "save-state": "l5", fast: "" });
  assert.deepEqual(remap(all, { fast: "ls" }, up, "ls"), { "c-up": "ls", fast: "" });
  assert.deepEqual(remap(all, { "save-state": "r4" }, save, ""), {});
});

test("Home revient sur STEAM, que les autres boutons ne prennent pas", () => {
  const home = { id: "home", pad: "mode" };
  const list = [a, home];
  assert.deepEqual(remap(list, {}, home, "ls"), { home: "ls" });
  assert.ok(choices(list, { home: "ls" }, home).some((c) => c.source === "mode"));
  assert.deepEqual(remap(list, { home: "ls" }, home, "mode"), {});
  assert.ok(!choices(list, {}, a).some((c) => c.source === "mode"));
});
