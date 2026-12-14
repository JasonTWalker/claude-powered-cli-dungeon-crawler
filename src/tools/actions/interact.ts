import { z } from "zod";
import type { World } from "../../game/world.js";
import type { GameState } from "../../game/state.js";
import { ActionSchema } from "../../game/schemas.js";
import { nameOf } from "../../game/target.js";
import { findRule } from "../../game/rules.js";
import { requireTarget, runRule } from "../shared.js";
import { defineTool, type ToolOutcome } from "../types.js";


export const InteractInputSchema = z.object({ action: ActionSchema, target_id: z.string() }).strict();
export type InteractInput = z.infer<typeof InteractInputSchema>;

export function interact(world: World, state: GameState, { action, target_id }: InteractInput): ToolOutcome {
  const reached = requireTarget(world, state, target_id);
  if ("failure" in reached) return reached.failure;
  const { target } = reached;

  const rule = findRule(world, state, { action }, target);
  return runRule(world, state, rule, { action, target: nameOf(world, target.id) });
}

export const interactTool = defineTool({
  definition: {
    name: "interact",
    description:
      "Do something to an item or fixture within reach using only the player's hands or body, with no item: " +
      "push, pull, open, close, turn, climb, search or break. " +
      "Use this for actions like shoving a door, pulling a lever, opening a chest, climbing a wall or searching a pile of rags. " +
      "Map the player's wording to the closest action (e.g. 'shove' means push, 'rummage through' means search). " +
      "If they use a carried item on the target, use use_item instead. " +
      "Call it even if the attempt seems unlikely to work: the game decides what happens.",
    strict: true,
    input_schema: {
      type: "object",   // strict input schema on zed definition of action enums "pull", "push" etc
      properties: {
        action: { type: "string", enum: [...ActionSchema.options], description: "The closest matching action." },
        target_id: { type: "string", description: 'Id of the item or fixture, as shown in the game state, e.g. "iron_gate".' },
      },
      required: ["action", "target_id"],
      additionalProperties: false,
    },
  },
  inputSchema: InteractInputSchema,
  handler: interact,
});