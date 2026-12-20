import { baseStats, supplyGivenOf, type UnitTypeDef, upgradesOf } from '#engine/defs'
import type { PlayerId } from '#engine/entity'
import type { Registry } from '#engine/registry'
import { availableToPlayer } from '#engine/shared'
import type { PlacementName } from './plans/placement'
import type { CounterHint } from './strength'

/*
 * What unit types are for, to a computer player (AI plan, A2). The kit knows nothing of any one game: it does not know what
 * a "farm" or a "town hall" is. It knows roles: the worker is what gathers and builds, the hall is where what is
 * gathered is brought and workers come from, supply is the cheapest building that provides supply and trains nothing,
 * and so on. A game declares a type's roles where it wants to (`UnitTypeDef.ai.role`), and what it does not declare is
 * inferred here from the definition, by the rules written down in `inferRoles`, each with its reason, the one place
 * those inferences live. When a role is wrong in a game, the fix is a declaration in the game, not a special case in
 * the kit. The inferences are visible in the report (`Roles.explain`), so that a wrong one is seen, not guessed at.
 *
 * Roles are of a type, not of a player: an enemy's hall is a hall. What of the roles is a player's own (the types it
 * has or can make, as its race and the game's `available` hook say) is the view's to say (`AiView.typesOf`)
 */

/**
 * What a unit type is for, to a computer player: the engine's roles, or a word of the game's own. A type can have
 * several (a ghoul is a `gatherer` and a `soldier`)
 *
 * - `worker`: gathers and builds; `gatherer`: gathers (a worker is one too); `topper`: what is put up on a deposit of
 *   the money to gather it there (`builtOn`)
 * - `hall`: takes deposits and trains workers; `supply`: provides supply and trains nothing; `barracks`: trains
 *   soldiers; `altar`: trains or revives heroes; `workshop`: researches; `tower`: a building that attacks; `shop`:
 *   sells or hires
 * - `soldier`: a unit that fights and is no hero; `hero`; `caster`: fights with mana; `healer`: has an ability that
 *   heals; `siege`: attacks that splash, fell or are aimed at the ground; `air`: flies; `scout`: the fastest of the
 *   soldiers; `detector`: finds the invisible
 *
 * @beta
 */
export type AiRole =
	| 'worker'
	| 'gatherer'
	| 'topper'
	| 'hall'
	| 'supply'
	| 'barracks'
	| 'altar'
	| 'workshop'
	| 'tower'
	| 'shop'
	| 'soldier'
	| 'hero'
	| 'caster'
	| 'healer'
	| 'siege'
	| 'air'
	| 'scout'
	| 'detector'
	| (string & {})

/**
 * What a game declares of a unit type for the computer player (`UnitTypeDef.ai`), where what the kit infers from the
 * definition is wrong or cannot be known: its roles, words of the game's own about it, what it answers, how much it
 * is worth hitting. A declared role is in place of the inferred ones, not beside them
 *
 * @beta
 */
export interface AiHints {
	/** What it is for (`AiRole`), one or several: in place of what the kit would infer */
	role?: AiRole | AiRole[]
	/** Words of the game's own about it (`'ranged'`, `'cavalry'`), for a brain's queries (`UnitSet.withTag`). Beside the inferred ones */
	tags?: string[]
	/**
	 * What it is good against: tags, roles or type ids (`['air', 'siege']`), each with a weight where a word is not enough
	 * (`{ target: 'air', weight: 1 }`). Read by the matchups (`Strength.matchup`, `odds`, `counterFor`)
	 */
	counters?: CounterHint[]
	/**
	 * How strong it is at full health, in place of the kit's formula (`defaultStrength`) and of any formula the brain was
	 * given: for a type whose numbers mislead (a unit that is all spells). Scaled by the health a unit has left
	 */
	strength?: number
	/** How much it is worth hitting first, in a fight: 1 when left out. Read by the micro of C2 */
	priority?: number
	/**
	 * Where the build plan puts it (`PlacementName`): `atEdge` for a tower, `behind` for supply, `cluster` beside its
	 * own kind. Over the brain's table; the role's default when left out
	 */
	placement?: PlacementName
}

/**
 * The roles and tags of one unit type, with why (`why`: a line per inferred role, for the report; none for a declared
 * one)
 *
 * @beta
 */
export interface RoleEntry {
	/** The unit type's roles, such as fighter or worker */
	roles: AiRole[]
	/** The unit type's tags, the game's own names for what it is */
	tags: string[]
	/** A line for each role that was inferred, saying why; none for declared ones */
	why?: string[]
}

/**
 * The roles and tags of every unit type of a game, by type id: what `inferRoles` gives, and what a game's own
 * `AiOptions.roles` gives in its place
 *
 * @beta
 */
export type RoleTable = Record<string, RoleEntry>

/**
 * The player the roles are found for, where finding them depends on who asks (`AiOptions.roles`)
 *
 * @beta
 */
export interface RolesPlayer {
	/** The player's id */
	id: PlayerId
	/** The race it plays, where the game has races */
	race?: string
	/** What the game's `available` hook decided for it, by type (`PlayerState.own.availability`) */
	availability?: Record<string, boolean>
}

/**
 * A game's own way of saying what unit types are for, in place of the kit's inference (`AiOptions.roles`): every type
 * it has a role for, with its roles and tags. What is declared on a type (`UnitTypeDef.ai`) still goes over it
 *
 * @beta
 */
export type RolesFinder = (registry: Registry, player: RolesPlayer) => RoleTable

/** The tags the kit infers from an attack: for a brain that asks for the ranged or for what hits the air */
const RANGED = 'ranged'
const MELEE = 'melee'
const HITS_AIR = 'hitsAir'

/** What fights: a unit with an attack that is not a worker (a worker that builds does not fight; a ghoul, which only gathers, does) */
const fights = (def: UnitTypeDef): boolean => def.kind === 'unit' && !!def.attacks?.length && !(def.harvester && def.builds?.length)

/** Whether a building takes deposits of a resource: all of them, or that one among those it lists */
const takes = (def: UnitTypeDef, kind: string | undefined): boolean =>
	kind !== undefined && (def.dropOff === true || (Array.isArray(def.dropOff) && def.dropOff.includes(kind)))

/** What a race's types are, for the rules that look across a race: those of its race, and those of none */
const ofRace = (def: UnitTypeDef, race: string | undefined): boolean => def.race === undefined || def.race === race

/**
 * Infers what every unit type of the game is for, from its definition: the rules, written down once, each with its
 * reason (`RoleEntry.why`). What a game declares (`UnitTypeDef.ai.role`) is not looked at here: `findRoles` puts it
 * over what is inferred
 *
 * @beta
 */
export function inferRoles(registry: Registry): RoleTable {
	const table: RoleTable = {}
	const all = registry.units.all()
	const money = registry.currency ?? registry.resources[0]?.id
	const heals = (def: UnitTypeDef) =>
		(def.abilities ?? []).some((id) => registry.abilities.has(id) && registry.ability(id).effects.some((effect) => effect.type === 'heal'))
	const detects = (def: UnitTypeDef) =>
		(def.abilities ?? []).some((id) => registry.abilities.has(id) && registry.ability(id).effects.some((effect) => effect.type === 'detect'))
	// a worker's kind: the units that gather and build. A race has one; the rules about halls look for it
	const workers = all.filter((def) => def.kind === 'unit' && def.harvester && def.builds?.length)
	const trainsWorker = (def: UnitTypeDef) => !!def.trains?.some((id) => workers.some((worker) => worker.id === id))
	// a hall is where deposits go and workers come from. A race with no building that does both (a lanes game with a
	// drop-off and no workers) has its drop-offs for halls, whatever they train
	const hallsOf = (race: string | undefined) =>
		all.filter((def) => def.kind === 'building' && def.dropOff && !def.builtOn && ofRace(def, race) && trainsWorker(def))
	// the soldiers of a race, for the scout: the fastest of them
	const soldiers = all.filter((def) => fights(def) && !def.hero)
	const speed = (def: UnitTypeDef) => baseStats(def, registry).moveSpeed
	// of its own race alone: a creep of no race is no one's scout
	const scoutOf = (race: string | undefined): UnitTypeDef | undefined => {
		let best: UnitTypeDef | undefined
		for (const def of soldiers) if (def.race === race && (!best || speed(def) > speed(best))) best = def
		return best
	}

	for (const def of all) {
		const roles: AiRole[] = []
		const why: string[] = []
		const tags: string[] = []
		const give = (role: AiRole, reason: string) => {
			roles.push(role)
			why.push(`${role}: ${reason}`)
		}
		if (def.kind === 'unit') {
			if (def.harvester && def.builds?.length) give('worker', 'gathers and builds')
			if (def.harvester) give('gatherer', 'gathers')
			if (def.hero) give('hero', 'a hero')
			else if (fights(def)) give('soldier', 'fights and is no hero')
			if (fights(def) && !def.hero && def.abilities?.length && baseStats(def, registry).mana > 0) give('caster', 'fights with mana and abilities')
			if (heals(def)) give('healer', 'has an ability that heals')
			if (def.attacks?.some((attack) => attack.splash || attack.fells || attack.ground))
				give('siege', 'its attacks splash, fell or are aimed at the ground')
			if (def.flying) give('air', 'flies')
			if (!def.hero && fights(def) && scoutOf(def.race) === def) give('scout', 'the fastest of its soldiers')
			if (detects(def)) give('detector', 'has an ability that finds the invisible')
		} else if (def.kind === 'building') {
			if (def.builtOn !== undefined && def.builtOn === money && takes(def, money))
				give('topper', 'put up on a deposit of the money, where it is gathered')
			else if (def.dropOff && !def.builtOn) {
				const halls = hallsOf(def.race)
				if (trainsWorker(def)) give('hall', 'takes deposits and trains workers')
				else if (halls.length === 0) give('hall', 'takes deposits, and nothing of its race takes them and trains workers')
			}
			if (supplyGivenOf(def) && !def.trains?.length) give('supply', 'provides supply and trains nothing')
			if (def.trains?.some((id) => registry.units.has(id) && fights(registry.unit(id)) && !registry.unit(id).hero))
				give('barracks', 'trains soldiers')
			if (def.revives || def.trains?.some((id) => registry.units.has(id) && registry.unit(id).hero)) give('altar', 'trains or revives heroes')
			if (def.researches?.length) give('workshop', 'researches')
			// not one that shoots only with units inside it (a burrow): that is shelter, not a defence to put up
			if (def.attacks?.length && !def.transport?.armed) give('tower', 'a building that attacks by itself')
			if (def.sells?.length || def.hires?.length) give('shop', 'sells or hires')
			if (detects(def)) give('detector', 'has an ability that finds the invisible')
		}
		// of each of its attacks: one that shoots, one that strikes, one that hits the air
		const attacks = def.attacks ?? []
		if (attacks.some((attack) => attack.projectileSpeed)) tags.push(RANGED)
		if (attacks.some((attack) => !attack.projectileSpeed)) tags.push(MELEE)
		if (attacks.some((attack) => attack.targets?.includes('air'))) tags.push(HITS_AIR)
		table[def.id] = { roles, tags, why }
	}
	return table
}

/**
 * What the unit types of a game are for (`AiView.roles`): the inferred roles (`inferRoles`, or a game's own finder
 * in its place) with what the game declares on a type over them (`UnitTypeDef.ai`), and the queries over them
 *
 * @beta
 */
export class Roles {
	private readonly byRole = new Map<string, UnitTypeDef[]>()
	private readonly byTag = new Map<string, UnitTypeDef[]>()

	constructor(
		/** Every unit type's roles and tags, by id */
		readonly table: RoleTable,
		private readonly registry: Registry
	) {}

	/** The roles of a unit type: none for one that has none, or is not a unit type at all */
	of(type: string): readonly AiRole[] {
		return this.table[type]?.roles ?? NONE
	}

	/** Whether a unit type has a role */
	has(type: string, role: AiRole): boolean {
		return this.of(type).includes(role)
	}

	/** The tags of a unit type: the kit's (`ranged`, `melee`, `hitsAir`) and the game's (`UnitTypeDef.ai.tags`) */
	tags(type: string): readonly string[] {
		return this.table[type]?.tags ?? NONE
	}

	/** Whether a unit type has a tag */
	hasTag(type: string, tag: string): boolean {
		return this.tags(type).includes(tag)
	}

	/** The unit types with a role, in the game's order (the first of a kind is the one meant first) */
	types(role: AiRole): readonly UnitTypeDef[] {
		let found = this.byRole.get(role)
		if (!found) this.byRole.set(role, (found = this.registry.units.all().filter((def) => this.has(def.id, role))))
		return found
	}

	/** The unit types with a tag, in the game's order */
	tagged(tag: string): readonly UnitTypeDef[] {
		let found = this.byTag.get(tag)
		if (!found) this.byTag.set(tag, (found = this.registry.units.all().filter((def) => this.hasTag(def.id, tag))))
		return found
	}

	/** What a game declared of a type (`UnitTypeDef.ai`): nothing where it declared nothing */
	hints(type: string): AiHints | undefined {
		return this.registry.units.has(type) ? this.registry.unit(type).ai : undefined
	}

	/**
	 * Why a type has the roles it has, in words, for the report: `declared: worker` for what the game said, a line per
	 * inferred role otherwise
	 */
	explain(type: string): string {
		const entry = this.table[type]
		if (!entry) return 'no roles'
		if (!entry.roles.length) return 'none'
		return entry.why?.length ? entry.why.join('; ') : `declared: ${entry.roles.join(', ')}`
	}

	/** Every role and the types that have it, for the report (the debug tools) */
	report(): Record<string, string[]> {
		const report: Record<string, string[]> = {}
		for (const [type, entry] of Object.entries(this.table)) for (const role of entry.roles) (report[role] ??= []).push(type)
		return report
	}
}

const NONE: readonly never[] = []

/**
 * Finds what the unit types of a game are for, for a player: inferred from the definitions (`inferRoles`), or by
 * the game's own finder where it gives one (`AiOptions.roles`), with what the game declares on a type
 * (`UnitTypeDef.ai.role`) over either, and the game's tags beside the inferred ones. What the view does once per
 * brain (`AiView.roles`), again only when the game's definitions change
 *
 * @internal
 */
export function findRoles(registry: Registry, player: RolesPlayer, finder?: RolesFinder): Roles {
	const table = finder ? finder(registry, player) : inferRoles(registry)
	for (const def of registry.units.all()) {
		const hints = def.ai
		if (!hints) continue
		const entry = (table[def.id] ??= { roles: [], tags: [] })
		if (hints.role !== undefined) {
			entry.roles = Array.isArray(hints.role) ? [...hints.role] : [hints.role]
			delete entry.why
		}
		if (hints.tags) entry.tags = [...new Set([...entry.tags, ...hints.tags])]
	}
	return new Roles(table, registry)
}

/**
 * The unit types a player has or can come to make, from what it has (`owned`): what its units build, its buildings
 * train and what they turn into, followed through, of what its race and the game's `available` hook let it make.
 * Of the whole game, for a player with nothing yet. What the view narrows the roles to for the player (`AiView.typesOf`)
 *
 * @internal
 */
export function reachableTypes(registry: Registry, player: RolesPlayer, owned: Iterable<string>): Set<string> {
	const mine = new Set(owned)
	const may = (def: UnitTypeDef) => availableToPlayer(def, { race: player.race, availability: player.availability }, def.id)
	const reach = new Set<string>()
	const next = [...mine]
	while (next.length) {
		const id = next.pop()!
		if (reach.has(id) || !registry.units.has(id)) continue
		const def = registry.unit(id)
		// what it may not make (another race's) is not reached through, but what it has is its own
		if (!mine.has(id) && !may(def)) continue
		reach.add(id)
		for (const made of [...(def.builds ?? []), ...(def.trains ?? []), ...upgradesOf(def)]) if (!reach.has(made)) next.push(made)
	}
	if (reach.size) return reach
	for (const def of registry.units.all()) if (may(def)) reach.add(def.id)
	return reach
}
