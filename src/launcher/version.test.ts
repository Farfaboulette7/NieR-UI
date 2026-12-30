import assert from "node:assert/strict";
import { test } from "node:test";
import { isNewer } from "./version.ts";

test("versions à proposer", () => {
  assert.ok(isNewer("1.0.1", "1.0.0"));
  assert.ok(isNewer("1.0.10", "1.0.9"));
  assert.ok(isNewer("1.0.0", "1.0.0-test1"));
  assert.ok(!isNewer("1.0.0", "1.0.0"));
  assert.ok(!isNewer("1.0.0", "1.0.1-test1"));
  assert.ok(!isNewer("1.5.6", "1.0.0"), "numéro d'avant la remise à 1.0.0");
});
