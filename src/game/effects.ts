import type { World } from "./world.js";
import type { GameState } from "./state.js";
import type { Effect } from "./schemas.js";
import { findItem } from "./state.js";

// Apply one effect. Returns a perceivable description of the change, or null if it's internal.
// The ! assertions are safe: every id here was checked by buildWorld at load time.
function applyEffect(world: World, state: GameState, effect: Effect): string | null {
  switch (effect.type) {
    case "set_item_state": {
      const itemState = state.itemStates[effect.itemId]!;
      if (itemState[effect.key] === effect.value) return null; // already so: nothing changed
      itemState[effect.key] = effect.value;
      const name = world.items[effect.itemId]!.name;
      return `${name} is now ${effect.value ? effect.key : `not ${effect.key}`}`;
    }

    case "set_flag":
      state.flags[effect.flag] = effect.value;
      return null; // flags are mechanics, never shown to Claude

    case "add_affordance": {
      const fixtures = fixturesInRoomOf(world, state, effect.fixtureId);
      const current = fixtures[effect.fixtureId] ?? [];
      if (current.includes(effect.affordance)) return null; // already there: nothing changed
      fixtures[effect.fixtureId] = [...current, effect.affordance];
      return `${world.fixtures[effect.fixtureId]!.fixture.name} is now ${effect.affordance}`;
    }

    case "remove_affordance": {
      const fixtures = fixturesInRoomOf(world, state, effect.fixtureId);
      const current = fixtures[effect.fixtureId] ?? [];
      if (!current.includes(effect.affordance)) return null; // already gone: nothing changed
      fixtures[effect.fixtureId] = current.filter((a) => a !== effect.affordance);
      return `${world.fixtures[effect.fixtureId]!.fixture.name} is no longer ${effect.affordance}`;
    }

    case "place_item": {
      if (state.consumed.includes(effect.itemId)) return null; // used up: never comes back
      if (findItem(state, effect.itemId)) return null; // already somewhere: nothing changes
      const room = state.rooms[effect.roomId]!;
      room.items = [...room.items, effect.itemId];
      return `${effect.itemId} (${world.items[effect.itemId]!.name} is now on the floor of ${world.rooms[effect.roomId]!.name})`;
    }
    case "consume_item": {      // remove an item from the game, place it in consumed. Works whether item is carried or on the floor of a room
      if (state.consumed.includes(effect.itemId)) return null;
      const location = findItem(state, effect.itemId);
      if (location?.where === "inventory") {
        state.player.inventory = state.player.inventory.filter((id) => id !== effect.itemId);
      } else if (location?.where === "room") {
        const room = state.rooms[location.roomId]!;
        room.items = room.items.filter((id) => id !== effect.itemId);
      }
      state.consumed = [...state.consumed, effect.itemId];
      return location ? `${world.items[effect.itemId]!.name} is used up` : null;
    }

    case "give_item": {
      if (state.consumed.includes(effect.itemId) || findItem(state, effect.itemId)) return null;
      const name = `${effect.itemId} (${world.items[effect.itemId]!.name})`;  // report the item id of the new item for claude

      if (state.player.inventory.length >= state.player.maxSlots) {
        // Safety net: validation should make this impossible, but an effect must never fail.
        const room = state.rooms[state.player.roomId]!;
        room.items = [...room.items, effect.itemId];
        return `${name} is now on the floor of ${world.rooms[state.player.roomId]!.name}, because the pack is full`;
      }

      state.player.inventory = [...state.player.inventory, effect.itemId];
      return `${name} is now in the inventory`; 
    }
  }
}

// The state record holding a fixture's affordances (in the room the fixture belongs to).
function fixturesInRoomOf(world: World, state: GameState, fixtureId: string): Record<string, string[]> {
  return state.rooms[world.fixtures[fixtureId]!.roomId]!.fixtures;
}

// Apply effects in order. Returns the perceivable changes, for the tool result.
export function applyEffects(world: World, state: GameState, effects: Effect[]): string[] {
  const changes: string[] = [];
  for (const effect of effects) {
    const change = applyEffect(world, state, effect);
    if (change) changes.push(change);
  }
  return changes;
}