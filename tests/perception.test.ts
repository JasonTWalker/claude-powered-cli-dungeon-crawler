import { describe, it, expect } from "vitest";
import { buildWorld } from "../src/game/world.js";
import { createInitialState } from "../src/game/state.js";
import { perceiveInventory, perceiveRoom } from "../src/game/perception.js";
import { buildSnapshot } from "../src/agent/snapshot.js";
import { carrying, newGame, validItems, validRooms, validRules } from "./fixtures.js";

// Test world: entrance (torch on floor, gate ["locked"], exit east → store); store (lighter, exit west).

describe("perceiveRoom", () => {
  it("describes the current room: exits, fixtures and floor items", () => {
    const { world, state } = newGame();
    expect(perceiveRoom(world, state)).toEqual({
      id: "entrance",
      name: "Entrance",
      lit: true,
      description: "Steps.",
      exits: [{ direction: "east", blocked: false }],
      fixtures: [{ id: "gate", name: "Gate", affordances: ["locked"] }],
      items: [{ id: "torch", name: "Torch", state: { lit: false } }],
    });
  });

  it("follows the player to another room", () => {
    const { world, state } = newGame();
    state.player.roomId = "store";
    expect(perceiveRoom(world, state)).toMatchObject({ name: "Store", items: [] }); // no items shown despite lighter being present due to darkness flag
  });

  it("shows an exit as blocked until its flag is set", () => {
    const rooms = validRooms();
    rooms.rooms[0].exits.east.requiresFlag = "store_open";
    const world = buildWorld(validItems(), rooms, validRules());
    const state = createInitialState(world);

    expect(perceiveRoom(world, state).exits).toEqual([{ direction: "east", blocked: true }]);
    state.flags.store_open = true;
    expect(perceiveRoom(world, state).exits).toEqual([{ direction: "east", blocked: false }]);
  });

  it("reflects current state: item state and fixture affordances", () => {
    const { world, state } = newGame();
    state.itemStates.torch!.lit = true;
    state.rooms.entrance!.fixtures.gate = [];
    expect(perceiveRoom(world, state)).toMatchObject({
      fixtures: [{ affordances: [] }],
      items: [{ state: { lit: true } }],
    });
  });

  it("returns a copy: changing the view never changes the state", () => {
    const { world, state } = newGame();
    const view = perceiveRoom(world, state);
    view.items[0]!.state.lit = true;
    view.fixtures[0]!.affordances.push("burning");
    expect(state.itemStates.torch).toEqual({ lit: false });
    expect(state.rooms.entrance?.fixtures.gate).toEqual(["locked"]);
  });
});

describe("perceiveInventory", () => {
  it("lists carried items with their state", () => {
    const { world, state } = carrying("torch");
    expect(perceiveInventory(world, state)).toEqual([{ id: "torch", name: "Torch", state: { lit: false } }]);
  });
});

describe("buildSnapshot", () => {
  it("formats the view, including exits", () => {
    const { world, state } = newGame();
    const snapshot = buildSnapshot(world, state);
    expect(snapshot).toContain("Exits: east");
    expect(snapshot).toContain("Fixtures: gate (Gate, locked)");
    expect(snapshot).toContain("On the floor: torch (Torch, lit: false)");
    expect(snapshot).toContain("Carrying: none");
  });
});