import type { World } from "./world.js";
import type { GameState } from "./state.js";
import type { Matcher, Rule } from "./schemas.js";
import { tagsOf, type Target } from "./target.js"

// Does one side of a rule match this thing?
function matches(matcher: Matcher, id: string, tags: string[]): boolean {
  return "id" in matcher ? matcher.id === id : tags.includes(matcher.tag);
}

// How specific a rule is: one point per exact-id matcher (0, 1 or 2).
function specificity(rule: Rule): number {
  return ("id" in rule.match.item ? 1 : 0) + ("id" in rule.match.target ? 1 : 0);
}

// The best rule for using itemId on target, or null if none applies.
// Precondition: itemId is a real item (use_item checks this first).
export function findRule(world: World, state: GameState, itemId: string, target: Target): Rule | null {
  const itemTags = world.items[itemId]!.tags;
  const targetTags = tagsOf(world, state, target);

  let best: Rule | null = null;
  for (const rule of world.rules) {
    if (!matches(rule.match.item, itemId, itemTags)) continue;
    if (!matches(rule.match.target, target.id, targetTags)) continue;

    // Strictly greater: on a tie, the earlier rule (file order) is kept.
    if (!best || specificity(rule) > specificity(best)) best = rule;
  }
  return best;
}