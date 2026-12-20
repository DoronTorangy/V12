import { messageSent } from '#engine/engineEvents'
import { replicateEvent } from './replication'
/**
 * What the simulation tells a player, like "Not enough gold", is a key and some params, never words. The words are
 * the business of the player's screen: the client has English for the engine's keys, and a game's view gives its own
 * (`GameView.hud.messages`) or other words for the engine's. That keeps the engine free of any one language, and lets
 * a game say "build more farms" where the engine only knows about supply.
 *
 * Params that name something are ids (a resource, a unit type, an upgrade), for the screen to find the name of.
 *
 * @beta
 */
export interface Message {
	/** The message's key, which the player's screen has words for (`EngineMessages` for the engine's, a game's own otherwise) */
	key: string
	/** What the words name or count, by param name; ids for what is a resource, a unit type or an upgrade */
	params?: MessageParams
}

/**
 * The values a message's params can hold: a string, a number or a list of strings
 *
 * @beta
 */
export type MessageParams = Record<string, string | number | string[]>

/**
 * A message, or a bare key for one without params. What hooks give as the reason something is called off
 *
 * @beta
 */
export type MessageRef = Message | string

/**
 * Turns a `MessageRef` into a `Message`: a bare key becomes `{ key }`, a message is returned as it is
 *
 * @beta
 */
export const toMessage = (message: MessageRef): Message => (typeof message === 'string' ? { key: message } : message)

/**
 * The messages the engine sends, and their params. The client has words for each of these.
 * A game can send keys of its own as well.
 *
 * @beta
 */
export interface EngineMessages {
	/** Cannot afford something: `resource` is the id of what is short */
	notEnough: { resource: string }
	/** A prefab asked for by a name the game has not (`debug.spawnPrefab`) */
	unknownPrefab: { prefab: string }
	/** The unit types the player still needs to build to make or research something, by id */
	requires: { units: string[] }
	/** A building's or hero's production queue has no room for more */
	queueFull: {}
	/** The player already has the hero being asked for */
	alreadyHaveHero: {}
	/** The player has as many heroes as the rules allow (`RuleSettings.heroes`) */
	tooManyHeroes: {}
	/** Out of supply, and could build more of what provides it. `pool` for one of the game's own (`RuleSettings.supply.pools`) */
	supplyBlocked: { pool?: string }
	/** Out of supply, and at the most anyone can have (`RuleSettings.supply.max`, a pool's `max`) */
	supplyLimit: { pool?: string }
	/** The upgrade being asked for is already being researched */
	alreadyResearching: {}
	/** Research of the upgrade finished; `upgrade` is its id */
	researchDone: { upgrade: string }
	/** `unit` is the id of the hero's type */
	heroLevel: { unit: string; level: number }
	/** The player has lost the game */
	defeated: {}
	/** Another player gave up. `player` is their name */
	surrendered: { player: string }
	/** Every pause of the player's is used */
	noPausesLeft: {}
	/** A structure cannot be placed at that spot */
	cannotBuildThere: {}
	/** The navigation has no room for another building in the way (`RecastNavigationOptions.maxObstacles`) */
	tooManyBuildings: {}
	/** A worker could not find a way to the building site */
	cannotReachSite: {}
	/** A unit could not find a way to where it was sent */
	cannotReach: {}
	/** A worker with something to bring back and nowhere to bring it. `resource` is its id */
	nowhereToReturn: { resource: string }
	/** A worker cannot gather from a resource of that id */
	cannotGather: { resource: string }
	/** A structure cannot be placed on a resource of that id */
	buildOnResource: { resource: string }
	/** The unit's inventory has no free slot */
	inventoryFull: {}
	/** The inventory of the unit it is given to has no free slot */
	theirInventoryFull: {}
	/**
	 * The carrier has as many of the item's group as it may (`ItemDef.group`, `groupLimit`): one pair of boots. `item`
	 * is the item's id, `group` the group's, `limit` how many it may carry
	 */
	groupLimit: { item: string; group: string; limit: number }
	/** The unit it is handed to has as many of the item's group as it may (`groupLimit`'s params) */
	theirGroupLimit: { item: string; group: string; limit: number }
	/** A shop is out of the item */
	outOfStock: {}
	/** Buying needs one of the player's heroes at the shop, with a free slot */
	heroAtShop: {}
	/** Hiring needs one of the player's units at the place that hires */
	unitAtShop: {}
	/** A hero is hired once: the player has it already. `unit` is its type */
	alreadyHired: { unit: string }
	/** No shop is near enough for the buyer */
	noShopNear: {}
	/** No purchase to undo (`undoBuy`): none within the time, the hero away from the shop, the item used */
	nothingToUndo: {}
	/** The thing asked for cannot be done, the engine's word where a handler gave no reason */
	cannotDoThat: {}
	/** The ability or action is not ready yet, such as on cooldown */
	notReady: {}
	/** An item that refills has none of its charges now (`ItemDef.refill`) */
	noCharges: {}
	/** The caster has too little mana */
	notEnoughMana: {}
	/** The caster has too little health to pay what the ability costs */
	notEnoughHealth: {}
	/** The game has no buyback for this hero (`HeroSettings.buybackCost`) */
	noBuyback: {}
	/** The hero was bought back a moment ago, and may be again in so many seconds */
	buybackNotReady: { seconds: number }
	/** The caster is silenced and cannot cast */
	silenced: {}
	/** An ability that rushes or jumps the caster, which a buff keeps from it (`BuffDef.grounded`) */
	grounded: {}
	/** A recast that goes to the unit the cast marked (`AbilityRecast.mark`), while none carries the mark */
	noMark: {}
	/** An ability used on something it is not for */
	cannotTargetThat: {}
	/** An ability used on a friend that does not target friends */
	cannotTargetFriends: {}
	/** An ability used on its caster that does not target itself */
	cannotTargetSelf: {}
	/** An ability used on a flying unit that does not hit the air */
	cannotTargetAir: {}
	/** An ability used on a unit that is not flying but needs a flying target */
	mustTargetAir: {}
	/** An ability used on a unit that is not a hero but needs a hero */
	mustTargetHero: {}
	/** An ability used on a hero that targets anything but heroes (`targets.heroes: false`) */
	cannotTargetHero: {}
	/** An ability used on what is immune to spells */
	targetSpellImmune: {}
	/** Pinged too often: the rest go nowhere for a moment */
	tooManyPings: {}
	/** Said too much too quickly: the rest goes nowhere for a moment */
	tooManyLines: {}
	/** Sent commands faster than the game takes them (a server's rate, `World.commandLimit`): the rest went nowhere */
	tooManyCommands: {}
	/** Resources given to someone who is not an ally */
	notAnAlly: {}
	/** Resources given to an ally, and received from one (see `give`) */
	sent: { amount: number; resource: string; player: string }
	/** Resources arrived from an ally: the `amount` of the `resource` from the `player` by name */
	received: { amount: number; resource: string; player: string }
	/** One resource traded for another at a rate (see `exchange`): `amount` of `resource` went, `received` of `for` came */
	exchanged: { amount: number; resource: string; received: number; for: string }
	/** A field of a definition the game does not let be changed, or a value it does not take (`debug.redefine`) */
	dataRefused: { why: string }
}

/**
 * A message of the engine's own, with its params checked
 *
 * @beta
 */
export const engineMessage = <K extends keyof EngineMessages>(
	key: K,
	// a message whose params may all be left out takes them or not
	...params: {} extends EngineMessages[K] ? [] | [EngineMessages[K]] : [EngineMessages[K]]
): Message => (params.length ? { key, params: params[0] as MessageParams } : { key })

/** A message, to whom it is for */
export const toldMessage = replicateEvent(messageSent, 'message', (message, view) =>
	message.player === view.player
		? { type: 'message', message: message.message, kind: message.kind, ...(message.seconds !== undefined && { seconds: message.seconds }) }
		: undefined
)
