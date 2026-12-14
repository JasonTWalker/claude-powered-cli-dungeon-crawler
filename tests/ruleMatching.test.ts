import { describe, it, expect } from "vitest";
import { buildWorld, type World } from "../src/game/world.js";
import { createInitialState, type GameState } from "../src/game/state.js";
import { resolveTarget } from "../src/game/target.js"
import { findRule } from "../src/game/rules.js";
import { validItems, validRooms, validRules } from "./fixtures.js";

// Test world: torch [light_source] + gate fixture [locked] in entrance; lighter [ignition_source] in store.

function setup(rules: unknown[]): { world: World; state: GameState } {
  const world = buildWorld(validItems(), validRooms(), { rules });
  return { world, state: createInitialState(world) };
}

// A minimal valid rule: only the matchers matter for these tests.
function rule(id: string, item: object, target: object) {
  return { id, match: { item, target }, requires: [], effects: [{ type: "set_flag", flag: "test", value: true }] };
}

function targetOf(world: World, state: GameState, id: string) {
  const lookup = resolveTarget(world, state, id);
  if (!lookup.found) throw new Error(`test setup: ${id} not reachable`);
  return lookup.target;
}

describe("findRule", () => {
  it("matches by item tag and target id", () => {
    const { world, state } = setup(validRules().rules);
    expect(findRule(world, state, { item: "lighter" }, targetOf(world, state, "torch"))?.id).toBe("light_torch");
  });

  it("matches a fixture target by id", () => {
    const { world, state } = setup(validRules().rules);
    expect(findRule(world, state, { item: "torch" }, targetOf(world, state, "gate"))?.id).toBe("pry_gate");
  });

  it("returns null when no rule applies", () => {
    const { world, state } = setup(validRules().rules);
    expect(findRule(world, state, { item: "lighter" }, targetOf(world, state, "gate"))).toBeNull();
  });

  it("prefers an id match over a tag match, regardless of order", () => {
    const { world, state } = setup([
      rule("general", { tag: "ignition_source" }, { id: "torch" }),   // score 1, first
      rule("specific", { id: "lighter" }, { id: "torch" }),           // score 2, second
    ]);
    expect(findRule(world, state, { item: "lighter" }, targetOf(world, state, "torch"))?.id).toBe("specific");
  });

  it("breaks ties by file order", () => {
    const a = rule("tag_item", { tag: "ignition_source" }, { id: "torch" });  // score 1
    const b = rule("tag_target", { id: "lighter" }, { tag: "light_source" }); // score 1

    let { world, state } = setup([a, b]);
    expect(findRule(world, state, { item: "lighter" }, targetOf(world, state, "torch"))?.id).toBe("tag_item");

    ({ world, state } = setup([b, a]));
    expect(findRule(world, state, { item: "lighter" }, targetOf(world, state, "torch"))?.id).toBe("tag_target");
  });

  it("matches a fixture affordance only while it is present", () => {
    const { world, state } = setup([rule("hit_locked_thing", { id: "torch" }, { tag: "locked" })]);
    const gate = targetOf(world, state, "gate");

    expect(findRule(world, state, { item: "torch" }, gate)?.id).toBe("hit_locked_thing");

    state.rooms.entrance!.fixtures.gate = []; // unlock it
    expect(findRule(world, state, { item: "torch" }, gate)).toBeNull();
  });

  it("ignores requirements: matching is not the same as succeeding", () => {
    const { world, state } = setup(validRules().rules);
    state.itemStates.torch!.lit = true; // light_torch's requirements would now fail
    expect(findRule(world, state, { item: "lighter" }, targetOf(world, state, "torch"))?.id).toBe("light_torch");
  });
});