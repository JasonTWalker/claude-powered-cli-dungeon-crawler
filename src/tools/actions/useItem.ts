import { z } from "zod";
import type { World } from "../../game/world.js";
import type { GameState } from "../../game/state.js";
import { resolveTarget } from "../../game/target.js";
import { findRule } from "../../game/rules.js";
import { checkRequirements } from "../../game/requirements.js";
import { applyEffects } from "../../game/effects.js";
import { defineTool, fail, ok, type ToolOutcome } from "../types.js";

export const UseItemInputSchema = z.object({ item_id: z.string(), target_id: z.string() }).strict();
export type UseItemInput = z.infer<typeof UseItemInputSchema>;

// Display name of an item or fixture. Only call with an id that is known to exist.
function nameOf(world: World, id: string): string {
  return Object.hasOwn(world.items, id) ? world.items[id]!.name : world.fixtures[id]!.fixture.name;
}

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
  const lookup = resolveTarget(world, state, target_id);
  if (!lookup.found) {
    return lookup.reason === "unknown"
      ? fail("UNKNOWN_TARGET", `Nothing with id "${target_id}" exists.`)
      : fail("NOT_HERE", `${nameOf(world, target_id)} is not within reach.`);
  }
  const target = lookup.target;
  const targetName = nameOf(world, target.id);

  // ── 3. Which rule is this about? ──
  const rule = findRule(world, state, item_id, target);
  if (!rule) {
    return ok({ effect: "none", item: item.name, target: targetName });
  }

  // ── 4. Can it happen now? (check) ──
  const failed = checkRequirements(world, state, rule.requires);
  if (failed) return failed;

  // ── 5. Make it happen (change) ──
  const changes = applyEffects(world, state, rule.effects);
  return ok({
    rule: rule.id,
    item: item.name,
    target: targetName,
    ...(rule.message ? { message: rule.message } : {}),
    changes,
  });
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