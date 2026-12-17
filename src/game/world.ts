import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { ItemsFileSchema, RoomsFileSchema, RulesFileSchema, type Fixture, type Rule, type Item, type Room } from "./schemas.js";
import { LIGHT_SOURCE_TAG, LIT } from "./perception.js";


// EVERY ID MUST BE UNIQUE: any item, room or fixture CANNOT share an ID - as this is how interaction is determined
function checkGlobalIds(items: Item[], rooms: Room[]): void {
  const owners = new Map<string, string>(); // id → description of what uses it

  // construct a hashmap
  const claim = (id: string, owner: string) => {
    const existing = owners.get(id);
    if (existing) throw new WorldError(`Id "${id}" is used by ${existing} and by ${owner}`);
    owners.set(id, owner);
  };

  for (const item of items) claim(item.id, "an item");
  for (const room of rooms) {
    claim(room.id, "a room");
    for (const fixture of room.fixtures) claim(fixture.id, `a fixture in room "${room.id}"`);
  }
}






export interface World {
    items: Record<string, Item>;
    rooms: Record<string, Room>;
    fixtures: Record<string, { roomId: string; fixture: Fixture}>;      // fixtures map fixture ID to the room its in, description, and affordances
    rules: Rule[];      // all the rules in the world
    startRoomId: string;
}

export class WorldError extends Error { }


// Uses Zod to determine if input schemas, rooms/items matches the strict definitions in schemas.ts
// If no, throw an error and the game refuses to start.
function parseOrThrow<T>(schema: z.ZodType<T>, raw: unknown, label: string): T {
    const result = schema.safeParse(raw);
    if (!result.success) {
        throw new WorldError(`${label} is invalid:\n${z.prettifyError(result.error)}`);
    }
    return result.data;
}

// Ensures all indexes have a unique identifier. 
function indexById<T extends { id: string }>(list: T[], label: string): Record<string, T> {
    const byId: Record<string, T> = {};
    for (const entry of list) {
        if (byId[entry.id]) throw new WorldError(`Duplicate ${label} id: "${entry.id}"`);
        byId[entry.id] = entry;
    }
    return byId;
}

// validate every ID in a rule exists and is right kind
function checkRuleReferences(rules: Rule[], items: World["items"], rooms: World["rooms"], fixtures: World["fixtures"]): void {
  const isItem = (id: string) => Object.hasOwn(items, id);
  const isFixture = (id: string) => Object.hasOwn(fixtures, id);
  
  // Known tags and affordances:
  // Item tags never change, so the full set is known up front.
  const itemTags = new Set(Object.values(items).flatMap((item) => item.tags));


  
  // A fixture's possible affordances = its starting ones + any a rule can add.
  const fixtureAffordances = new Map<string, Set<string>>();
  for (const [id, { fixture }] of Object.entries(fixtures)) {
    fixtureAffordances.set(id, new Set(fixture.affordances));
  }
  for (const rule of rules) {
    for (const effect of rule.effects) {
      if (effect.type === "add_affordance") fixtureAffordances.get(effect.fixtureId)?.add(effect.affordance);
    }
  }
  const anyAffordance = new Set([...fixtureAffordances.values()].flatMap((set) => [...set]));
  
  // separate hidden items and placed items into different buckets
  const startsPlaced = new Set(Object.values(rooms).flatMap((room) => room.items));
  const placedByRule = new Set<string>();

  for (const rule of rules) {
    const where = (part: string) => `Rule "${rule.id}" ${part}`;

    const needItem = (id: string, part: string) => {
      if (!isItem(id)) throw new WorldError(`${where(part)} refers to unknown item "${id}"`);
    };
    const needFixture = (id: string, part: string) => {
      if (!isFixture(id)) throw new WorldError(`${where(part)} refers to unknown fixture "${id}"`);
    };
    const needStateKey = (itemId: string, key: string, part: string) => {
      needItem(itemId, part);
      if (!Object.hasOwn(items[itemId]!.state ?? {}, key)) {
        throw new WorldError(`${where(part)} uses state "${key}", which item "${itemId}" doesn't have`);
      }
    };
    const needAffordance = (fixtureId: string, affordance: string, part: string) => {
      needFixture(fixtureId, part);
      if (!fixtureAffordances.get(fixtureId)!.has(affordance)) {
        throw new WorldError(`${where(part)} uses affordance "${affordance}", which fixture "${fixtureId}" can never have`);
      }
    };



    const { target } = rule.match;
    if ("item" in rule.match) {
      const { item } = rule.match;
      if ("id" in item) needItem(item.id, "match.item");
      if ("tag" in item && !itemTags.has(item.tag)) {
        throw new WorldError(`${where("match.item")} uses tag "${item.tag}", which no item has`);
      }
    }
    // eitherWay swaps item and target, so the target must be something you could hold.
    if ("item" in rule.match && rule.match.eitherWay && "id" in target && !isItem(target.id)) {
      throw new WorldError(`${where("match")} uses eitherWay, but its target "${target.id}" is not an item`);
    }
    if ("id" in target && !isItem(target.id) && !isFixture(target.id)) {
      throw new WorldError(`${where("match.target")} refers to unknown item or fixture "${target.id}"`);
    }
    if ("tag" in target && !itemTags.has(target.tag) && !anyAffordance.has(target.tag)) {
      throw new WorldError(`${where("match.target")} uses tag "${target.tag}", which no item or fixture has`);
    }

    for (const req of rule.requires) {
      switch (req.type) {
        case "has_item":           needItem(req.itemId, "requires"); break;
        case "item_state":         needStateKey(req.itemId, req.key, "requires"); break;
        case "fixture_affordance": needAffordance(req.fixtureId, req.affordance, "requires"); break;
        case "has_tag":
          if (!itemTags.has(req.tag)) throw new WorldError(`${where("requires")} uses tag "${req.tag}", which no item has`);
          break;
      }
    }

    for (const effect of rule.effects) {
      switch (effect.type) {
        case "set_item_state":     needStateKey(effect.itemId, effect.key, "effects"); break;
        case "add_affordance":     needFixture(effect.fixtureId, "effects"); break;
        case "remove_affordance":  needAffordance(effect.fixtureId, effect.affordance, "effects"); break;
        case "set_flag":           break;
        // validate that hidden items are hidden
        case "place_item":
          needItem(effect.itemId, "effects");
          if (!Object.hasOwn(rooms, effect.roomId)) {
            throw new WorldError(`${where("effects")} places an item in unknown room "${effect.roomId}"`);
          }
          if (startsPlaced.has(effect.itemId)) {
            throw new WorldError(`${where("effects")} places "${effect.itemId}", which already starts in a room`);
          }
          placedByRule.add(effect.itemId);
          break;
        case "consume_item":
          needItem(effect.itemId, "effects");
          break;
        case "give_item":
          needItem(effect.itemId, "effects");
          if (startsPlaced.has(effect.itemId)) {
            throw new WorldError(`${where("effects")} gives "${effect.itemId}", which already starts in a room`);
          }
          placedByRule.add(effect.itemId); // a given item counts as reachable
          break;
      }


    // Every give_item must follow a consume_item of an item the player is SURE to be carrying,
    // so there is always a free slot. Sure to be carried: anything in a has_item requirement,
    // plus match.item for one-way rules (use_item checks it's carried). Not for eitherWay rules:
    // swapped, match.item is the TARGET, which may be lying on the floor.
    const surelyCarried = new Set<string>();
    for (const req of rule.requires) if (req.type === "has_item") surelyCarried.add(req.itemId);
    if ("item" in rule.match && !rule.match.eitherWay && "id" in rule.match.item) {
      surelyCarried.add(rule.match.item.id);
    }

    let freedSlots = 0;
    for (const effect of rule.effects) {
      if (effect.type === "consume_item" && surelyCarried.has(effect.itemId)) freedSlots += 1;
      if (effect.type === "give_item") {
        if (freedSlots === 0) {
          throw new WorldError(
            `${where("effects")} gives "${effect.itemId}" without first consuming an item the player is sure to be carrying`,
          );
        }
        freedSlots -= 1;
      }
    }
      
    }
  }

        // Every item must be reachable: either it starts in a room, or some rule places it.
        // only knows what the rules place AFTER full validation of rules, so place after rule loop
  for (const id of Object.keys(items)) {
    if (!startsPlaced.has(id) && !placedByRule.has(id)) {
      throw new WorldError(`Item "${id}" starts nowhere, and no rule places it`);
    }
  }
}


export function buildWorld(rawItems: unknown, rawRooms: unknown, rawRukles: unknown = { rules: []}): World {        // rules default to empty, so existing tests dont break
    // 1. Shape: does each file match its schema?
    const itemsFile = parseOrThrow(ItemsFileSchema, rawItems, "items.json");
    const roomsFile = parseOrThrow(RoomsFileSchema, rawRooms, "rooms.json");
    const rulesFile = parseOrThrow(RulesFileSchema, rawRukles, "rules.json");

    // 2. Uniqueness: no two things share an id
    checkGlobalIds(itemsFile.items, roomsFile.rooms);
    const items = indexById(itemsFile.items, "item");
    const rooms = indexById(roomsFile.rooms, "room");
    indexById(rulesFile.rules, "rule")      // checked for duplicates

    // Checked every global ID is unique - so can index our fixtures
    const fixtures: World["fixtures"] = {};
    for (const room of roomsFile.rooms) {
        for (const fixture of room.fixtures) {
            fixtures[fixture.id] = { roomId: room.id, fixture }
        }
    }


    // 3. References: every id that points somewhere points at something real
    if (!rooms[roomsFile.start]) {
        throw new WorldError(`Start room "${roomsFile.start}" does not exist`);
    }
    checkRuleReferences(rulesFile.rules, items, rooms, fixtures)

    // Enforce that each item can only exist in one room.
    // E.g. item with id "cellar_key" can't be both in the cellar and the hall.
    const placedIn: Record<string, string> = {};
    for (const room of roomsFile.rooms) {
        for (const itemId of room.items) {
            if (!items[itemId]) {
                throw new WorldError(`Room "${room.id}" contains unknown item "${itemId}"`);
            }
            if (placedIn[itemId]) {
                throw new WorldError(`Item "${itemId}" is in both "${placedIn[itemId]}" and "${room.id}"`);
            }
            placedIn[itemId] = room.id;
        }

        for (const [direction, exit] of Object.entries(room.exits)) {
            if (exit && !rooms[exit.to]) {
                throw new WorldError(`Room "${room.id}" exit ${direction} leads to unknown room "${exit.to}"`);
            }
        }
    }
    
    // ensure every item with the light source tag has a lit state
    // e.g. - a lamp hat is a light source should be lit
    for (const item of itemsFile.items) {
    if (item.tags.includes(LIGHT_SOURCE_TAG) && !Object.hasOwn(item.state ?? {}, LIT)) {
      throw new WorldError(`Item "${item.id}" is a ${LIGHT_SOURCE_TAG} but has no "${LIT}" state`);
    }
  }

    return { items, rooms, startRoomId: roomsFile.start, fixtures, rules: rulesFile.rules };
}


// Uses the defined json in ./data/ directory to build a world of rooms and items.
export function loadWorld(dataDir = "data"): World {
    const read = (file: string): unknown =>
        JSON.parse(readFileSync(join(dataDir, file), "utf8"));
    return buildWorld(read("items.json"), read("rooms.json"), read("rules.json"));
}