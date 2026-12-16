import { describe, it, expect } from "vitest";
import { buildWorld, WorldError } from "../src/game/world.js";
import { validItems, validRooms, validRules } from "./fixtures.js";

const build = (rules: unknown) => buildWorld(validItems(), validRooms(), rules);

describe("rules: loading", () => {
  it("loads rules and indexes fixtures with their room", () => {
    const world = build(validRules());
    expect(world.rules.map((r) => r.id)).toEqual(["light_torch", "pry_gate", "push_gate"]);
    expect(world.fixtures.gate?.roomId).toBe("entrance");
  });

  it("treats a missing rules file as no rules", () => {
    expect(buildWorld(validItems(), validRooms()).rules).toEqual([]);
  });
});

describe("rules: shape", () => {
  it("rejects an unknown field", () => {
    const rules = validRules();
    rules.rules[0].priority = 1;
    expect(() => build(rules)).toThrow(WorldError);
  });

  it("rejects a matcher with both id and tag", () => {
    const rules = validRules();
    rules.rules[0].match.target = { id: "torch", tag: "light_source" };
    expect(() => build(rules)).toThrow(WorldError);
  });

  it("rejects an unknown requirement type", () => {
    const rules = validRules();
    rules.rules[0].requires.push({ type: "is_night", failMessage: "x" });
    expect(() => build(rules)).toThrow(WorldError);
  });

  it("rejects a rule with no effects and no message", () => {
    const rules = validRules();
    rules.rules[0].effects = [];
    delete rules.rules[0].message;
    expect(() => build(rules)).toThrow(/needs a hint message/);
  });

  it("accepts a hint rule: no effects, just a message", () => {
    const rules = validRules();
    rules.rules[0].effects = [];
    expect(() => build(rules)).not.toThrow();
  });

  it("rejects duplicate rule ids", () => {
    const rules = validRules();
    rules.rules[1].id = "light_torch";
    expect(() => build(rules)).toThrow(/Duplicate rule id/);
  });
});

describe("rules: references", () => {
  it("rejects an unknown item in match.item", () => {
    const rules = validRules();
    rules.rules[1].match.item = { id: "crowbar" };
    expect(() => build(rules)).toThrow(/match.item refers to unknown item "crowbar"/);
  });

  it("rejects a fixture used as match.item (you can't hold a fixture)", () => {
    const rules = validRules();
    rules.rules[1].match.item = { id: "gate" };
    expect(() => build(rules)).toThrow(/match.item refers to unknown item "gate"/);
  });

  it("rejects an unknown target", () => {
    const rules = validRules();
    rules.rules[0].match.target = { id: "dragon" };
    expect(() => build(rules)).toThrow(/unknown item or fixture "dragon"/);
  });

  it("rejects a state key the item doesn't have", () => {
    const rules = validRules();
    rules.rules[0].effects[0].key = "lighted";
    expect(() => build(rules)).toThrow(/uses state "lighted", which item "torch" doesn't have/);
  });

  it("rejects an affordance effect on an unknown fixture", () => {
    const rules = validRules();
    rules.rules[1].effects[0].fixtureId = "door";
    expect(() => build(rules)).toThrow(/effects refers to unknown fixture "door"/);
  });

  it("does not mistake prototype names for real ids", () => {
    const rules = validRules();
    rules.rules[1].match.item = { id: "constructor" };
    expect(() => build(rules)).toThrow(/unknown item "constructor"/);
  });
});

describe("rules: tags and affordances", () => {
  it("rejects a match.item tag no item has", () => {
    const rules = validRules();
    rules.rules[0].match.item = { tag: "ignition_sorce" };
    expect(() => build(rules)).toThrow(/tag "ignition_sorce", which no item has/);
  });

  it("rejects a match.target tag nothing has", () => {
    const rules = validRules();
    rules.rules[0].match.target = { tag: "slimy" };
    expect(() => build(rules)).toThrow(/tag "slimy", which no item or fixture has/);
  });

  it("accepts a match.target tag that is a fixture affordance", () => {
    const rules = validRules();
    rules.rules[1].match.target = { tag: "locked" };
    expect(() => build(rules)).not.toThrow();
  });

  it("rejects a has_tag requirement no item could satisfy", () => {
    const rules = validRules();
    rules.rules[0].requires.push({ type: "has_tag", tag: "magic", failMessage: "x" });
    expect(() => build(rules)).toThrow(/tag "magic", which no item has/);
  });

  it("rejects an affordance the fixture can never have", () => {
    const rules = validRules();
    rules.rules[1].requires[0].affordance = "lockd";
    expect(() => build(rules)).toThrow(/affordance "lockd", which fixture "gate" can never have/);
  });

  it("accepts an affordance another rule adds", () => {
    const rules = validRules();
    rules.rules.push({
      id: "jam_gate",
      match: { item: { id: "lighter" }, target: { id: "gate" } },
      requires: [],
      effects: [{ type: "add_affordance", fixtureId: "gate", affordance: "jammed" }],
    });
    rules.rules[1].requires.push({
      type: "fixture_affordance", fixtureId: "gate", affordance: "jammed", present: false, failMessage: "Jammed.",
    });
    expect(() => build(rules)).not.toThrow();
  });
});
describe("rules: action matches", () => {
  it("rejects a match with both an item and an action", () => {
    const rules = validRules();
    rules.rules[2].match.item = { id: "torch" };
    expect(() => build(rules)).toThrow(WorldError);
  });

  it("rejects an action not in the list", () => {
    const rules = validRules();
    rules.rules[2].match.action = "lick";
    expect(() => build(rules)).toThrow(WorldError);
  });
});

import { hiddenCoin, revealCoinRule} from "./fixtures.js";

// Items and rules WITH the hidden coin and the rule that reveals it.
function withCoin() {
  const items = validItems();
  items.items.push(hiddenCoin());
  const rules = validRules();
  const reveal = revealCoinRule();
  rules.rules.push(reveal);
  return { items, rules, reveal };
}

describe("rules: place_item", () => {
  it("accepts a hidden item that a rule places", () => {
    const { items, rules } = withCoin();
    expect(() => buildWorld(items, validRooms(), rules)).not.toThrow();
  });

  it("rejects placing an item that already starts in a room", () => {
    const { items, rules, reveal } = withCoin();
    reveal.effects[0].itemId = "torch";
    expect(() => buildWorld(items, validRooms(), rules)).toThrow(/places "torch", which already starts in a room/);
  });

  it("rejects placing into an unknown room", () => {
    const { items, rules, reveal } = withCoin();
    reveal.effects[0].roomId = "attic";
    expect(() => buildWorld(items, validRooms(), rules)).toThrow(/unknown room "attic"/);
  });

  it("rejects a hidden item that no rule places", () => {
    const items = validItems();
    items.items.push(hiddenCoin());
    expect(() => buildWorld(items, validRooms(), validRules())).toThrow(/Item "coin" starts nowhere, and no rule places it/);
  });
});


describe("rules: action lists", () => {
  it("normalises a single action to a list", () => {
    const world = build(validRules());
    const push = world.rules.find((r) => r.id === "push_gate")!;
    expect(push.match).toMatchObject({ action: ["push"] });
  });

  it("accepts a list of actions", () => {
    const rules = validRules();
    rules.rules[2].match.action = ["push", "pull", "open"];
    expect(() => build(rules)).not.toThrow();
  });

  it("rejects an empty list", () => {
    const rules = validRules();
    rules.rules[2].match.action = [];
    expect(() => build(rules)).toThrow(WorldError);
  });

  it("rejects a list containing an unknown action", () => {
    const rules = validRules();
    rules.rules[2].match.action = ["push", "lick"];
    expect(() => build(rules)).toThrow(WorldError);
  });
});