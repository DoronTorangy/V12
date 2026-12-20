import { resourcesSpent as resourcesSpentEvent } from '#engine/engineEvents'
import { type Component, StateStore } from './components'
import type { Registry } from './registry'
import type { Cost, ResourceId } from './defs'
import type { PlayerId } from './entity'
import type { World } from './world'

/**
 * What a `Player` is made from: its id, name, team, colour, starting resources and role
 *
 * @beta
 */
export interface PlayerInit {
	/** The player's id, by which units, commands and the world's lists name them */
	id: PlayerId
	/** The name shown for the player on scores, in the lobby and in messages */
	name: string
	/** Players on the same team are allies and share vision */
	team: number
	/** RGB, 0..1 */
	color: [number, number, number]
	/** What the player starts with, by resource id */
	resources?: Purse
	/** Neutral players own things like gold mines. Nobody is hostile towards them */
	neutral?: boolean
	/** The player the creeps belong to: hostile to everyone, and not someone who can win or lose */
	creeps?: boolean
	/**
	 * The race they play (`Rules.races`), or `random` for one drawn as the game starts. The game's first when left
	 * out, in a game with races; none for the neutral players and the creeps
	 */
	race?: string
}

/**
 * A player of a world: team, colour, race, resources, supply, researched upgrades and the state of modules, kept by `world.player(id)`
 *
 * @beta
 */
export class Player {
	/** The player's id, as `PlayerInit.id` */
	readonly id: PlayerId
	/** The name shown for the player, as `PlayerInit.name` */
	readonly name: string
	/** Changed by `world.setTeam`, which the fog and everyone's sight follow */
	team: number
	/** The player's colour as RGB, each 0..1, used to tint their units */
	readonly color: [number, number, number]
	/** Whether this is a neutral player (owner of gold mines and the like); nobody is hostile towards it */
	readonly neutral: boolean
	/** Whether this is the creeps' player: hostile to everyone, and not someone who can win or lose */
	readonly creeps: boolean
	/** The race they play (`raceOf`): changed by `setRace` only. None in a game without races */
	race: string | undefined
	/** What the player has of each resource, by resource id */
	readonly resources: Purse
	/** Supply the player's units and queued units take up now; counted against `supplyCap` */
	supplyUsed = 0
	/** The most supply the player may use, from their buildings that provide it */
	supplyCap = 0
	/** The game's other pools of supply, by name (`RuleSettings.supply.pools`): what is used and the cap of each */
	supplies: Record<string, { used: number; cap: number }> = {}
	/** Has had a building, and with that something to lose */
	established = false
	/** Out of the game */
	defeated = false
	private readonly finished = new Map<string, number>()
	/** Bumped whenever a research finishes. Whatever is worked out from `upgrades` (like the stats of units) can check this to tell whether it still holds */
	upgradesVersion = 0
	/** Upgrades in some production queue right now */
	readonly researching = new Set<string>()
	/** State of game modules and mods for this player, see `state` */
	readonly states = new StateStore()

	constructor(init: PlayerInit) {
		this.id = init.id
		this.name = init.name
		this.team = init.team
		this.color = init.color
		this.neutral = init.neutral ?? false
		this.creeps = init.creeps ?? false
		this.race = init.race
		this.resources = { ...init.resources }
	}

	/** Finished research: upgrade id to level. Changed through `setUpgrade` only, which keeps `upgradesVersion` honest */
	get upgrades(): ReadonlyMap<string, number> {
		return this.finished
	}

	/** State of a game module or a mod for this player: made from the component's default when first asked for */
	state<T>(key: Component<T, unknown>): T {
		return this.states.get(key)
	}

	/** Sets this player's state for a component, replacing what `state` gives for it */
	setState<T>(key: Component<T, unknown>, value: T): void {
		this.states.set(key, value)
	}

	/** Records that an upgrade is researched at this level and bumps `upgradesVersion` */
	setUpgrade(upgrade: string, level: number): void {
		this.finished.set(upgrade, level)
		this.upgradesVersion++
	}
}

/**
 * Amounts of resources, by resource id: what a player has. A resource left out is none of it
 *
 * @beta
 */
export type Purse = Record<ResourceId, number>

/**
 * The resource a purse is short of for a cost, or undefined when it can afford it
 *
 * @beta
 */
export function shortOf(purse: Readonly<Purse>, cost: Cost | undefined): ResourceId | undefined {
	if (!cost) return undefined
	for (const kind in cost) if ((purse[kind] ?? 0) < cost[kind]) return kind
	return undefined
}

/**
 * Takes a cost out of a purse, per resource; a purse may go below zero, so check `shortOf` first
 *
 * @beta
 */
export function pay(purse: Purse, cost: Cost | undefined): void {
	for (const kind in cost) purse[kind] = (purse[kind] ?? 0) - cost[kind]
}

/**
 * Gives back what something cost, or a part of it
 *
 * @beta
 */
export function refund(purse: Purse, cost: Cost | undefined, part = 1): void {
	for (const kind in cost) purse[kind] = (purse[kind] ?? 0) + Math.floor(cost[kind] * part)
}

/**
 * Adds an amount of a resource
 *
 * @public
 */
export function earn(purse: Purse, kind: ResourceId, amount: number): void {
	purse[kind] = (purse[kind] ?? 0) + amount
}

/**
 * What a player pays for, as `resourcesSpent` says it: a unit, an upgrade, a structure, a morph, a revive (production),
 * an item, a hire, a repair, a trade at a market (`exchange`), or a game's own word
 *
 * @beta
 */
export type SpentOn = 'unit' | 'upgrade' | 'structure' | 'morph' | 'revive' | 'item' | 'hire' | 'repair' | 'trade' | (string & {})

/**
 * Has a player pay a cost, and says so (`resourcesSpent`, what the score counts as spent): `on` what, and its id. For a
 * game's own purchases too, so that they count as the engine's do. The purse is not checked: `shortOf` first
 *
 * @beta
 */
export function spend(world: World, player: PlayerId, cost: Cost | undefined, on: SpentOn, id?: string): void {
	if (!cost) return
	pay(world.player(player).resources, cost)
	for (const kind in cost) {
		if (cost[kind] === 0) continue
		world.events.emit(resourcesSpentEvent, { player, cost, on, id, refund: false })
		return
	}
}

/**
 * Gives a player back what something cost, or a part of it (`refund`), and says so (`resourcesSpent` with `refund`):
 * what the score takes off what was spent
 *
 * @beta
 */
export function giveBack(world: World, player: PlayerId, cost: Cost | undefined, part: number, on: SpentOn, id?: string): void {
	if (!cost) return
	const back: Cost = {}
	let any = false
	for (const kind in cost) {
		back[kind] = Math.floor(cost[kind] * part)
		if (back[kind] !== 0) any = true
	}
	refund(world.player(player).resources, back)
	if (any) world.events.emit(resourcesSpentEvent, { player, cost: back, on, id, refund: true })
}

/**
 * What a cost asks of the game's money, see `Registry.currency`. Shops deal in that alone
 *
 * @beta
 */
export function currencyOf(registry: Registry, cost: Cost | undefined): number {
	return registry.currency ? (cost?.[registry.currency] ?? 0) : 0
}
