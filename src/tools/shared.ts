import type { World } from "../game/world.js";
import type { GameState } from "../game/state.js";
import type { Rule } from "../game/schemas.js";
import { nameOf, resolveTarget, type Target } from "../game/target.js";
import { checkRequirements } from "../game/requirements.js";
import { applyEffects } from "../game/effects.js";
import { fail, ok, type ToolOutcome } from "./types.js";

// Resolve a target_id, or produce the right error outcome for a tool to return.
export function requireTarget(
  world: World, state: GameState, targetId: string,
): { target: Target } | { failure: ToolOutcome } {
  const lookup = resolveTarget(world, state, targetId);
  if (lookup.found) return { target: lookup.target };

  if (lookup.reason === "unknown") return { failure: fail("UNKNOWN_TARGET", `Nothing with id "${targetId}" exists.`) };
  if (lookup.reason === "too_dark") return { failure: fail("TOO_DARK", "It is too dark to see that.") };
  return { failure: fail("NOT_HERE", `${nameOf(world, targetId)} is not within reach.`) };

}

// The second half of every rule-driven tool: no rule → no effect; otherwise check, then change.
export function runRule(
  world: World, state: GameState, rule: Rule | null, details: Record<string, unknown>,
): ToolOutcome {
  if (!rule) return ok({ effect: "none", ...details });

  const failed = checkRequirements(world, state, rule.requires);
  if (failed) return failed;

  const changes = applyEffects(world, state, rule.effects);
  return ok({ rule: rule.id, ...details, ...(rule.message ? { message: rule.message } : {}), changes });
}