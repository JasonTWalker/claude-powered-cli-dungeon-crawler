// Define valid world generation for testing suites
import { buildWorld, type World } from "../src/game/world.js";
import { createInitialState, type GameState } from "../src/game/state.js";

// Raw JSON is untyped in real life, so fixtures are `any` to let tests break them freely.
export function validItems(): any {
  return {
    items: [
      { id: "torch", name: "Torch", description: "A torch.", tags: ["light_source"], state: { lit: false } },
      { id: "lighter", name: "Lighter", description: "A lighter.", tags: ["ignition_source"] },
    ],
  };
}

export function validRooms(): any {
  return {
    start: "entrance",
    rooms: [
      {
        id: "entrance", name: "Entrance", description: "Steps.", dark: false,
        exits: { east: { to: "store" } }, items: ["torch"],
        fixtures: [{ id: "gate", name: "Gate", description: "A gate.", affordances: ["locked"] }],
      },
      {
        id: "store", name: "Store", description: "Shelves.", dark: true,
        exits: { west: { to: "entrance" } }, items: ["lighter"], fixtures: [],
      },
    ],
  };
}

export function validRules(): any {
  return {
    rules: [
      {
        id: "light_torch",
        match: { item: { tag: "ignition_source" }, target: { id: "torch" } },
        requires: [
          { type: "has_item", itemId: "torch", failMessage: "No torch." },
          { type: "item_state", itemId: "torch", key: "lit", value: false, failMessage: "Already lit." },
        ],
        effects: [{ type: "set_item_state", itemId: "torch", key: "lit", value: true }],
        message: "The torch catches.",
      },
      {
        id: "pry_gate",
        match: { item: { id: "torch" }, target: { id: "gate" } },
        requires: [
          { type: "fixture_affordance", fixtureId: "gate", affordance: "locked", present: true, failMessage: "Already open." },
        ],
        effects: [
          { type: "remove_affordance", fixtureId: "gate", affordance: "locked" },
          { type: "set_flag", flag: "gate_open", value: true },
        ],
      },
      {
        id: "push_gate",
        match: { action: "push", target: { id: "gate" } },
        requires: [
          { type: "fixture_affordance", fixtureId: "gate", affordance: "locked", present: false, failMessage: "Locked." },
        ],
        effects: [{ type: "set_flag", flag: "gate_open", value: true }],
        message: "The gate swings open.",
      },
    ],
  };
}



export function newGame(maxSlots?: number): { world: World; state: GameState } {
  const world = testWorld();
  return { world, state: createInitialState(world, maxSlots) };
}

export function carrying(...ids: string[]) {
  const game = newGame();
  for (const room of Object.values(game.state.rooms)) {
    room.items = room.items.filter((id) => !ids.includes(id));
  }
  game.state.player.inventory.push(...ids);
  return game;
}
// A hidden item plus the rule that reveals it. Kept OUT of validItems()/validRules(),
// because a hidden item is only valid alongside a rule that places it.
export function hiddenCoin(): any {
  return { id: "coin", name: "Coin", description: "A coin.", tags: [] };
}

export function revealCoinRule(): any {
  return {
    id: "search_gate",
    match: { action: "search", target: { id: "gate" } },
    requires: [],
    effects: [{ type: "place_item", itemId: "coin", roomId: "entrance" }],
    message: "Something glints between the bars.",
  };
}

export function testWorld(): World {
  const items = validItems();
  items.items.push(hiddenCoin());
  const rules = validRules();
  rules.rules.push(revealCoinRule());
  return buildWorld(items, validRooms(), rules);
}