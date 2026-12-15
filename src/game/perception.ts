// move the 'what can be seen' logic into the game state layer,
// so that claude effectively narrates.
// consider - moving into a new room
// or if the player is in total darkness
import type { World } from "./world.js";
import { fixtureAffordances, isFlagSet, type GameState } from "./state.js";
import type { Direction } from "./schemas.js";

export interface SeenItem { id: string; name: string; state: Record<string, boolean> }
export interface SeenFixture { id: string; name: string; affordances: string[] }
export interface SeenExit { direction: Direction; blocked: boolean }

export interface RoomView {
  id: string;
  name: string;
  description: string;
  exits: SeenExit[];
  fixtures: SeenFixture[];
  items: SeenItem[];
}

function seeItem(world: World, state: GameState, id: string): SeenItem {
  return { id, name: world.items[id]!.name, state: { ...state.itemStates[id] } };
}

// Everything the player can perceive about the room they're in, as plain data.
export function perceiveRoom(world: World, state: GameState): RoomView {
  const room = world.rooms[state.player.roomId]!;
  return {
    id: room.id,
    name: room.name,
    description: room.description,
    exits: Object.entries(room.exits).map(([direction, exit]) => ({
      direction: direction as Direction, // keys were validated against DirectionSchema at load
      // use flags to determine if an exit is blocked, e.g. a locked door that requires a key
      blocked: exit!.requiresFlag !== undefined && !isFlagSet(state, exit!.requiresFlag),
    })),
    fixtures: room.fixtures.map((f) => ({
      id: f.id,
      name: f.name,
      affordances: [...fixtureAffordances(world, state, f.id)],
    })),
    items: state.rooms[room.id]!.items.map((id) => seeItem(world, state, id)),
  };
}

export function perceiveInventory(world: World, state: GameState): SeenItem[] {
  return state.player.inventory.map((id) => seeItem(world, state, id));
}

