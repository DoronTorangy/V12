/** The jungle (`design/red-centuries/plan.md`, 4): who sits in each camp, and what the two strong ones give to whoever kills them */
import {
	applyBuff,
	type BuffDef,
	defineHook,
	defineListener,
	type Entity,
	entityDied,
	hasBuff,
	heroState,
	type HookDef,
	type ListenerDef,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { CLOCK } from './numbers'

export type CampKind = 'lampHermit' | 'gateEater' | 'choir' | 'kilnNest' | 'hangingWood' | 'digger' | 'trader'
export const CAMPS: Record<CampKind, readonly string[]> = {
	lampHermit: ['lampkeeper'],
	gateEater: ['goreram'],
	choir: ['painchoir'],
	kilnNest: ['embermaw', 'embermaw', 'embermaw'],
	hangingWood: ['gloomstitch', 'gloomstitch', 'gloomstitch', 'gloomstitch'],
	digger: ['marrowhand'],
	// who takes the toll before a trader's stall (`traders.ts`)
	trader: ['slagdrifter', 'sporelobber']
}

const beast = (
	id: string,
	name: string,
	def: Pick<UnitTypeDef, 'radius' | 'stats' | 'attacks'>,
	gold: number,
	xp: number,
	level: number
): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	tags: ['beast'],
	corpse: false,
	supply: 0,
	sight: 8,
	level,
	bounty: [gold, gold],
	xp,
	...def
})
const claws = [{ damagePoint: 0.4, acquisitionRange: 5 }]

export const beasts: UnitTypeDef[] = [
	beast(
		'lampkeeper',
		'Lamp Hermit',
		{
			radius: 0.6,
			stats: { health: 1700, attackDamage: 55, attackSpeed: 0.7, attackRange: 4, armor: 15, magicResist: 30, moveSpeed: 3.6 },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 5, projectileSpeed: 14 }]
		},
		95,
		180,
		4
	),
	beast(
		'goreram',
		'Gate-Eater',
		{
			radius: 1,
			stats: { health: 1900, attackDamage: 65, attackSpeed: 0.65, attackRange: 1, armor: 25, magicResist: 10, moveSpeed: 3.6 },
			attacks: claws
		},
		95,
		180,
		4
	),
	beast(
		'painchoir',
		'Choir',
		{
			radius: 0.9,
			stats: { health: 2200, attackDamage: 70, attackSpeed: 0.6, attackRange: 1, armor: 15, magicResist: 15, moveSpeed: 3.2 },
			attacks: claws
		},
		130,
		220,
		5
	),
	beast(
		'embermaw',
		'Embermaw',
		{ radius: 0.5, stats: { health: 620, attackDamage: 24, attackSpeed: 0.8, attackRange: 0.7, armor: 10, moveSpeed: 3.8 }, attacks: claws },
		34,
		60,
		2
	),
	beast(
		'gloomstitch',
		'Gloomstitch',
		{ radius: 0.4, stats: { health: 400, attackDamage: 18, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4.2 }, attacks: claws },
		25,
		46,
		1
	),
	beast(
		'marrowhand',
		'Gravedigger',
		{ radius: 0.6, stats: { health: 1000, attackDamage: 20, attackSpeed: 0.6, attackRange: 0.8, armor: 10, moveSpeed: 3.6 }, attacks: claws },
		80,
		120,
		2
	),
	beast(
		'slagdrifter',
		'Toll-Taker',
		{
			radius: 0.9,
			stats: { health: 1300, attackDamage: 52, attackSpeed: 0.6, attackRange: 1, armor: 20, magicResist: 10, moveSpeed: 3.4 },
			attacks: claws
		},
		60,
		110,
		3
	),
	beast(
		'sporelobber',
		'Toll-Keeper',
		{
			radius: 0.6,
			stats: { health: 750, attackDamage: 34, attackSpeed: 0.7, attackRange: 5, armor: 10, moveSpeed: 3.6 },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 5, projectileSpeed: 13 }]
		},
		40,
		70,
		2
	)
]

const LAMPLIGHT = 'rc.lamplight'
const MARROW = 'rc.marrow'
/** What a camp's strong one leaves on who kills it */
const LEAVES: Record<string, string> = { lampkeeper: LAMPLIGHT, goreram: MARROW }
const LASTS = 90

export const jungleBuffs: BuffDef[] = [
	{
		id: LAMPLIGHT,
		name: 'Lamplight',
		description: 'Mana comes back fast, and abilities are ready a tenth sooner',
		duration: LASTS,
		stacking: 'refresh',
		stats: { manaRegen: 6, abilityHaste: 11.1 }
	},
	{ id: MARROW, name: 'Marrow', description: 'Your attacks burn and slow', duration: LASTS, stacking: 'refresh' },
	{
		id: 'rc.charred',
		name: 'Burning',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		percent: { moveSpeed: -0.12 },
		onTick: { every: 1, effects: [{ type: 'damage', amount: 12, damageType: 'true' }] }
	}
]

/** The hero a blow is to be thanked for: whose it is, or whose summons it is */
const heroBehind = (world: World, source: Entity | undefined): Entity | undefined =>
	source?.has(heroState) ? source : source && [...world.index.with(heroState, source.owner)][0]

/** Whoever brings the vow Claim is at home in the jungle: its beasts hurt them less and fall sooner, and each that falls mends them */
const HUNTER = { spared: 0.45, more: 0.35, mends: 0.07 }
const hunts = (one: Entity | undefined): one is Entity => !!one?.has(heroState) && one.abilities.some(({ id }) => id === 'rc.claim')
const isBeast = (one: Entity | undefined): boolean => !!one?.def.tags?.includes('beast') && one.def.tags.length === 1

export const jungleListeners: ListenerDef[] = [
	defineListener({
		event: entityDied,
		id: 'rc.leaves',
		run(world, { entity, killer }) {
			const hero = heroBehind(world, killer)
			if (!hero?.alive) return
			if (hunts(hero) && isBeast(entity)) world.heal(hero, hero.maxHealth * HUNTER.mends, hero)
			const left = LEAVES[entity.def.id]
			if (left) applyBuff(world, hero, left, LASTS, hero)
		}
	})
]

export const jungleHooks: HookDef[] = [
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.hunter',
		run(_world, event) {
			if (event.cancelled) return
			if (isBeast(event.source) && hunts(event.target)) event.amount *= 1 - HUNTER.spared
			else if (isBeast(event.target) && hunts(event.source)) event.amount *= 1 + HUNTER.more
		}
	}),
	// from a hero who falls they go to whoever felled it, whole again: asked while it still has them
	defineHook({
		hook: 'death',
		id: 'rc.passes',
		run(world, { entity, killer }) {
			const hero = heroBehind(world, killer)
			if (!hero?.alive || !entity.has(heroState)) return
			for (const gift of [LAMPLIGHT, MARROW]) if (hasBuff(entity, gift)) applyBuff(world, hero, gift, LASTS, hero)
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'rc.burn',
		run(world, { target, source, attack }) {
			if (!attack || !source || !target.alive || target.isStructure || !hasBuff(source, MARROW)) return
			applyBuff(world, target, 'rc.charred', 3, source)
		}
	}),
	// nobody is in the jungle yet when a match starts: each camp comes as it comes back, the first time at its hour
	defineHook({
		hook: 'mapCamp',
		id: 'rc.asleep',
		run(world, { camp }) {
			for (const id of camp.members) {
				const beast = world.entities.get(id)
				if (beast) world.kill(beast, undefined, false, 'removed')
			}
			camp.members = []
			camp.respawn = CLOCK.campsBack
			camp.clearedAt = CLOCK.camps - CLOCK.campsBack
		}
	})
]
