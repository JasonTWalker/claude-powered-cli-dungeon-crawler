import { describe, it, expect } from "vitest";
import { buildWorld, WorldError } from "../src/game/world.js";
import { createInitialState } from "../src/game/state.js";
import { isRoomLit, perceiveRoom } from "../src/game/perception.js";
import { resolveTarget } from "../src/game/target.js";
import { pickUp } from "../src/tools/inventory/pickUp.js";
import { validItems, validRooms, validRules } from "./fixtures.js";

// The store is dark and holds the lighter. Give it two fixtures: one glowing, one not.
// then place the player in the dark store.
function darkStore() {
  const rooms = validRooms();
  rooms.rooms[1].fixtures = [
    { id: "brazier", name: "Brazier", description: "Embers glow in it.", affordances: ["glowing"] },
    { id: "crate", name: "Crate", description: "A crate.", affordances: [] },
  ];
  const world = buildWorld(validItems(), rooms, validRules());
  const state = createInitialState(world);
  state.player.roomId = "store";
  return { world, state };
}

// Carry the torch (moved out of the entrance).
function carryTorch(state: ReturnType<typeof darkStore>["state"], lit: boolean) {
  state.rooms.entrance!.items = state.rooms.entrance!.items.filter((id) => id !== "torch");
  state.player.inventory.push("torch");
  state.itemStates.torch!.lit = lit;
}

describe("isRoomLit", () => {
  it("is dark in a dark room with no light", () => {
    const { world, state } = darkStore();
    expect(isRoomLit(world, state)).toBe(false);
  });

  it("is lit while carrying a lit light source", () => {
    const { world, state } = darkStore();
    carryTorch(state, true);
    expect(isRoomLit(world, state)).toBe(true);
  });

  it("stays dark while carrying an unlit one", () => {
    const { world, state } = darkStore();
    carryTorch(state, false);
    expect(isRoomLit(world, state)).toBe(false);
  });

  it("is lit by a fixture with lit", () => {
    const { world, state } = darkStore();
    state.rooms.store!.fixtures.brazier = ["glowing", "lit"];
    expect(isRoomLit(world, state)).toBe(true);
  });
});

describe("perceiveRoom in the dark", () => {
  it("shows exits and glowing fixtures, but no items or other fixtures", () => {
    const { world, state } = darkStore();
    const view = perceiveRoom(world, state);
    expect(view).toMatchObject({ lit: false, items: [], exits: [{ direction: "west" }] });
    expect(view.fixtures.map((f) => f.id)).toEqual(["brazier"]);
    expect(view.description).toContain("pitch dark");
  });

  it("shows everything once lit", () => {
    const { world, state } = darkStore();
    carryTorch(state, true);
    const view = perceiveRoom(world, state);
    expect(view.items.map((i) => i.id)).toEqual(["lighter"]);
    expect(view.fixtures.map((f) => f.id)).toEqual(["brazier", "crate"]);
  });
});

describe("reaching things in the dark", () => {
  it("can't reach floor items or plain fixtures", () => {
    const { world, state } = darkStore();
    expect(resolveTarget(world, state, "lighter")).toEqual({ found: false, reason: "too_dark" });
    expect(resolveTarget(world, state, "crate")).toEqual({ found: false, reason: "too_dark" });
  });

  it("can reach glowing fixtures and carried items", () => {
    const { world, state } = darkStore();
    carryTorch(state, false);
    expect(resolveTarget(world, state, "brazier")).toMatchObject({ found: true });
    expect(resolveTarget(world, state, "torch")).toMatchObject({ found: true, target: { carried: true } });
  });

  it("says out of reach, not too dark, for things in other rooms", () => {
    const { world, state } = darkStore();
    expect(resolveTarget(world, state, "gate")).toEqual({ found: false, reason: "out_of_reach" });
  });

  it("won't let you pick things up in the dark", () => {
    const { world, state } = darkStore();
    const before = structuredClone(state);
    expect(pickUp(world, state, { item_id: "lighter" })).toMatchObject({ code: "TOO_DARK", category: "rule" });
    expect(state).toEqual(before);
  });
});

describe("light source validation", () => {
  it("rejects a light_source with no lit state", () => {
    const items = validItems();
    delete items.items[0].state; // the torch
    expect(() => buildWorld(items, validRooms(), {rules: []})).toThrow(/is a light_source but has no "lit" state/);     // pass empty rules to prevent other errors from tripping before
  });
});