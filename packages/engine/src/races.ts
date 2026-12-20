import type { ResourceId, UnitTypeDef, UpgradeDef } from './defs'
import { Entity, type PlayerId } from './entity'
import type { Rules } from './game'
import type { HookDef } from './hooks'
import type { Player } from './player'
import type { Registry } from './registry'
import { nearestId } from './nearest'
import { availableTo } from './shared'
import { type StartingBase, startIds } from './start'
import type { World } from './world'

/**
 * A side a player can play, with a roster of its own: melee's humans and undead. Optional: a game that lists none
 * (`Rules.races`) has no race anywhere, no choice of one in the lobby and nothing kept from anyone. A unit type or
 * an upgrade of a race (`UnitTypeDef.race`, `UpgradeDef.race`) is only its players' to make; one of none, everyone's.
 * Each player has one (`raceOf`): chosen in the lobby (a seat setting the server offers by itself, `seatSettingsOf`),
 * given to the world as it is made (`PlayerInit.race`, `MapWorldOptions.races`), or changed by the rules (`setRace`)
 *
 * @public
 */
export interface RaceDef {
	/** The race's id, shared by every game: referenced by `PlayerInit.race`, `UnitTypeDef.race` and `UpgradeDef.race` */
	id: string
	/** What players are shown: in the lobby, on the scores */
	name: string
	/**
	 * The definition this one is a copy of, made from the data (`copyOf` in a `data.json`, the editor's Copy as new):
	 * what it is drawn, heard and pictured as where the game gives it no look of its own
	 */
	basedOn?: string
	/** What it is like, for a tooltip */
	description?: string
	/** Its picture, by the id the game's view knows icons by */
	icon?: string
	/**
	 * What its players start with of each resource, by resource id, over what the game starts everyone with
	 * (`ResourceDef.start`). Not for a player given resources of their own (`PlayerInit.resources`, a map's)
	 */
	resources?: Partial<Record<ResourceId, number>>
	/**
	 * What its players get at the start of a game on a map, in place of the game's (`Rules.startingBase`): its own hall and
	 * workers, as data (`StartingBaseData`: what a race made in the Data panel has, `start.hall` and the rest editable there)
	 * or as code (`StartingBaseCode`)
	 */
	startingBase?: StartingBase
	/**
	 * Run for each of its players once a world is made from a map, after everything the map puts down and the starts:
	 * what its players begin with that is not a unit (a ground of its own around its halls, a state)
	 */
	onStart?(world: World, player: PlayerId): void
	/**
	 * Hook handlers of its own, run only for what is of its players (`RaceHookDef`): how it gathers, where it may build.
	 * With these a race plays differently with no test of the race in the game's code
	 */
	hooks?: RaceHookDef[]
	/**
	 * What a race made as a copy of another (`basedOn`: `copyOf` in a `data.json`, the editor's Copy as new) keeps of the
	 * original's code: its `hooks` and its `onStart`, each kept unless said `false` here. A copy keeps both when this is
	 * left out, so a race copied from the undead gathers at a cursed mine and builds on blight as they do; one that
	 * says `hooks: false` plays by the game's rules alone. Its `start` is data, the copy's own to change; a `start` in
	 * code is kept whole. Two toggles in the Data panel, on a copy
	 */
	inherits?: { hooks?: boolean; onStart?: boolean }
}

/**
 * A hook handler of a race (`RaceDef.hooks`): run only where the event is of one of the race's players. Whose an event
 * is, is `of(event)` where it is given, or else its `player`, or else the owner of the first there is of its `entity`,
 * `caster`, `attacker`, `worker`, `buyer`, `hero`, `producer`, `source`, `target`: the one doing it before the one it
 * is done to (a damage is its source's)
 *
 * @beta
 */
export type RaceHookDef = HookDef & {
	/** The player an event is of, where it is not the one found by default */
	of?: (event: any) => PlayerId | undefined
}

/** Fields of a hook's event that are an entity, in the order whose an event is looked for */
const ACTORS = ['entity', 'caster', 'attacker', 'worker', 'buyer', 'hero', 'producer', 'source', 'target'] as const

/** The player a hook's event is of (see `RaceHookDef`): undefined for one of nobody's */
export function playerOfEvent(event: unknown): PlayerId | undefined {
	if (typeof event !== 'object' || event === null) return undefined
	const fields = event as Record<string, unknown>
	if (typeof fields.player === 'number') return fields.player
	for (const key of ACTORS) {
		const actor = fields[key]
		if (actor instanceof Entity) return actor.owner
	}
	return undefined
}

/** Each race's hook handlers, each to run only for what is of the race's players */
export function raceHooks(game: Rules): HookDef[] {
	const hooks: HookDef[] = []
	for (const race of game.races ?? []) {
		// a copy that says it keeps none of the original's hooks
		if (race.inherits?.hooks === false) continue
		for (const { of, ...hook } of race.hooks ?? []) {
			const whose = of ?? playerOfEvent
			hooks.push({
				...hook,
				run(world, event) {
					const player = whose(event)
					if (player !== undefined && world.players.get(player)?.race === race.id) hook.run(world, event)
				}
			})
		}
	}
	return hooks
}

/**
 * A race, as the game lists it (`Rules.races`)
 *
 * @public
 */
export const defineRace = (def: RaceDef): RaceDef => def

/**
 * What is chosen for a seat or a player to have a race drawn for them as the game starts, from the world's own
 * numbers: the same on every machine
 *
 * @beta
 */
export const RANDOM_RACE = 'random'

/**
 * The race a player plays: none in a game without races, and none for the neutral players and the creeps
 *
 * @beta
 */
export const raceOf = (world: World, player: PlayerId): string | undefined => world.players.get(player)?.race

/**
 * Makes a player play another race from now on: a campaign's mission, a game's own way of choosing. What they have
 * stays theirs; what they may make is the new race's. Throws for a race the game does not have, or for the neutral
 * players and the creeps
 *
 * @beta
 */
export function setRace(world: World, player: PlayerId, race: string): void {
	const who = world.player(player)
	if (who.neutral || who.creeps) throw new Error(`Player ${player} plays no race: the neutral players and the creeps have none`)
	if (!world.registry.races.has(race)) throw new Error(`"${race}" is not a race of the game (${raceList(world.registry)})`)
	who.race = race
}

/**
 * Whether a player may make a unit type or research an upgrade at all, as their race goes (`UnitTypeDef.race`), and
 * then as the game's `available` hook says: what they may not is not on their buttons, and an order for it is
 * refused. What it requires is another question (`unlocked`), asked only of what is available
 *
 * @beta
 */
export function isAvailable(world: World, player: PlayerId, kind: 'unit' | 'upgrade', id: string): boolean {
	const { registry } = world
	if (kind === 'unit' ? !registry.units.has(id) : !registry.upgrades.has(id)) return false
	const def: UnitTypeDef | UpgradeDef = kind === 'unit' ? registry.unit(id) : registry.upgrade(id)
	const race = raceOf(world, player)
	const available = availableTo(def, race)
	if (!world.hooks.has('available')) return available
	return world.hooks.run('available', { player, kind, id, race, available }).available
}

/**
 * The races players get as a world is made: what each was given, one drawn for those given `random`, and the game's
 * first for a player given none. Nobody's in a game without races. Throws for a race the game does not have
 */
export function settleRaces(players: Iterable<Player>, registry: Registry, draw: (count: number) => number, among?: readonly string[]): void {
	const races = registry.races.all()
	// what random draws from: those of the game named, all where none are
	const drawn = races.filter((race) => among?.includes(race.id))
	const pool = drawn.length ? drawn : races
	for (const player of players) {
		const given = player.race
		if (player.neutral || player.creeps || !races.length) {
			if (given !== undefined && given !== RANDOM_RACE && !registry.races.has(given))
				throw new Error(`Player ${player.id} is given the race "${given}", and ${races.length ? 'plays none' : 'the game has no races'}`)
			player.race = undefined
			continue
		}
		if (given === RANDOM_RACE) player.race = pool[draw(pool.length)].id
		else if (given === undefined) player.race = races[0].id
		else if (!registry.races.has(given))
			throw new Error(`Player ${player.id} is given the race "${given}", which is not a race of the game (${raceList(registry)})`)
	}
}

/**
 * Throws for races that cannot be: one there twice, one called `random`, a unit type or upgrade of a race the game does
 * not have, a resource a race starts with that the game has not, or a start as data (a race's, or the game's) that names
 * a unit type the game has not, saying which was meant where one is close. Run as a registry is made (`createRegistry`,
 * every world's); for a game's own tests
 *
 * @beta
 */
export function checkRaces(game: Rules): void {
	const known = new Set<string>()
	for (const race of game.races ?? []) {
		if (race.id === RANDOM_RACE) throw new Error(`A race cannot be called "${RANDOM_RACE}": it is what is chosen for one drawn as the game starts`)
		if (known.has(race.id)) throw new Error(`The race "${race.id}" is there twice`)
		known.add(race.id)
	}
	const check = (what: string, race: string | undefined) => {
		if (race !== undefined && !known.has(race))
			throw new Error(
				`${what} is of the race "${race}", which ${known.size ? `is not a race of the game (${[...known].join(', ')})` : 'the game does not have: it has no races'}`
			)
	}
	for (const unit of game.units) check(`Unit type "${unit.id}"`, unit.race)
	for (const upgrade of game.upgrades ?? []) check(`Upgrade "${upgrade.id}"`, upgrade.race)
	const resources = new Set((game.resources ?? []).map((resource) => resource.id))
	for (const race of game.races ?? []) {
		for (const kind in race.resources)
			if (!resources.has(kind)) throw new Error(`The race "${race.id}" starts with "${kind}", which is not a resource of the game`)
	}
	// a start as data names unit types the game has to have
	const units = new Set(game.units.map((unit) => unit.id))
	const starts = [
		{ whose: 'The game', start: game.startingBase },
		...(game.races ?? []).map((race) => ({ whose: `The race "${race.id}"`, start: race.startingBase }))
	]
	for (const { whose, start } of starts) {
		for (const { where, id } of startIds(start)) {
			if (units.has(id)) continue
			const meant = nearestId(id, units)
			throw new Error(`${whose} starts with "${id}" (${where}), which is no unit type of the game${meant ? `. Did you mean "${meant}"?` : ''}`)
		}
	}
}

/**
 * Gives each player of a world just made what their race starts them with (`RaceDef.resources`), but those given
 * resources of their own
 */
export function raceResources(world: World, players: readonly { id: PlayerId; resources?: unknown }[]): void {
	for (const init of players) {
		const player = world.players.get(init.id)
		if (!player?.race || init.resources) continue
		const own = world.registry.race(player.race).resources
		for (const kind in own) player.resources[kind] = own[kind]!
	}
}

const raceList = (registry: Registry): string => (registry.races.size ? registry.races.keys().join(', ') : 'it has none')
