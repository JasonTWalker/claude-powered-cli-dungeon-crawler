// Generates a snapshot of the game state to provide to Claude in <game_state> xml tags
import type { World } from "../game/world.js";
import type { GameState } from "../game/state.js";
import { perceiveInventory, perceiveRoom, type SeenItem } from "../game/perception.js";

function formatItem(item: SeenItem): string {
  const flags = Object.entries(item.state).map(([key, value]) => `${key}: ${value}`).join(", ");
  return `${item.id} (${item.name}${flags ? `, ${flags}` : ""})`;
}

const list = (parts: string[]) => parts.join(", ") || "none";

export function buildSnapshot(world: World, state: GameState): string {
  const room = perceiveRoom(world, state);
  const carrying = perceiveInventory(world, state);

  return [
    "<game_state>",
    `Room: ${room.name}${room.lit ? "" : " (dark)"}. ${room.description}`,
    `Exits: ${list(room.exits.map((e) => (e.blocked ? `${e.direction} (blocked)` : e.direction)))}`,
    `Fixtures: ${list(room.fixtures.map((f) => `${f.id} (${f.name}${f.affordances.length ? `, ${f.affordances.join(", ")}` : ""})`))}`,
    `On the floor: ${list(room.items.map(formatItem))}`,
    `Carrying: ${list(carrying.map(formatItem))}`,
    "</game_state>",
  ].join("\n");
}