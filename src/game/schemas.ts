import { z } from "zod";    // zod used to define rigid json schemas, game wont compile with failing schema

// define rigid schemas for Id's and Tags
const SNAKE_CASE = /^[a-z][a-z0-9_]*$/;
export const IdSchema = z.string().min(1).regex(SNAKE_CASE, 'ids must be lower snake_case');
export const TagSchema = z.string().min(1).regex(SNAKE_CASE, 'tags must be lower snake_case');




export const DirectionSchema = z.enum(["north", "south", "east", "west"]);

export const ItemSchema = z.object({
    id: IdSchema,
    name: z.string().min(1),
    description: z.string().min(1),
    tags: z.array(TagSchema),
    state: z.record(TagSchema, z.boolean()).optional(),    // not all items require a state, e.g bread can just be eaten
}).strict();        //  rejects unknown keys, names must be typed accuractly - no typos

export const ItemsFileSchema = z.object({   // so invenotry will contain an array of Item objects
    items: z.array(ItemSchema) 
}).strict();

const ExitSchema = z.object({
    to: IdSchema,      // direction the exit leads to
    requiresFlag: TagSchema.optional(),  // not all exits require a condition change, some are just exits
    blockedMessage: z.string().min(1).optional(),  // if the exit is blocked, what message should be displayed to the player
}).strict()
.refine((exit) => !exit.blockedMessage || exit.requiresFlag, {
    message: "blockedMessage only makes sense on an exit with requiresFlag"
});  // if blockedMessage present, ensure a requiresFlag is also present otherwise throw

const FixturesSchema = z.object({
    id: IdSchema,
    name: z.string().min(1),
    description: z.string().min(1),
    affordances: z.array(TagSchema),
}).strict();

export const RoomSchema = z.object({
    id: IdSchema,
    name: z.string().min(1),
    description: z.string().min(1),
    dark: z.boolean(),
    exits: z.partialRecord(DirectionSchema, ExitSchema),    // every key must be a valid direction, but not all rooms have omnidirectional exits
    items: z.array(IdSchema),
    fixtures: z.array(FixturesSchema),
}).strict();

export const RoomsFileSchema = z.object({
    start: IdSchema,
    rooms: z.array(RoomSchema).min(1),
  }).strict();


// match a thing by id OR tag
// e.g. "torch" = id, "ignition_source" = tag
const MatcherSchema = z.union([
    z.object({ id: IdSchema }).strict(),
    z.object({ tag: TagSchema }).strict()
]);

// ensure the failure message has at least one character
// this is how Claude will understand a requirement failure from a ToolOutcome
// so be somewhat descriptive for the narrator
const FailMessage = z.string().min(1); 


export const RequirementSchema = z.discriminatedUnion ("type", [            // as with { type: "has_item "} | { type: "has_tag "} in TypeScript
    z.object({ type: z.literal("has_item"), itemId: IdSchema, failMessage: FailMessage }).strict(),
    z.object({ type: z.literal("has_tag"), tag: TagSchema, failMessage: FailMessage }).strict(),
    z.object({ 
        type: z.literal("item_state"), itemId: IdSchema, key: TagSchema, value: z.boolean(), failMessage: FailMessage 
    }).strict(),
    z.object({
        // gate must be locked or cobweb must be gone
        type: z.literal("fixture_affordance"), fixtureId: IdSchema, affordance: TagSchema, present: z.boolean(), failMessage: FailMessage,
    }).strict(),
]);   


// the outcome of a successful rule application
// e.g. light torch requirements successful, set_item_state "lit" of "torch" to true
export const EffectSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set_item_state"), itemId: IdSchema, key: TagSchema, value: z.boolean() }).strict(),
  z.object({ type: z.literal("set_flag"), flag: TagSchema, value: z.boolean() }).strict(),
  z.object({ type: z.literal("add_affordance"), fixtureId: IdSchema, affordance: TagSchema }).strict(),
  z.object({ type: z.literal("remove_affordance"), fixtureId: IdSchema, affordance: TagSchema }).strict(),
  z.object({ type: z.literal("place_item"), itemId: IdSchema, roomId: IdSchema }).strict(),
  z.object({ type: z.literal("consume_item"), itemId: IdSchema }).strict(),
  z.object({ type: z.literal("give_item"), itemId: IdSchema }).strict(),
]);





export const ActionSchema = z.enum(["push", "pull", "open", "close", "turn", "climb", "search", "break"]);

// One action, or a list of actions that all trigger the same rule.
// Either form is accepted in JSON; after parsing it's ALWAYS an array.
const ActionsSchema = z
  .union([ActionSchema, z.array(ActionSchema).min(1)])
  .transform((value) => (Array.isArray(value) ? value : [value]));


const ItemMatchSchema = z.object({ item: MatcherSchema, target: MatcherSchema, eitherWay: z.boolean().optional() }).strict();   // optional eitherWay flag for combining item rules
const ActionMatchSchema = z.object({ action: ActionsSchema, target: MatcherSchema }).strict();

// how each rule in the rules table is defined
// 
export const RuleSchema = z
  .object({
    id: IdSchema,                                                                               // "light_torch_rule"
    match: z.union([ItemMatchSchema, ActionMatchSchema]),                   // id: "torch", tag: "ignition_source"
    requires: z.array(RequirementSchema),                                                       // Requires { "has_item": "torch"}, { "has_tag": "ignition_source"}
    effects: z.array(EffectSchema),                                                             // Effects { "set_item_state", "torch", "lit": true}
    message: z.string().min(1).optional(), // a fact for Claude to narrate on success           // message: "The torch blazes into flame."
  })
  .strict()
  .refine((rule) => rule.effects.length > 0 || rule.message !== undefined, {
    message: "a rule with no effects needs a hint message or otherwise for Claude to narrate",
  });


// to validate the rules.json file at compile time or with "npm run typecheck"
export const RulesFileSchema = z.object({ rules: z.array(RuleSchema) }).strict();

export type Direction = z.infer<typeof DirectionSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type Room = z.infer<typeof RoomSchema>;
export type Fixture = z.infer<typeof FixturesSchema>
export type Matcher = z.infer<typeof MatcherSchema>;
export type Requirement = z.infer<typeof RequirementSchema>;
export type Effect = z.infer<typeof EffectSchema>;
export type Rule = z.infer<typeof RuleSchema>;
export type Action = z.infer<typeof ActionSchema>;
