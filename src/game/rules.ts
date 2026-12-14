import type { World } from "./world.js";
import type { GameState } from "./state.js";
import type { Action, Matcher, Rule } from "./schemas.js";
import { tagsOf, type Target } from "./target.js"

// what the player is acting on the target with- e.g. use an item, or interact generally (pull, push, etc)
export type Means = { item: string } | { action: Action };

// Does one side of a rule match this thing?
function matches(matcher: Matcher, id: string, tags: string[]): boolean {
  return "id" in matcher ? matcher.id === id : tags.includes(matcher.tag);
}

// keep interact/use rules separate - item rules never match interacts
function matchesMeans(world: World, rule: Rule, means: Means): boolean {
  if ("action" in means) return "action" in rule.match && rule.match.action.includes(means.action);
  return "item" in rule.match && matches(rule.match.item, means.item, world.items[means.item]!.tags);
}

// How specific a rule is: one point per exact-id matcher (0, 1 or 2).
function specificity(rule: Rule): number {
  const means = "action" in rule.match ? 1 : "id" in rule.match.item ? 1 : 0;
  return means + ("id" in rule.match.target ? 1 : 0);
}

// The best rule for using itemId on target, or null if none applies.
// Precondition: itemId is a real item (use_item checks this first).
export function findRule(world: World, state: GameState, means: Means, target: Target): Rule | null {
  const targetTags = tagsOf(world, state, target);

  let best: Rule | null = null;
  for (const rule of world.rules) {
    if (!matchesMeans(world, rule, means)) continue;
    if (!matches(rule.match.target, target.id, targetTags)) continue;
    if (!best || specificity(rule) > specificity(best)) best = rule;
  }
  return best;
}