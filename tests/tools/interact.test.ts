import { describe, it, expect } from "vitest";
import { interact } from "../../src/tools/actions/interact.js";
import { newGame } from "../fixtures.js";

// Test world: gate fixture in entrance, ["locked"]. Rule push_gate: needs locked absent; sets gate_open.

describe("interact", () => {
  it("fails with the rule's message while the gate is locked", () => {
    const { world, state } = newGame();
    const before = structuredClone(state);
    expect(interact(world, state, { action: "push", target_id: "gate" })).toMatchObject({
      ok: false, code: "REQUIREMENT_UNMET", message: "Locked.",
    });
    expect(state).toEqual(before);
  });

  it("opens the gate once it's unlocked, keeping the flag out of the changes", () => {
    const { world, state } = newGame();
    state.rooms.entrance!.fixtures.gate = []; // unlocked

    expect(interact(world, state, { action: "push", target_id: "gate" })).toEqual({
      ok: true,
      data: { rule: "push_gate", action: "push", target: "Gate", message: "The gate swings open.", changes: [] },
    });
    expect(state.flags.gate_open).toBe(true);
  });

  it("returns effect none for an action with no rule", () => {
    const { world, state } = newGame();
    expect(interact(world, state, { action: "pull", target_id: "gate" })).toEqual({
      ok: true, data: { effect: "none", action: "pull", target: "Gate" },
    });
  });

  it("works on items as well as fixtures", () => {
    const { world, state } = newGame();
    expect(interact(world, state, { action: "search", target_id: "torch" })).toMatchObject({
      ok: true, data: { effect: "none", target: "Torch" },
    });
  });

  it("rejects an unknown target", () => {
    const { world, state } = newGame();
    expect(interact(world, state, { action: "push", target_id: "dragon" })).toMatchObject({ code: "UNKNOWN_TARGET" });
  });

  it("rejects a target in another room", () => {
    const { world, state } = newGame();
    state.player.roomId = "store";
    expect(interact(world, state, { action: "push", target_id: "gate" })).toMatchObject({ code: "NOT_HERE" });
  });
});