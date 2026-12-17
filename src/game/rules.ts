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

// Does this rule apply to using `means` on `target`? eitherWay item rules also match with the two swapped.
// only validate either way when both targets are items - e.g. using a locked iron gate on a rope doesn't make sense
function applies(world: World, state: GameState, rule: Rule, means: Means, target: Target, targetTags: string[]): boolean {
  if (matchesMeans(world, rule, means) && matches(rule.match.target, target.id, targetTags)) return true;

  if ("item" in means && "item" in rule.match && rule.match.eitherWay && target.kind === "item") {
    const usedTags = world.items[means.item]!.tags;
    return matches(rule.match.item, target.id, targetTags) && matches(rule.match.target, means.item, usedTags);
  }
  return false;
}


// The best rule for using itemId on target, or null if none applies.
// Precondition: itemId is a real item (use_item checks this first).
export function findRule(world: World, state: GameState, means: Means, target: Target): Rule | null {
  const targetTags = tagsOf(world, state, target);

  let best: Rule | null = null;
  for (const rule of world.rules) {
    if (!applies(world, state, rule, means, target, targetTags)) continue;   
    if (!best || specificity(rule) > specificity(best)) best = rule;
  }
  return best;
}