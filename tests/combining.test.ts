import { describe, it, expect } from "vitest";
import { buildWorld, WorldError } from "../src/game/world.js";
import { createInitialState } from "../src/game/state.js";
import { applyEffects } from "../src/game/effects.js";
import { useItem } from "../src/tools/actions/useItem.js";
import { pickUp } from "../src/tools/inventory/pickUp.js";
import { validItems, validRooms, validRules } from "./fixtures.js";

// Rope and hook on the entrance floor; grappling_hook hidden until made.
function combineData(ruleOverrides: object = {}) {
  const items = validItems();
  items.items.push(
    { id: "rope", name: "Rope", description: "A coil of rope.", tags: [] },
    { id: "hook", name: "Hook", description: "An iron hook.", tags: [] },
    { id: "grappling_hook", name: "Grappling Hook", description: "Rope knotted to a hook.", tags: [] },
  );
  const rooms = validRooms();
  rooms.rooms[0].items.push("rope", "hook");
  const rules = validRules();
  rules.rules.push({
    id: "make_grapple",
    match: { item: { id: "rope" }, target: { id: "hook" }, eitherWay: true },
    requires: [
      { type: "has_item", itemId: "rope", failMessage: "You need to be holding the rope." },
      { type: "has_item", itemId: "hook", failMessage: "You need to be holding the hook." },
    ],
    effects: [
      { type: "consume_item", itemId: "rope" },
      { type: "consume_item", itemId: "hook" },
      { type: "give_item", itemId: "grappling_hook" },
    ],
    message: "You knot the rope tight around the hook's eye.",
    ...ruleOverrides,
  });
  return { items, rooms, rules };
}

function combineGame() {
  const { items, rooms, rules } = combineData();
  const world = buildWorld(items, rooms, rules);
  return { world, state: createInitialState(world) };
}

describe("combining items", () => {
  it("consumes both ingredients and gives the result", () => {
    const { world, state } = combineGame();
    pickUp(world, state, { item_id: "rope" });
    pickUp(world, state, { item_id: "hook" });

    expect(useItem(world, state, { item_id: "rope", target_id: "hook" })).toMatchObject({
      ok: true,
      data: {
        rule: "make_grapple",
        changes: ["Rope is used up", "Hook is used up", "grappling_hook (Grappling Hook) is now in the inventory"],
      },
    });
    expect(state.player.inventory).toEqual(["grappling_hook"]);
    expect(state.consumed).toEqual(["rope", "hook"]);
  });

  it("works either way round", () => {
    const { world, state } = combineGame();
    pickUp(world, state, { item_id: "rope" });
    pickUp(world, state, { item_id: "hook" });
    expect(useItem(world, state, { item_id: "hook", target_id: "rope" })).toMatchObject({ data: { rule: "make_grapple" } });
    expect(state.player.inventory).toEqual(["grappling_hook"]);
    expect(state.consumed).toEqual(["rope", "hook"]);
  });

  it("only works one way round without eitherWay", () => {
    const { items, rooms, rules } = combineData({ match: { item: { id: "rope" }, target: { id: "hook" } } });
    const world = buildWorld(items, rooms, rules);
    const state = createInitialState(world);
    pickUp(world, state, { item_id: "rope" });
    pickUp(world, state, { item_id: "hook" });
    expect(useItem(world, state, { item_id: "hook", target_id: "rope" })).toMatchObject({ data: { effect: "none" } });
  });

  it("requires both ingredients to be carried", () => {
    const { world, state } = combineGame();
    pickUp(world, state, { item_id: "rope" }); // hook stays on the floor
    const before = structuredClone(state);
    expect(useItem(world, state, { item_id: "rope", target_id: "hook" })).toMatchObject({
      code: "REQUIREMENT_UNMET", message: "You need to be holding the hook.",
    });
    expect(state).toEqual(before);
  });

  it("makes consumed items unreachable", () => {
    const { world, state } = combineGame();
    pickUp(world, state, { item_id: "rope" });
    pickUp(world, state, { item_id: "hook" });
    useItem(world, state, { item_id: "rope", target_id: "hook" });
    expect(pickUp(world, state, { item_id: "rope" })).toMatchObject({ code: "UNKNOWN_ITEM" });
  });
});

describe("consumed items stay gone", () => {
  it("place_item and give_item skip a consumed item", () => {
    const { world, state } = combineGame();
    applyEffects(world, state, [{ type: "consume_item", itemId: "grappling_hook" }]);
    expect(applyEffects(world, state, [
      { type: "place_item", itemId: "grappling_hook", roomId: "entrance" },
      { type: "give_item", itemId: "grappling_hook" },
    ])).toEqual([]);
  });

  it("give_item falls back to the floor if the pack is somehow full", () => {
    const { world, state } = combineGame();
    state.player.maxSlots = 0;
    expect(applyEffects(world, state, [{ type: "give_item", itemId: "grappling_hook" }])).toEqual([
      "grappling_hook (Grappling Hook) is now on the floor of Entrance, because the pack is full",
    ]);
  });
});

describe("combining: validation", () => {
  it("rejects a give with no consume before it", () => {
    const { items, rooms, rules } = combineData({ effects: [{ type: "give_item", itemId: "grappling_hook" }] });
    expect(() => buildWorld(items, rooms, rules)).toThrow(/without first consuming an item the player is sure to be carrying/);
  });

  it("doesn't count match.item as carried on an eitherWay rule", () => {
    const { items, rooms, rules } = combineData({
      requires: [], // no has_item: only match.item could vouch for the rope
      effects: [{ type: "consume_item", itemId: "rope" }, { type: "give_item", itemId: "grappling_hook" }],
    });
    expect(() => buildWorld(items, rooms, rules)).toThrow(/sure to be carrying/);
  });

  it("counts match.item as carried on a one-way rule", () => {
    const { items, rooms, rules } = combineData({
      match: { item: { id: "rope" }, target: { id: "hook" } },
      requires: [],
      effects: [{ type: "consume_item", itemId: "rope" }, { type: "give_item", itemId: "grappling_hook" }],
    });
    expect(() => buildWorld(items, rooms, rules)).not.toThrow();
  });

  it("rejects eitherWay on an action rule", () => {
    const rules = validRules();
    rules.rules[2].match.eitherWay = true; // push_gate
    expect(() => buildWorld(validItems(), validRooms(), rules)).toThrow(WorldError);
  });

  it("rejects eitherWay with a fixture as the target", () => {
    const { items, rooms, rules } = combineData({ match: { item: { id: "rope" }, target: { id: "gate" }, eitherWay: true } });
    expect(() => buildWorld(items, rooms, rules)).toThrow(/eitherWay, but its target "gate" is not an item/);
  });

  it("rejects giving an item that already starts in a room", () => {
    const { items, rooms, rules } = combineData();
    rooms.rooms[0].items.push("grappling_hook");
    expect(() => buildWorld(items, rooms, rules)).toThrow(/gives "grappling_hook", which already starts in a room/);
  });
});