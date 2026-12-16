import { buildWorld } from "../../src/game/world.js";
import { createInitialState } from "../../src/game/state.js";
import { validItems, validRooms, validRules } from "../fixtures.js";
import { describe, it, expect } from "vitest";
import { useItem } from "../../src/tools/actions/useItem.js";
import { carrying, newGame } from "../fixtures.js";

// Test world: player in entrance. entrance: torch (floor), gate (fixture, ["locked"]). store: lighter.
// Rules: light_torch (ignition_source → torch; needs torch carried & unlit)
//        pry_gate    (torch → gate; needs gate locked; removes locked, sets gate_open)

describe("useItem: rules firing", () => {
  it("lights a carried torch with a carried lighter", () => {
    const { world, state } = carrying("torch", "lighter");
    const outcome = useItem(world, state, { item_id: "lighter", target_id: "torch" });

    expect(outcome).toEqual({
      ok: true,
      data: { rule: "light_torch", item: "Lighter", target: "Torch", message: "The torch catches.", changes: ["Torch is now lit"] },
    });
    expect(state.itemStates.torch).toEqual({ lit: true });
  });

  it("works on a fixture, and keeps flags out of the reported changes", () => {
    const { world, state } = carrying("torch");
    const outcome = useItem(world, state, { item_id: "torch", target_id: "gate" });

    expect(outcome).toMatchObject({ ok: true, data: { rule: "pry_gate", changes: ["Gate is no longer locked"] } });
    expect(state.rooms.entrance?.fixtures.gate).toEqual([]);
    expect(state.flags.gate_open).toBe(true);
  });

  it("returns effect none when no rule applies, changing nothing", () => {
    const { world, state } = carrying("lighter");
    const before = structuredClone(state);
    const outcome = useItem(world, state, { item_id: "lighter", target_id: "gate" });

    expect(outcome).toEqual({ ok: true, data: { effect: "none", item: "Lighter", target: "Gate" } });
    expect(state).toEqual(before);
  });

  it("treats using an item on itself as having no effect", () => {
    const { world, state } = carrying("torch");
    expect(useItem(world, state, { item_id: "torch", target_id: "torch" })).toMatchObject({ data: { effect: "none" } });
  });
});

describe("useItem: requirements", () => {
  it("fails with the rule's message when a requirement is unmet", () => {
    const { world, state } = carrying("lighter"); // torch is reachable on the floor, but not held
    const before = structuredClone(state);
    const outcome = useItem(world, state, { item_id: "lighter", target_id: "torch" });

    expect(outcome).toMatchObject({ ok: false, code: "REQUIREMENT_UNMET", category: "rule", message: "No torch." });
    expect(state).toEqual(before);
  });

  it("fails the second time once the state has changed", () => {
    const { world, state } = carrying("torch", "lighter");
    useItem(world, state, { item_id: "lighter", target_id: "torch" });
    expect(useItem(world, state, { item_id: "lighter", target_id: "torch" })).toMatchObject({ message: "Already lit." });
  });

  it("stops a fixture rule repeating once its affordance is gone", () => {
    const { world, state } = carrying("torch");
    useItem(world, state, { item_id: "torch", target_id: "gate" });
    expect(useItem(world, state, { item_id: "torch", target_id: "gate" })).toMatchObject({ message: "Already open." });
  });
});

describe("useItem: invalid or unreachable", () => {
  it("rejects an unknown item", () => {
    const { world, state } = newGame();
    expect(useItem(world, state, { item_id: "sword", target_id: "gate" })).toMatchObject({
      code: "UNKNOWN_ITEM", category: "invalid_input",
    });
  });

  it("rejects an item that isn't carried", () => {
    const { world, state } = newGame(); // torch is on the floor
    expect(useItem(world, state, { item_id: "torch", target_id: "gate" })).toMatchObject({
      code: "NOT_CARRIED", category: "rule",
    });
  });

  it("rejects an unknown target", () => {
    const { world, state } = carrying("torch");
    expect(useItem(world, state, { item_id: "torch", target_id: "dragon" })).toMatchObject({
      code: "UNKNOWN_TARGET", category: "invalid_input",
    });
  });

  it("rejects a target in another room", () => {
    const { world, state } = carrying("torch");
    state.player.roomId = "store";
    expect(useItem(world, state, { item_id: "torch", target_id: "gate" })).toMatchObject({
      code: "NOT_HERE", category: "rule", message: "Gate is not within reach.",
    });
  });

  it("checks the item before the target", () => {
    const { world, state } = newGame();
    expect(useItem(world, state, { item_id: "torch", target_id: "dragon" })).toMatchObject({ code: "NOT_CARRIED" });
  });
});

describe("useItem: hint rules", () => {
  it("returns the hint's message, with no changes", () => {
    const rules = validRules();
    rules.rules.push({
      id: "lighter_gate_hint",
      match: { item: { id: "lighter" }, target: { id: "gate" } },
      requires: [],
      effects: [],
      message: "The tiny flame does nothing to the cold iron.",
    });
    const world = buildWorld(validItems(), validRooms(), rules);
    const state = createInitialState(world);
    state.rooms.store!.items = [];
    state.player.inventory.push("lighter");
    const before = structuredClone(state);

    expect(useItem(world, state, { item_id: "lighter", target_id: "gate" })).toEqual({
      ok: true,
      data: {
        rule: "lighter_gate_hint",
        item: "Lighter",
        target: "Gate",
        message: "The tiny flame does nothing to the cold iron.",
        changes: [],
      },
    });
    expect(state).toEqual(before);
  });
});