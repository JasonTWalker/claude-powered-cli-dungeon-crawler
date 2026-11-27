import { describe, it, expect } from "vitest";
import { resolveTarget, tagsOf } from "../src/game/target.js";
import { carrying, newGame } from "./fixtures.js";

// Test world: player in entrance. entrance: torch (floor), gate (fixture, locked). store: lighter.

describe("resolveTarget", () => {
  it("finds a carried item", () => {
    const { world, state } = carrying("lighter");
    expect(resolveTarget(world, state, "lighter")).toEqual({
      found: true, target: { kind: "item", id: "lighter", carried: true },
    });
  });

  it("finds an item on the floor here", () => {
    const { world, state } = newGame();
    expect(resolveTarget(world, state, "torch")).toEqual({
      found: true, target: { kind: "item", id: "torch", carried: false },
    });
  });

  it("reports an item in another room as out of reach", () => {
    const { world, state } = newGame();
    expect(resolveTarget(world, state, "lighter")).toEqual({ found: false, reason: "out_of_reach" });
  });

  it("finds a fixture in this room", () => {
    const { world, state } = newGame();
    expect(resolveTarget(world, state, "gate")).toEqual({
      found: true, target: { kind: "fixture", id: "gate", roomId: "entrance" },
    });
  });

  it("reports a fixture in another room as out of reach", () => {
    const { world, state } = newGame();
    state.player.roomId = "store";
    expect(resolveTarget(world, state, "gate")).toEqual({ found: false, reason: "out_of_reach" });
  });

  it("reports an unknown id", () => {
    const { world, state } = newGame();
    expect(resolveTarget(world, state, "dragon")).toEqual({ found: false, reason: "unknown" });
  });

  it("does not mistake prototype names for targets", () => {
    const { world, state } = newGame();
    expect(resolveTarget(world, state, "constructor")).toEqual({ found: false, reason: "unknown" });
  });
});

describe("tagsOf", () => {
  it("returns an item's tags", () => {
    const { world, state } = newGame();
    expect(tagsOf(world, state, { kind: "item", id: "torch", carried: false })).toEqual(["light_source"]);
  });

  it("returns a fixture's CURRENT affordances", () => {
    const { world, state } = newGame();
    const gate = { kind: "fixture", id: "gate", roomId: "entrance" } as const;
    expect(tagsOf(world, state, gate)).toEqual(["locked"]);

    state.rooms.entrance!.fixtures.gate = [];
    expect(tagsOf(world, state, gate)).toEqual([]);
  });
});