import type { World } from "../../game/world.js";
import { fixtureAffordances, type GameState } from "../../game/state.js";
import { defineTool, fail, ok, type ToolOutcome } from "../types.js";
import { z } from "zod";
import { resolveTarget, nameOf } from "../../game/target.js";

export const ExamineInputSchema = z.object({ target_id: z.string() }).strict();
export type ExamineInput = z.infer<typeof ExamineInputSchema>;


// use examine to return details of either a fixture or an item that is available in gamestate
export function examine(world: World, state: GameState, { target_id }: ExamineInput): ToolOutcome {
    const lookup = resolveTarget(world, state, target_id);
    if (!lookup.found) {
        return lookup.reason === "unknown"
      ? fail("UNKNOWN_TARGET", `Nothing with id "${target_id}" exists.`)
      : fail("NOT_HERE", `${nameOf(world, target_id)} is not within reach.`);
    }

    const target = lookup.target;
      
    if (target.kind === "item") {
      const item = world.items[target.id]!;
      return ok({
        kind: "item",
        id: item.id,
        name: item.name,
        description: item.description,
        state: state.itemStates[item.id],
        carried: target.carried,
      });
    }
    const { fixture } = world.fixtures[target.id]!;

    return ok({
      kind: "fixture",
      id: fixture.id,
      name: fixture.name,
      description: fixture.description,
      affordances: fixtureAffordances(world, state, fixture.id),
    });
}


export const examineTool = defineTool({
  definition: {
    name: "examine",
    description:
      "Look closely at one item or fixture within reach (carried, on the floor here, or part of this room) " +
      "to get its full description and current condition. " +
      "Use this when the player examines, inspects, studies, reads or looks closely at a specific thing. " +
      "Not needed for a general look around: the game state already describes the room.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        target_id: { type: "string", description: 'Id of the item or fixture, as shown in the game state, e.g. "torch" or "iron_gate".' },
      },
      required: ["target_id"],
      additionalProperties: false,
    },
  },
  inputSchema: ExamineInputSchema,
  handler: examine,
});