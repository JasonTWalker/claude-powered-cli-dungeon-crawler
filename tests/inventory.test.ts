import { describe, it, expect } from "vitest";
import { pickUp } from "../src/tools/inventory/pickUp.js";
import { drop } from "../src/tools/inventory/drop.js";
import { examine } from "../src/tools/inventory/examine.js";
import { checkInventory } from "../src/tools/inventory/checkInventory.js"
import { newGame, carrying } from "./fixtures.js";
import { useItem } from "../src/tools/actions/useItem.js";

describe("pickUp", () => {
  it("moves an item from the current room to the inventory", () => {
    const { world, state } = newGame();
    const outcome = pickUp(world, state, { item_id: "torch" });

    expect(outcome).toMatchObject({ ok: true, data: { picked_up: { id: "torch", name: "Torch" } } });
    expect(state.player.inventory).toEqual(["torch"]);
    expect(state.rooms.entrance?.items).toEqual([]);
  });

  it("rejects an item that doesn't exist", () => {
    const { world, state } = newGame();
    const before = structuredClone(state);
    const outcome = pickUp(world, state, { item_id: "sword" });

    expect(outcome).toMatchObject({ ok: false, code: "UNKNOWN_ITEM", category: "invalid_input" });
    expect(state).toEqual(before);
  });

  it("rejects an item in a different room", () => {
    const { world, state } = newGame();
    const before = structuredClone(state);      // complete full copy to ensure state hasn't changed with a failed action
    const outcome = pickUp(world, state, { item_id: "lighter" });

    expect(outcome).toMatchObject({ ok: false, code: "NOT_HERE", category: "rule" });
    expect(state).toEqual(before);
  });

  it("rejects an item already carried", () => {
    const { world, state } = newGame();
    pickUp(world, state, { item_id: "torch" });
    const outcome = pickUp(world, state, { item_id: "torch" });

    expect(outcome).toMatchObject({ ok: false, code: "ALREADY_CARRIED" });
  });

  it("rejects when the inventory is full, leaving the item on the floor", () => {
    const { world, state } = newGame(0);            // set inventory size to 0
    const before = structuredClone(state);
    const outcome = pickUp(world, state, { item_id: "torch" });

    expect(outcome).toMatchObject({ ok: false, code: "INVENTORY_FULL" });
    expect(state).toEqual(before);
  });

  it("treats a hidden item as unknown", () => {
    const { world, state } = newGame();
    expect(pickUp(world, state, { item_id: "coin" })).toMatchObject({ code: "UNKNOWN_ITEM" });
  });
});

describe("drop", () => {
  it("moves a carried item into the current room", () => {
    const { world, state } = newGame();
    pickUp(world, state, { item_id: "torch" });
    const outcome = drop(world, state, { item_id: "torch" });

    expect(outcome).toMatchObject({ ok: true, data: { dropped: { id: "torch" }, room: "Entrance" } });
    expect(state.player.inventory).toEqual([]);
    expect(state.rooms.entrance?.items).toEqual(["torch"]);
  });

  it("drops into whichever room the player is in", () => {
    const { world, state } = newGame();
    pickUp(world, state, { item_id: "torch" });
    state.player.roomId = "store"; // no move tool yet, so teleport
    drop(world, state, { item_id: "torch" });

    expect(state.rooms.store?.items).toContain("torch");
    expect(state.rooms.entrance?.items).not.toContain("torch");
  });

  it("rejects an item not carried", () => {
    const { world, state } = newGame();
    const before = structuredClone(state);
    const outcome = drop(world, state, { item_id: "torch" });

    expect(outcome).toMatchObject({ ok: false, code: "NOT_CARRIED", category: "rule" });
    expect(state).toEqual(before);
  });

  it("rejects an item that doesn't exist", () => {
    const { world, state } = newGame();
    const outcome = drop(world, state, { item_id: "sword" });
    expect(outcome).toMatchObject({ ok: false, code: "UNKNOWN_ITEM" });
  });
});

describe("checkInventory", () => {
  it("reports an empty inventory", () => {
    const { world, state } = newGame();
    const outcome = checkInventory(world, state, {});
    expect(outcome).toEqual({ ok: true, data: { items: [], slots_used: 0, max_slots: 4 } });
  });

  it("lists carried items by id and name", () => {
    const { world, state } = newGame();
    pickUp(world, state, { item_id: "torch" });
    const outcome = checkInventory(world, state, {});
    expect(outcome).toMatchObject({ ok: true, data: { items: [{ id: "torch", name: "Torch" }], slots_used: 1 } });
  });
});

describe("examine: items", () => {
  it("examines an item on the floor here", () => {
    const { world, state } = newGame();
    expect(examine(world, state, { target_id: "torch" })).toMatchObject({
      ok: true,
      data: { kind: "item", id: "torch", description: "A torch.", state: { lit: false }, carried: false },
    });
  });

  it("examines a carried item", () => {
    const { world, state } = carrying("torch");
    expect(examine(world, state, { target_id: "torch" })).toMatchObject({ data: { carried: true } });
  });

  it("reflects current item state", () => {
    const { world, state } = newGame();
    state.itemStates.torch!.lit = true;
    expect(examine(world, state, { target_id: "torch" })).toMatchObject({ data: { state: { lit: true } } });
  });

  it("rejects an item in another room", () => {
    const { world, state } = newGame();
    expect(examine(world, state, { target_id: "lighter" })).toMatchObject({ code: "NOT_HERE" });
  });
});

describe("examine: fixtures", () => {
  it("examines a fixture in this room", () => {
    const { world, state } = newGame();
    expect(examine(world, state, { target_id: "gate" })).toEqual({
      ok: true,
      data: { kind: "fixture", id: "gate", name: "Gate", description: "A gate.", affordances: ["locked"] },
    });
  });

  it("shows affordances as they are now, after a rule changes them", () => {
    const { world, state } = carrying("torch");
    useItem(world, state, { item_id: "torch", target_id: "gate" }); // pry_gate removes "locked"
    expect(examine(world, state, { target_id: "gate" })).toMatchObject({ data: { affordances: [] } });
  });

  it("rejects a fixture in another room", () => {
    const { world, state } = newGame();
    state.player.roomId = "store";
    expect(examine(world, state, { target_id: "gate" })).toMatchObject({
      code: "NOT_HERE", message: "Gate is not within reach.",
    });
  });
});

describe("examine: unknown", () => {
  it("rejects an id that doesn't exist", () => {
    const { world, state } = newGame();
    expect(examine(world, state, { target_id: "sword" })).toMatchObject({
      code: "UNKNOWN_TARGET", category: "invalid_input",
    });
  });
});