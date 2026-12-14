import { z } from "zod";
import type { World } from "../../game/world.js";
import type { GameState } from "../../game/state.js";
import { findRule } from "../../game/rules.js";
import { defineTool, fail, type ToolOutcome } from "../types.js";
import { requireTarget, runRule } from "../shared.js";
import { nameOf } from "../../game/target.js";

export const UseItemInputSchema = z.object({ item_id: z.string(), target_id: z.string() }).strict();
export type UseItemInput = z.infer<typeof UseItemInputSchema>;


export function useItem(world: World, state: GameState, { item_id, target_id }: UseItemInput): ToolOutcome {
  // ── 1. The item: must exist, and be carried ──
  if (!Object.hasOwn(world.items, item_id)) {
    return fail("UNKNOWN_ITEM", `No item with id "${item_id}" exists.`);
  }
  const item = world.items[item_id]!;
  if (!state.player.inventory.includes(item_id)) {
    return fail("NOT_CARRIED", `${item.name} is not in the inventory.`);
  }

  // ── 2. The target: must exist, and be within reach ──
  const reached = requireTarget(world, state, target_id);
  if ("failure" in reached) return reached.failure;
  const { target } = reached;

  
  // 3–5. Find the rule, check it, apply it
  const rule = findRule(world, state, { item: item_id }, target);
  return runRule(world, state, rule, { item: item.name, target: nameOf(world, target.id) });
}

export const useItemTool = defineTool({
  definition: {
    name: "use_item",
    description:
      "Use an item the player is carrying on a target: another item (carried or on the floor here) or a fixture in this room. " +
      "Use this whenever the player applies one thing to another, e.g. light X with Y, unlock X with Y, burn, cut, pry, hit, pour or rub. " +
      "Call it even if the attempt seems pointless or unlikely to work: the game decides what happens, and you narrate the result. " +
      "Both ids must come from the game state.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        item_id: { type: "string", description: "Id of the carried item being used, e.g. \"lighter\"." },
        target_id: { type: "string", description: "Id of the item or fixture it is used on, e.g. \"torch\" or \"iron_gate\"." },
      },
      required: ["item_id", "target_id"],
      additionalProperties: false,
    },
  },
  inputSchema: UseItemInputSchema,
  handler: useItem,
});