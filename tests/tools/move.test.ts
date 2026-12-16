import { describe, it, expect } from "vitest";
import { move } from "../../src/tools/actions/move.js";
import { buildWorld, WorldError } from "../../src/game/world.js";
import { createInitialState } from "../../src/game/state.js";
import { newGame, validItems, validRooms, validRules } from "../fixtures.js";

// Test world: entrance --east--> store --west--> entrance. Player starts in entrance.

// A game whose entrance → store exit has extra fields (requiresFlag, blockedMessage...).
function gatedGame(exitExtras: object) {
  const rooms = validRooms();
  Object.assign(rooms.rooms[0].exits.east, exitExtras);
  const world = buildWorld(validItems(), rooms, validRules());
  return { world, state: createInitialState(world) };
}

describe("move", () => {
  it("moves through an open exit and describes the room it arrives in", () => {
    const { world, state } = newGame();
    const outcome = move(world, state, { direction: "east" });

    expect(outcome).toMatchObject({
      ok: true,
      data: {
        moved: "east",
        from: "Entrance",
        first_visit: true,
        arrived: { id: "store", name: "Store", items: [], exits: [{ direction: "west" }] },   // items not shown as the room is dark
      },
    });
    expect(state.player.roomId).toBe("store");
    expect(state.rooms.store?.visited).toBe(true);
  });

  it("reports first_visit only the first time", () => {
    const { world, state } = newGame();
    move(world, state, { direction: "east" });
    expect(move(world, state, { direction: "west" })).toMatchObject({ data: { first_visit: false } }); // start room
    expect(move(world, state, { direction: "east" })).toMatchObject({ data: { first_visit: false } });
  });

  it("rejects a direction with no exit, without moving", () => {
    const { world, state } = newGame();
    const before = structuredClone(state);
    expect(move(world, state, { direction: "north" })).toMatchObject({
      ok: false, code: "NO_EXIT", category: "rule", message: "There is no way north from Entrance.",
    });
    expect(state).toEqual(before);
  });

  it("blocks a gated exit until its flag is set", () => {
    const { world, state } = gatedGame({ requiresFlag: "store_open" });
    const before = structuredClone(state);

    expect(move(world, state, { direction: "east" })).toMatchObject({
      ok: false, code: "EXIT_BLOCKED", message: "The way east is blocked.",
    });
    expect(state).toEqual(before);

    state.flags.store_open = true;
    expect(move(world, state, { direction: "east" })).toMatchObject({ ok: true });
  });

  it("uses the exit's own blocked message when it has one", () => {
    const { world, state } = gatedGame({ requiresFlag: "store_open", blockedMessage: "Crates block the door." });
    expect(move(world, state, { direction: "east" })).toMatchObject({ message: "Crates block the door." });
  });

  it("rejects a blockedMessage on an exit that is never blocked", () => {
    expect(() => gatedGame({ blockedMessage: "Never shown." })).toThrow(WorldError);
  });
});