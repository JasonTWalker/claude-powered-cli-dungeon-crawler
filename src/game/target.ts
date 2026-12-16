// Given a target_id from Claude - can the player reach it?
// target_id can be:
// carried item, an item on the floor of the player's current room, a fixture in the player's current room, out of reach, or unknown (no matching ID)

import type { World } from "./world.js";
import { findItem, fixtureAffordances, type GameState } from "./state.js";
import { GLOWING, isRoomLit } from "./perception.js";

export type Target =
    | { kind: "item"; id: string; carried: boolean}
    | { kind: "fixture"; id: string; roomId: string};



// failure reason provided to determine error category
export type TargetLookup =
    | { found: true; target: Target}
    | { found: false; reason: "unknown" | "out_of_reach" | "too_dark"};

// Display name of an item or fixture. Only call with an id that is known to exist.
export function nameOf(world: World, id: string): string {
  return Object.hasOwn(world.items, id) ? world.items[id]!.name : world.fixtures[id]!.fixture.name;
}



export function resolveTarget(world: World, state: GameState, id: string): TargetLookup {
  const here = state.player.roomId;
  const lit = isRoomLit(world, state);

  if (Object.hasOwn(world.items, id)) {
    const location = findItem(state, id);
    // don't spoil existence of hidden items to player
    if (!location) return { found: false, reason: "unknown" }; // hidden: not placed anywhere yet
    if (location?.where === "inventory") {
      return { found: true, target: { kind: "item", id, carried: true } };
    }
    if (location.roomId !== here) return { found: false, reason: "out_of_reach" };
    return lit
      ? { found: true, target: { kind: "item", id, carried: false } }
      : { found: false, reason: "too_dark" };
  }

  if (Object.hasOwn(world.fixtures, id)) {
    const { roomId } = world.fixtures[id]!;
    if (roomId !== here) return { found: false, reason: "out_of_reach" };
    return lit || fixtureAffordances(world, state, id).includes(GLOWING)
      ? { found: true, target: { kind: "fixture", id, roomId } }
      : { found: false, reason: "too_dark" };
  }

  return { found: false, reason: "unknown" };
}

// The labels a rule's { tag } matcher is compared against:
// an item's fixed tags, or a fixture's CURRENT affordances.
export function tagsOf(world: World, state: GameState, target: Target): string[] {
  return target.kind === "item"
    ? world.items[target.id]!.tags
    : fixtureAffordances(world, state, target.id);
}