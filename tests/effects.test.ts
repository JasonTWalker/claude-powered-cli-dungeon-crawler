import { describe, it, expect } from "vitest";
import { applyEffects } from "../src/game/effects.js";
import type { Effect } from "../src/game/schemas.js";
import { newGame } from "./fixtures.js";

// Test world: torch { lit: false }; gate fixture in entrance with ["locked"].

describe("applyEffects", () => {
  it("sets item state and reports it", () => {
    const { world, state } = newGame();
    const changes = applyEffects(world, state, [
      { type: "set_item_state", itemId: "torch", key: "lit", value: true },
    ]);
    expect(state.itemStates.torch).toEqual({ lit: true });
    expect(changes).toEqual(["Torch is now lit"]);
  });

  it("sets a flag without reporting it", () => {
    const { world, state } = newGame();
    const changes = applyEffects(world, state, [{ type: "set_flag", flag: "gate_open", value: true }]);
    expect(state.flags.gate_open).toBe(true);
    expect(changes).toEqual([]);
  });

  it("removes an affordance and reports it", () => {
    const { world, state } = newGame();
    const changes = applyEffects(world, state, [
      { type: "remove_affordance", fixtureId: "gate", affordance: "locked" },
    ]);
    expect(state.rooms.entrance?.fixtures.gate).toEqual([]);
    expect(changes).toEqual(["Gate is no longer locked"]);
  });

  it("adds an affordance only once", () => {
    const { world, state } = newGame();
    const add: Effect = { type: "add_affordance", fixtureId: "gate", affordance: "jammed" };
    expect(applyEffects(world, state, [add])).toEqual(["Gate is now jammed"]);
    expect(applyEffects(world, state, [add])).toEqual([]); // second time: nothing changed
    expect(state.rooms.entrance?.fixtures.gate).toEqual(["locked", "jammed"]);
  });

  it("treats removing an absent affordance as a no-op", () => {
    const { world, state } = newGame();
    const changes = applyEffects(world, state, [
      { type: "remove_affordance", fixtureId: "gate", affordance: "burning" },
    ]);
    expect(changes).toEqual([]);
    expect(state.rooms.entrance?.fixtures.gate).toEqual(["locked"]);
  });

  it("applies effects in order", () => {
    const { world, state } = newGame();
    applyEffects(world, state, [
      { type: "add_affordance", fixtureId: "gate", affordance: "jammed" },
      { type: "remove_affordance", fixtureId: "gate", affordance: "jammed" },
    ]);
    expect(state.rooms.entrance?.fixtures.gate).toEqual(["locked"]);
  });

  it("works on a fixture in another room", () => {
    const { world, state } = newGame();
    state.player.roomId = "store";
    applyEffects(world, state, [{ type: "remove_affordance", fixtureId: "gate", affordance: "locked" }]);
    expect(state.rooms.entrance?.fixtures.gate).toEqual([]);
  });

  it("never changes the world", () => {
    const { world, state } = newGame();
    applyEffects(world, state, [
      { type: "set_item_state", itemId: "torch", key: "lit", value: true },
      { type: "remove_affordance", fixtureId: "gate", affordance: "locked" },
    ]);
    expect(world.items.torch?.state).toEqual({ lit: false });
    expect(world.fixtures.gate?.fixture.affordances).toEqual(["locked"]);
  });
});
it("set_item_state reports nothing when the value is unchanged", () => {
    const { world, state } = newGame();
    expect(applyEffects(world, state, [{ type: "set_item_state", itemId: "torch", key: "lit", value: false }])).toEqual([]);
});