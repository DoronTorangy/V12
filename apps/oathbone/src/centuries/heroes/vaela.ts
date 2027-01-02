/** Vaela, the Krakenbride: a mage who holds ground. Whoever stays where she wants them gets wet, and what is below comes for the wet */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	type EffectDef,
	exactMath,
	type Entity,
	hasBuff,
	heroState,
	madeBy,
	proxiesOf,
	statsOf,
	summoned,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { along, great, innate, spot } from '../kit'
import type { HeroPart } from './part'

/** An arm that fights, and one that only comes up to strike */
const ARM = 'rc.krakenarm'
const STRIKES = 'rc.strikingarm'
/** The part of their attacks that goes wide in the ink */
const MISSES = 0.6

/** The great one: it stands where it rose, and slams. How long a strip it falls on, how wide to either side, and how long it takes to come down */
const GREAT = 'rc.greatarm'
const SLAM = { length: 9, width: 1.2, beside: 2.5, falls: 0.55, rests: 1.15 }
/** When the great arm is up again, to slam once more */
const rested = defineComponent<{ at: number }>({ id: 'rc.rested' })

const unit: UnitTypeDef = {
	id: 'krakenbride',
	name: 'Vaela',
	description: 'Orsen’s daughter, wed to what lies under the harbor so that it would leave the harbor alone.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'mage'],
	stats: {
		health: 570,
		healthRegen: 1,
		mana: 430,
		manaRegen: 2.4,
		attackDamage: 51,
		attackSpeed: 0.63,
		attackRange: 5.9,
		armor: 23,
		magicResist: 30,
		moveSpeed: 4.2
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8, projectileSpeed: 16 }],
	hero: {
		growth: {
			stats: { health: 95, mana: 48, attackDamage: 3, armor: 4, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.14 },
			percent: { attackSpeed: 0.015 }
		},
		learns: ['blackwater', 'grasp', 'inkcloud', 'krakenrise'],
		innate: 'wedbelow'
	}
}

/** One more wet mark, on whom an ability of hers reached; each says it once a cast, however often it hurts */
const wets = (area: Pick<EffectDef, 'radius' | 'affects' | 'shape' | 'length' | 'width'> = {}): EffectDef => ({
	type: 'buff',
	buff: 'rc.wet',
	stack: true,
	...area
})

const STRIP = { shape: 'line', length: SLAM.length, width: SLAM.width, affects: 'enemies' } as const
/** What one fall of the great arm does, from its root the way it falls */
const slam: EffectDef[] = [
	{ type: 'damage', amount: [115, 180, 245], scaling: { abilityPower: 0.45 }, ...STRIP },
	{ type: 'buff', buff: 'rc.thrown', duration: 0.75, ...STRIP },
	{ type: 'buff', buff: 'rc.slowed', duration: 1.5, ...STRIP, width: SLAM.beside },
	wets(STRIP)
]

const abilities = [
	innate({
		id: 'wedbelow',
		name: 'Wed Below',
		description:
			'Her abilities leave a wet mark for 6 seconds. At the third an arm comes up and strikes that enemy: 40 damage and 9 for each of her levels, and a third of her magic power',
		effects: []
	}),
	along({
		id: 'blackwater',
		name: 'Black Water',
		description: 'A spear of dark water through everybody in line: {damage} up close, and up to two thirds more at its far end',
		hotkey: 'Q',
		range: 9,
		manaCost: [50, 60, 70, 80],
		cooldown: [7, 6.5, 6, 5.5],
		effects: [
			{
				type: 'missile',
				speed: 18,
				distance: 9,
				radius: 0.6,
				effects: [{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.55 }, byDistance: { per: 0.075, most: 1.67 } }, wets()]
			}
		]
	}),
	spot({
		id: 'grasp',
		name: 'Grasp',
		description: 'Two arms come up and fight there for 8 seconds. As they come, {damage} to enemies on that spot',
		hotkey: 'W',
		range: 6.5,
		manaCost: [70, 80, 90, 100],
		cooldown: [16, 15, 14, 13],
		effects: [
			{ type: 'damage', amount: [60, 90, 120, 150], scaling: { abilityPower: 0.4 }, radius: 2, affects: 'enemies' },
			wets({ radius: 2, affects: 'enemies' }),
			{ type: 'spawn', unit: ARM, duration: 8, ring: { count: 2, radius: 1.4 } }
		]
	}),
	spot({
		id: 'inkcloud',
		name: 'Inkcloud',
		description: 'A cloud of ink for 4 seconds: enemies in it are slow, and most of their attacks miss. {damage} to who comes into it',
		values: { damage: { amount: [60, 90, 120, 150], scaling: { abilityPower: 0.4 } } },
		hotkey: 'E',
		range: 7.5,
		manaCost: 70,
		cooldown: [16, 15, 14, 13],
		effects: [
			{
				type: 'zone',
				radius: 2.8,
				duration: 4,
				affects: 'enemies',
				effects: [{ type: 'buff', buff: 'rc.inked', radius: 2.8, affects: 'enemies' }],
				onEnter: [{ type: 'damage', amount: [60, 90, 120, 150], scaling: { abilityPower: 0.4 } }, wets()]
			}
		]
	}),
	great(
		spot({
			id: 'krakenrise',
			name: 'Krakenrise',
			description:
				'An arm as thick as a tower rises where she points and slams down along the line she draws from there: {damage}, and whoever is under it is thrown into the air. Enemies beside it are slowed. Press again, twice within 6 seconds: it slams from the same root, whichever way she points',
			hotkey: 'R',
			target: 'vector',
			range: 8,
			castTime: 0.5,
			aim: { shape: 'line', length: SLAM.length, width: SLAM.width },
			effects: [{ type: 'after', delay: SLAM.falls, effects: slam }],
			recast: {
				window: 6,
				count: 2,
				// (wherever she points: it is the way that counts, from where the arm stands)
				target: 'point',
				range: 60,
				cooldown: 'first',
				effects: [{ type: 'after', delay: SLAM.falls, effects: slam, origin: { proxy: GREAT, pick: 'newest' } }]
			}
		})
	),
	// ---- what the great arm does itself, for all to see: what it hits is hers, and told above
	innate({
		id: 'rc.armslams',
		name: 'Krakenrise',
		description: 'It slams down',
		target: 'direction',
		castTime: SLAM.falls,
		effects: []
	})
]

const buffs: BuffDef[] = [
	{
		id: 'rc.wet',
		name: 'Wed Below',
		description: 'At the third mark an arm comes up',
		harmful: true,
		duration: 6,
		stacking: 'refresh',
		maxStacks: 3,
		onMaxStacks: [
			{ type: 'removeBuff', buff: 'rc.wet' },
			{ type: 'spawn', unit: STRIKES, duration: 1.2 },
			{ type: 'damage', amount: 40, scaling: { level: 9, abilityPower: 0.33 } }
		]
	},
	{
		id: 'rc.inked',
		name: 'Inked',
		description: 'Slow, and most attacks miss',
		harmful: true,
		duration: 0.5,
		stacking: 'refresh',
		percent: { moveSpeed: [-0.25, -0.3, -0.35, -0.4] }
	},
	{
		id: 'rc.armstrong',
		name: 'Of the deep',
		dispellable: false,
		stats: { health: [0, 90, 180, 270], attackDamage: [0, 12, 24, 36] },
		change: (world, _arm, { source }) => {
			const bride = world.get(source)
			return bride && { stats: { attackDamage: statsOf(world, bride).abilityPower * 0.15 } }
		}
	}
]

const arm = (id: string, more: Partial<UnitTypeDef>): UnitTypeDef => ({
	id,
	name: 'Arm',
	kind: 'unit',
	radius: 0.45,
	tags: ['arm'],
	stats: { health: 280, attackDamage: 28, attackSpeed: 0.7, attackRange: 2, armor: 20, magicResist: 20 },
	sight: 6,
	supply: 0,
	corpse: false,
	...more
})

/** An arm is as strong as Grasp is learnt, and what it kills is hers */
function grow(world: World, one: Entity): void {
	for (const bride of world.index.with(heroState, one.owner)) {
		if (bride.def.id !== unit.id) continue
		one.set(summoned, { by: bride.id })
		applyBuff(world, one, 'rc.armstrong', Infinity, bride, Math.max(bride.abilities.find(({ id }) => id === 'grasp')?.level ?? 1, 1))
	}
}

/** The arm that stands for her now, if one does */
export const greatArm = (world: World, bride: Entity): Entity | undefined =>
	proxiesOf({ world, caster: bride, point: bride.pos }, { proxy: GREAT, pick: 'newest' })[0]

/** The great arm comes up where she pointed, or is up already, and falls the way she drew */
function slams(world: World, bride: Entity, root: Vec2 | undefined, towards: Vec2): void {
	const great = root
		? world.spawn(
				GREAT,
				bride.owner,
				{ x: root.x, z: root.z },
				{ lifetime: SLAM.falls + 7, facing: exactMath.atan2(towards.x - root.x, towards.z - root.z) }
			)
		: greatArm(world, bride)
	if (!great) return
	if (root) great.set(madeBy, { by: bride.id, ability: 'krakenrise', level: 1 })
	great.set(rested, { at: world.time + SLAM.rests })
	world.issue({ type: 'cast', player: great.owner, entities: [great.id], ability: 'rc.armslams', point: { x: towards.x, z: towards.z } })
}

/** The arm she may slam with again now: up, and not just fallen */
export const risenArm = (world: World, bride: Entity): Entity | undefined => {
	const great = greatArm(world, bride)
	return great && world.time >= (great.get(rested)?.at ?? 0) ? great : undefined
}

export const vaela: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	units: [
		arm(ARM, { attacks: [{ damagePoint: 0.45, acquisitionRange: 3 }], bounty: [10, 10], xp: 15 }),
		arm(STRIKES, { stats: { health: 1 }, sight: 1, invulnerable: true, ignored: true }),
		arm(GREAT, { name: 'Krakenrise', radius: 0.9, stats: { health: 1 }, abilities: ['rc.armslams'], invulnerable: true, ignored: true })
	],
	components: [rested],
	looksAs: { [ARM]: 'krakenarm', [STRIKES]: 'krakenarm', [GREAT]: 'krakenarm' },
	hooks: [
		defineHook({
			hook: 'spawn',
			id: 'rc.vaela.arms',
			run(world, one) {
				if (one.def.id === ARM) grow(world, one)
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.vaela.slams',
			run(world, { caster, ability, point }) {
				if (ability.id !== 'krakenrise') return
				const first = ability.target === 'vector'
				slams(world, caster, first ? point : undefined, (first && caster.abilities.find(({ id }) => id === 'krakenrise')?.to) || point)
			}
		}),
		defineHook({
			hook: 'canCast',
			id: 'rc.vaela.rests',
			run(world, event) {
				if (event.ability.id !== 'krakenrise' || !event.caster.abilities.find(({ id }) => id === 'krakenrise')?.recast) return
				const great = greatArm(world, event.caster)
				if (!great) event.cancel('It has gone down again')
				else if (world.time < (great.get(rested)?.at ?? 0)) event.cancel('The arm is still down')
			}
		}),
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.vaela.ink',
			run(world, event) {
				if (event.attacker.buffs.length && hasBuff(event.attacker, 'rc.inked') && world.rng.next() < MISSES) event.miss = true
			}
		})
	]
}
