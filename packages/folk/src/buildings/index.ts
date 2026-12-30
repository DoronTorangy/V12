/**
 * What the five races build, and what stands about that is nobody's: the unit types, made from the table of `table.ts`, and what their
 * buildings do that only theirs do. A race has its own way of putting a building up (`WAYS`), and one trick with it once it stands:
 *
 * - Brinehold (`shells.ts`): one worker, down in the pool where nobody can reach it. Buildings wear a shell as everyone does, and a Bloodpool grows it back
 * - Coldforge (`stoking.ts`): the more workers the faster, by far. A Bellows has a building work faster and burn for it
 * - Windhollow (`packing.ts`): up in no time, and thin. All but the hall pack up and walk
 * - Mothveil (`fading.ts`): spun up by itself, the worker free at once, slow and frail. A Blind Lantern hides what stands round it
 * - Dreadmarrow (`graves.ts`): grown by one worker, and a Grave Furnace makes the ground round it as dead as they are
 */
import { type AbilityDef, type BuffDef, defineHook, type HookDef, type SystemDef, type UnitTypeDef } from '@v12-engine/engine'
import { type Race, RACES } from '../roster'
import * as altars from './altars'
import * as fading from './fading'
import * as graves from './graves'
import * as marks from './marks'
import * as packing from './packing'
import { BASE_RULE } from './rule'
import * as shells from './shells'
import * as stoking from './stoking'
import { HALLS, type Kind, KINDS, needsTier, type Plot, PLOTS, TIER_NEEDED, TIERS } from './table'
import { FEEDS } from './feeds'
import { towerAbilities, towerBuffs, towers } from './towers'
import { upgradesOf } from './upgrades'

export { HALLS, KINDS, needsTier, PLOTS, TIER_NEEDED } from './table'
export { UPGRADES, upgrades } from './upgrades'
export { markstone, MARKSTONE } from './marks'
export { PACKED, packedIn, packUp, pitchAt } from './packing'
export { BASE_RULE } from './rule'
export { FEEDS } from './feeds'
export { hallTier } from './altars'

interface Way {
	/** Times what the kind of building has */
	health: number
	cost: number
	time: number
	/** What a blow is less by: 100 halves it */
	armor: number
	/** How it goes up */
	how: Pick<UnitTypeDef, 'construction' | 'buildRate'>
}

/** How each race builds */
export const WAYS: Record<Race, Way> = {
	brinehold: { health: 1, cost: 1, time: 1, armor: 40, how: { buildRate: () => 1 } },
	coldforge: { health: 1.1, cost: 1, time: 1.1, armor: 45, how: { buildRate: (builders) => 1 + 0.75 * (builders - 1) } },
	windhollow: { health: 0.8, cost: 1, time: 0.8, armor: 25, how: {} },
	mothveil: { health: 0.72, cost: 0.9, time: 1.35, armor: 20, how: { construction: 'self' } },
	dreadmarrow: { health: 0.95, cost: 1, time: 1.05, armor: 32, how: { buildRate: () => 1 } }
}

const nearest = (amount: number, step: number) => Math.round(amount / step) * step
/** The keys of what a building trains or finds out, in order: none is one of the card's own (rally, revive, upgrade, cancel) */
const MADE_KEYS = ['Q', 'W', 'E', 'R'] as const
/** The key of everyone who is trained: each has the place on the card that they have in their building's list */
export const TRAIN_KEYS = new Map<string, string>()

/** What a building of a race is, from its row of the table */
function building(race: Race, kind: Kind, plot: Plot, own: Partial<UnitTypeDef>): UnitTypeDef {
	const [base, way] = [KINDS[kind], WAYS[race]]
	const { w, d } = plot.cells ?? { w: base.cells, d: base.cells }
	const trains = own.trains ?? Object.keys(plot.trains ?? {})
	trains.forEach((id, i) => TRAIN_KEYS.set(id, MADE_KEYS[i]))
	const [gold, lumber] = base.cost
	return {
		id: plot.id,
		race,
		name: plot.name,
		description: plot.about,
		kind: 'building',
		tags: [kind],
		radius: Math.min(w, d) / 2,
		footprint: { w, d },
		sight: base.sight,
		cost: { gold: nearest(gold * way.cost, 5), lumber: nearest(lumber * way.cost, 5) },
		buildTime: nearest(base.time * way.time, 1),
		hotkey: base.key,
		...way.how,
		...(plot.tier && { requires: needsTier(race, plot.tier) }),
		...own,
		...(trains.length && { trains: [...trains] }),
		stats: { health: nearest(base.health * way.health, 10), armor: way.armor, magicResist: way.armor, ...own.stats }
	}
}

/** The hall of a race, tier after tier: each counts as those before it */
function halls(race: Race): UnitTypeDef[] {
	const tiers = HALLS[race]
	return tiers.map((plot, i) => {
		const { health, cost, time } = TIERS[i]
		const way = WAYS[race]
		return building(race, 'hall', plot, {
			tags: ['hall', `hall${i + 1}`],
			trains: [RACES[race].tiers[0][0]],
			dropOff: true,
			supplyGiven: FEEDS.hall,
			stats: { health: nearest(health * way.health, 10), armor: way.armor, magicResist: way.armor },
			cost: { gold: nearest(cost[0] * way.cost, 5), lumber: nearest(cost[1] * way.cost, 5) },
			// (turning into the next is no quicker for who pitches tents, nor slower for who spins)
			buildTime: i ? time : nearest(time * way.time, 1),
			...(i && { provides: tiers.slice(0, i).map(({ id }) => id), hotkey: undefined }),
			...(i < tiers.length - 1 && { upgradesTo: tiers[i + 1].id })
		})
	})
}

/** What each race's own building can do, and the towers */
const OWN: Record<string, Partial<UnitTypeDef>> = { ...towers, ...shells.defs, ...stoking.defs, ...packing.defs, ...fading.defs, ...graves.defs }

/** Everything a race builds, its hall first */
function buildingsOf(race: Race): UnitTypeDef[] {
	const plots = PLOTS[race]
	return [
		...halls(race),
		...(Object.keys(plots) as (keyof typeof plots)[]).map((kind) => {
			const plot = plots[kind]
			return building(race, kind, plot, {
				...(kind === 'supply' && { supplyGiven: FEEDS.store }),
				...(kind === 'altar' && { trains: [...RACES[race].heroes], revives: true }),
				...(kind === 'upgrades' && { researches: upgradesOf(race) }),
				...(race === 'windhollow' && { abilities: ['packup'] }),
				...OWN[plot.id]
			})
		})
	]
}

const races = Object.keys(RACES) as Race[]
/** What each race's workers put up, in the order of their menu */
export const BUILDS = Object.fromEntries(
	races.map((race) => [race, [HALLS[race][0].id, ...Object.values(PLOTS[race]).map((plot) => plot.id)]])
) as Record<Race, string[]>

/** A vein of gold: five of its workers keep it busy from a hall beside it */
export const goldvein: UnitTypeDef = {
	id: 'goldvein',
	name: 'Goldvein',
	kind: 'resource',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	resource: { id: 'gold', amount: 12500, slots: 1, entered: true }
}

/** A tree to fell: what a map's trees are where there is lumber to be had. How it looks is the map's */
export const tree: UnitTypeDef = {
	id: 'tree',
	name: 'Tree',
	kind: 'resource',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 1 },
	sight: 0,
	invulnerable: true,
	fellable: true,
	resource: { id: 'lumber', amount: 80, slots: 1, gatherTime: 7 }
}

/** What an attack does to a building goes by who makes it: engines are for that, bolts and spells are not */
const against = defineHook({
	hook: 'beforeDamage',
	id: 'folk.against-buildings',
	run(_world, event) {
		const { source, target } = event
		if (!source?.isUnit || !target.isBuilding) return
		const { siege, shot, magic } = BASE_RULE.against
		if (source.def.tags?.includes('siege')) event.amount *= siege
		else if (event.type === 'magic') event.amount *= magic
		else if (source.def.tags?.includes('shooter')) event.amount *= shot
	}
})

/** Every building of the five races, what packed ones walk as, and what is nobody's */
export const buildings: UnitTypeDef[] = [...races.flatMap(buildingsOf), packing.packwain, goldvein, tree, ...marks.defs]

export const buildingAbilities: AbilityDef[] = [
	...towerAbilities,
	...shells.abilities,
	...stoking.abilities,
	...packing.abilities,
	...fading.abilities,
	...graves.abilities,
	...marks.abilities
]
export const buildingBuffs: BuffDef[] = [...towerBuffs, ...shells.buffs, ...stoking.buffs, ...packing.buffs, ...fading.buffs, ...graves.buffs]
export const buildingHooks: HookDef[] = [against, ...altars.hooks, ...stoking.hooks, ...packing.hooks, ...marks.hooks]
export const buildingEffects = packing.effects
export const buildingComponents = [packing.PACKED]
export const buildingSystems: SystemDef[] = [shells.system, stoking.system, fading.system, marks.system]

/** A unit of the roster as a race with buildings has it: its key in its building, the hall it needs, what it puts up */
export const trained = (unit: UnitTypeDef): UnitTypeDef => {
	const race = unit.race as Race
	return {
		...unit,
		...(TRAIN_KEYS.has(unit.id) && { hotkey: TRAIN_KEYS.get(unit.id) }),
		...(TIER_NEEDED.has(unit.id) && { requires: needsTier(race, TIER_NEEDED.get(unit.id)) }),
		...(unit.tags?.includes('worker') && { builds: BUILDS[race] })
	}
}

/** What each race begins with: its hall, and five workers on the side of the vein */
export const startingBase = (race: Race) => ({ hall: HALLS[race][0].id, workers: { type: RACES[race].tiers[0][0], count: 5 } })
