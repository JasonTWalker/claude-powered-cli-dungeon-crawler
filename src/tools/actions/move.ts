import { z } from "zod";
import type { World } from "../../game/world.js";
import { isFlagSet, type GameState } from "../../game/state.js";
import { DirectionSchema } from "../../game/schemas.js";
import { perceiveRoom } from "../../game/perception.js";
import { defineTool, fail, ok, type ToolOutcome } from "../types.js";

export const MoveInputSchema = z.object({ direction: DirectionSchema }).strict();
export type MoveInput = z.infer<typeof MoveInputSchema>;

export function move(world: World, state: GameState, { direction }: MoveInput): ToolOutcome {
  // ── Check ──
  const from = world.rooms[state.player.roomId]!;
  const exit = from.exits[direction];
  if (!exit) {          // exit in such direction from room doesn't exist
    return fail("NO_EXIT", `There is no way ${direction} from ${from.name}.`);
  }
  if (exit.requiresFlag && !isFlagSet(state, exit.requiresFlag)) {      // if exit requires a flag such as gate_open and it doesn't have it:
    return fail("EXIT_BLOCKED", exit.blockedMessage ?? `The way ${direction} is blocked.`); // use the optional blockedMessage from schema if such is defined, otherwise default
  }

  // ── Change ──
  state.player.roomId = exit.to;
  const arrived = state.rooms[exit.to]!;
  const firstVisit = !arrived.visited;
  arrived.visited = true;

  return ok({
    moved: direction,
    from: from.name,
    first_visit: firstVisit,
    arrived: perceiveRoom(world, state), // the NEW room: player.roomId has already changed
  });
}

export const moveTool = defineTool({
  definition: {
    name: "move",
    description:
      "Move the player through an exit of the current room. " +
      "Use this when the player wants to go, walk, head, climb or run in a direction, or through a door or passage. " +
      "Only directions listed under Exits in the game state exist. " +
      "The result describes the room the player arrives in: narrate that room, not the one they left, " +
      "and don't act on anything in the new room until you've seen it in the result.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        direction: {
          type: "string",
          enum: [...DirectionSchema.options],
          description: "One of the exits listed in the game state.",
        },
      },
      required: ["direction"],
      additionalProperties: false,
    },
  },
  inputSchema: MoveInputSchema,
  handler: move,
});