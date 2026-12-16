// move the 'what can be seen' logic into the game state layer,
// so that claude effectively narrates.
// consider - moving into a new room
// or if the player is in total darkness
import type { World } from "./world.js";
import { fixtureAffordances, isFlagSet, type GameState } from "./state.js";
import type { Direction } from "./schemas.js";

// constants, names engine relies on to determine darkness status
export const LIGHT_SOURCE_TAG = "light_source"; // item tag
export const LIT = "lit"; // item state key, e.g. { lit: true } on lit torch
export const GLOWING = "glowing"; // fixture affordance, e.g. glowing brazier lights the room.


export interface SeenItem { id: string; name: string; state: Record<string, boolean> }
export interface SeenFixture { id: string; name: string; affordances: string[] }
export interface SeenExit { direction: Direction; blocked: boolean }

export interface RoomView {
  id: string;
  name: string;
  lit: boolean;
  description: string;
  exits: SeenExit[];
  fixtures: SeenFixture[];
  items: SeenItem[];
}

// A room is lit if it isn't dark, the player carries a lit light source, or a fixture in it is lit.
export function isRoomLit(world: World, state: GameState): boolean {
  const room = world.rooms[state.player.roomId]!;
  if (!room.dark) return true;

  const carryingLight = state.player.inventory.some(
    (id) => world.items[id]!.tags.includes(LIGHT_SOURCE_TAG) && state.itemStates[id]?.[LIT] === true,
  );
  if (carryingLight) return true;

  return room.fixtures.some((f) => fixtureAffordances(world, state, f.id).includes(LIT));
}



function seeItem(world: World, state: GameState, id: string): SeenItem {
  return { id, name: world.items[id]!.name, state: { ...state.itemStates[id] } };
}

// Everything the player can perceive about the room they're in, as plain data.
export function perceiveRoom(world: World, state: GameState): RoomView {
  const room = world.rooms[state.player.roomId]!;

  const lit = isRoomLit(world, state) // state of room & inventory alongside world data for 'dark' status to determine darkness
  const visible = (fixtureId: string) => lit || fixtureAffordances(world, state, fixtureId).includes(GLOWING);

  return {
    id: room.id,
    name: room.name,
    lit: lit,
    description: lit ? room.description: "It is pitch dark. You can feel the walls and the draught of the exits, but see nothing.",
    exits: Object.entries(room.exits).map(([direction, exit]) => ({
      direction: direction as Direction, // keys were validated against DirectionSchema at load
      // use flags to determine if an exit is blocked, e.g. a locked door that requires a key
      blocked: exit!.requiresFlag !== undefined && !isFlagSet(state, exit!.requiresFlag),
    })),
    fixtures: room.fixtures
      .filter((f) => visible(f.id))
      .map((f) => ({ id: f.id, name: f.name, affordances: [...fixtureAffordances(world, state, f.id)] })),
    items: lit ? state.rooms[room.id]!.items.map((id) => seeItem(world, state, id)) : [],

  };
}

export function perceiveInventory(world: World, state: GameState): SeenItem[] {
  return state.player.inventory.map((id) => seeItem(world, state, id));
}

