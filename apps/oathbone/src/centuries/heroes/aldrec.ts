/** Aldrec, the Unmourned: slow and heavy. The nearer he is to death, the wider and the harder he strikes */
import {
	type AbilityDef,
	attackStarted,
	type BuffDef,
	castStarted,
	defineComponent,
	defineHook,
	defineListener,
	edgeDistance,
	type EffectDef,
	effectHeading,
	type Entity,
	type EntityId,
	exactMath,
	hasBuff,
	heroState,
	landEffects,
	summoned,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate, self } from '../kit'
import type { HeroPart } from './part'

/** How much harder he strikes with nothing left, and what a blow does to those beside the one it was for: how far, and which part of it */
const BALLAST = { harder: 0.4, reach: 0.6, wider: 1.6, part: 0.25, more: 0.35 }
/** Keelcut: how far it reaches, and from where on it is the edge that strikes */
const SWEEP = { length: 4.2, edge: 2.7, angle: 2.8 }
const inner = { amount: [60, 95, 130, 165], scaling: { attackDamage: 0.6 } }
const edge = { amount: [95, 145, 195, 245], scaling: { attackDamage: 0.95 } }
export const GUARD = 'rc.drownedguard'
/** On Your Knees: the hall before him, how long it is, how far it goes to either side, and how long it stands */
export const HALL = { length: 9, half: 2.5, seconds: 3 } as const
const bows = { amount: [200, 300, 400], scaling: { abilityPower: 0.7, attackDamage: 0.5 } }
const BOWS: EffectDef[] = [
	{ type: 'damage', ...bows },
	{ type: 'buff', buff: 'rc.kneeling' }
]
/** On who raised a hand in the hall: whose hall it is, and of which rank, until they are down on their knees */
const defied = defineComponent<{ to: EntityId; level: number }>({ id: 'rc.defied', index: true })

/** The computer's way with an ability that reaches so far: at the nearest enemy, or the nearest hero, and not at all with nobody there */
export const atNearest =
	(reach: number, whom: 'heroes' | 'all' = 'heroes'): NonNullable<AbilityDef['ai']> =>
	({ enemies, registry }, caster) => {
		let [best, least] = [undefined as (typeof enemies)[number] | undefined, reach * reach]
		for (const one of enemies) {
			const far = (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2
			if (far > least || (whom === 'heroes' && !registry.unit(one.type).hero)) continue
			best = one
			least = far
		}
		return best ? { point: { x: best.x, z: best.z }, target: best.id } : null
	}

/** The same for one cast on the spot: where the caster stands, with somebody so near */
export const withNear =
	(reach: number, whom: 'heroes' | 'all' = 'heroes'): NonNullable<AbilityDef['ai']> =>
	(view, caster, level) =>
		atNearest(reach, whom)(view, caster, level) ? { point: { x: caster.x, z: caster.z } } : null

const lost = (one: Entity) => 1 - Math.min(one.health / one.maxHealth, 1)

const unit: UnitTypeDef = {
	id: 'aldrec',
	name: 'Aldrec',
	description: 'Once a good king. He went down with his ships, and now does as he is told.',
	kind: 'unit',
	radius: 0.6,
	tags: ['hero', 'fighter'],
	stats: {
		health: 650,
		healthRegen: 1.7,
		mana: 290,
		manaRegen: 1.5,
		attackDamage: 66,
		attackSpeed: 0.58,
		attackRange: 1.4,
		armor: 34,
		magicResist: 32,
		moveSpeed: 4.15
	},
	sight: 13,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 6 }],
	hero: {
		growth: {
			stats: { health: 102, mana: 40, attackDamage: 4, armor: 4.2, magicResist: 1.5, healthRegen: 0.16, manaRegen: 0.1 },
			percent: { attackSpeed: 0.015 }
		},
		learns: ['keelcut', 'drownedlung', 'kingsword', 'knee'],
		innate: 'ballast'
	}
}

const abilities = [
	innate({
		id: 'ballast',
		name: 'Ballast',
		description:
			'The less health he has, the wider and harder his blows: up to 40% more, and up to 60% of it to everybody within 2.2 cells of whoever he strikes',
		effects: []
	}),
	along({
		id: 'keelcut',
		name: 'Keelcut',
		description:
			'A great slow sweep: {inner} physical damage to all before him, and {edge} to whoever the outer edge meets. Each hero it meets gives him back an eighth of the health he has lost',
		values: { inner, edge },
		hotkey: 'Q',
		range: SWEEP.length,
		manaCost: [45, 50, 55, 60],
		cooldown: [9, 8, 7, 6],
		castTime: 0.7,
		aim: { shape: 'cone', length: SWEEP.length, angle: SWEEP.angle },
		ai: atNearest(SWEEP.length, 'all'),
		effects: [
			{
				type: 'if',
				shape: 'cone',
				length: SWEEP.length,
				angle: SWEEP.angle,
				affects: 'enemies',
				target: ({ effect }, one) => {
					const { x, z } = effect!.caster.pos
					return (one.pos.x - x) ** 2 + (one.pos.z - z) ** 2 >= SWEEP.edge ** 2
				},
				effects: [
					{ type: 'damage', ...edge, damageType: 'physical' },
					{
						type: 'heal',
						on: 'caster',
						// a wave is not worth what a hero is
						amount: ({ effect }) => {
							// (asked for its words, it has nobody it lands on)
							if (!effect) return 0
							const { caster, target } = effect
							return lost(caster) * caster.maxHealth * (target?.has(heroState) ? 0.125 : 0.015)
						}
					}
				],
				otherwise: [{ type: 'damage', ...inner, damageType: 'physical' }]
			}
		]
	}),
	foe({
		id: 'drownedlung',
		name: 'Drowned Lung',
		description: 'The harbor comes up in one enemy: {damage} magic damage over 4 seconds',
		values: { damage: { amount: [88, 140, 192, 244], scaling: { abilityPower: 0.8, attackDamage: 0.4 } } },
		hotkey: 'W',
		range: 5.5,
		manaCost: [60, 65, 70, 75],
		cooldown: [13, 12, 11, 10],
		castTime: 0.4,
		ai: atNearest(6.5),
		effects: [{ type: 'buff', buff: 'rc.drowning' }]
	}),
	self({
		id: 'kingsword',
		name: 'King’s Word',
		description: 'Two drowned guards get up beside him and fight for 10 seconds, and all three walk a quarter faster',
		hotkey: 'E',
		manaCost: [70, 75, 80, 85],
		cooldown: [24, 22, 20, 18],
		castTime: 0.3,
		effects: [
			{ type: 'buff', buff: 'rc.ordered', on: 'caster' },
			{ type: 'summon', unit: GUARD, count: 2, lifetime: 10, spread: 1.4 },
			{
				// (a moment later: who has only just got up is not found yet)
				type: 'after',
				delay: 0.1,
				effects: [
					{
						type: 'buff',
						buff: 'rc.guarding',
						radius: 4,
						affects: 'allies',
						where: ({ effect }, one) => one.def.id === GUARD && one.get(summoned)?.by === effect!.caster.id
					}
				]
			}
		]
	}),
	great(
		along({
			id: 'knee',
			name: 'On Your Knees',
			description:
				'His drowned hall stands up ahead of him for 3 seconds. Whoever attacks or casts in it is forced to kneel for 1.25 seconds, once, and takes {damage}. Whoever keeps still is only slower by 30%',
			values: { damage: bows },
			hotkey: 'R',
			range: HALL.length,
			castTime: 0.6,
			aim: { shape: 'line', length: HALL.length, width: HALL.half },
			ai: atNearest(HALL.length - 1),
			effects: [
				{
					type: 'zone',
					shape: 'rect',
					length: HALL.length,
					width: HALL.half,
					duration: HALL.seconds,
					affects: 'enemies',
					// (who raises a hand in it is seen to in code)
					effects: [{ type: 'buff', buff: 'rc.inhall', shape: 'rect', length: HALL.length, width: HALL.half, affects: 'enemies' }]
				}
			]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.drowning',
		name: 'Drowned Lung',
		description: 'The harbor is in its lungs',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		onTick: {
			every: 0.5,
			effects: [{ type: 'damage', amount: [11, 17.5, 24, 30.5], scaling: { abilityPower: 0.1, attackDamage: 0.05 } }]
		}
	},
	{ id: 'rc.ordered', name: 'King’s Word', duration: 10, stacking: 'refresh', percent: { moveSpeed: 0.25 } },
	{
		// what they are worth goes by the rank of the word that raised them
		id: 'rc.guarding',
		name: 'King’s Word',
		duration: 10,
		stats: { health: [0, 130, 260, 390], attackDamage: [0, 12, 24, 36] },
		percent: { moveSpeed: 0.25 }
	},
	{
		id: 'rc.kneeling',
		name: 'On its knees',
		harmful: true,
		duration: 1.25,
		stacking: 'refresh',
		stun: true,
		onEnd: [{ type: 'buff', buff: 'rc.risen' }]
	},
	{
		id: 'rc.inhall',
		name: 'On Your Knees',
		description: 'Attack or cast in here, and kneel',
		harmful: true,
		duration: 0.4,
		stacking: 'refresh',
		percent: { moveSpeed: -0.3 }
	},
	{ id: 'rc.risen', name: 'Getting up', harmful: true, duration: 2, stacking: 'refresh', percent: { moveSpeed: -0.4 } }
]

/** The hall of an enemy somebody stands in */
function hallOver(world: World, one: Entity) {
	return world.zones.find(({ ability, caster, heading = 0, x, z }) => {
		if (ability.id !== 'knee' || !world.areEnemies(caster.owner, one.owner)) return false
		const [dx, dz] = [one.pos.x - x, one.pos.z - z]
		const [sin, cos] = [exactMath.sin(heading), exactMath.cos(heading)]
		return Math.abs(dx * sin + dz * cos) <= HALL.length / 2 + one.def.radius && Math.abs(dx * cos - dz * sin) <= HALL.half + one.def.radius
	})
}
/** Somebody raises a hand: in a hall they are on their knees for it a moment later, unless they have been */
function raises(world: World, one: Entity): void {
	if (!world.zones.length || !one.alive || one.def.invulnerable || one.def.kind !== 'unit') return
	if (hasBuff(one, 'rc.kneeling') || hasBuff(one, 'rc.risen')) return
	const hall = hallOver(world, one)
	if (hall) one.set(defied, { to: hall.caster.id, level: hall.level })
}

export const aldrec: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	units: [
		{
			id: GUARD,
			name: 'Drowned Guard',
			kind: 'unit',
			radius: 0.45,
			tags: ['called'],
			corpse: false,
			supply: 0,
			bounty: [10, 10],
			xp: 15,
			sight: 7,
			stats: { health: 340, attackDamage: 24, attackSpeed: 0.8, attackRange: 0.7, armor: 20, magicResist: 15, moveSpeed: 4.2 },
			attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }]
		}
	],
	looksAs: { [GUARD]: 'fleshhook' },
	components: [defied],
	listeners: [
		defineListener({ id: 'rc.aldrec.strikes', event: attackStarted, run: (world, { attacker }) => raises(world, attacker) }),
		defineListener({ id: 'rc.aldrec.casts', event: castStarted, run: (world, { caster }) => raises(world, caster) })
	],
	systems: [
		{
			name: 'rc.aldrec.kneels',
			update(world) {
				for (const one of [...world.index.with(defied)]) {
					const { to, level } = one.get(defied)!
					one.remove(defied)
					const aldrec = world.get(to)
					if (!one.alive || !aldrec) continue
					const ability = world.registry.ability('knee')
					landEffects({ world, caster: aldrec, ability, level, target: one, point: { x: one.pos.x, z: one.pos.z } }, BOWS)
				}
			}
		}
	],
	hooks: [
		defineHook({
			hook: 'beforeCast',
			id: 'rc.aldrec.hall',
			run(world, { ability, caster, level, point }) {
				if (ability.id !== 'knee') return
				// (the middle of it, wherever it was pointed)
				const way = effectHeading({ world, caster, ability, level, point })
				point.x = caster.pos.x + (exactMath.sin(way) * HALL.length) / 2
				point.z = caster.pos.z + (exactMath.cos(way) * HALL.length) / 2
			}
		}),
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.aldrec.ballast',
			// after everything that changes the blow: those beside take their part of what it came to
			priority: 10,
			run(world, event) {
				const { attacker, target } = event
				if (attacker.def.id !== unit.id || event.cancelled || event.miss || !target) return
				const light = lost(attacker)
				event.damage *= 1 + BALLAST.harder * light
				const reach = BALLAST.reach + BALLAST.wider * light
				const damage = event.damage * (BALLAST.part + BALLAST.more * light)
				for (const one of world.spatial.query(target.pos.x, target.pos.z, reach + target.def.radius + 1, [])) {
					if (one === target || !one.alive || one.hidden || one.isResource || !world.areEnemies(attacker.owner, one.owner)) continue
					if (edgeDistance(target, one) > reach) continue
					world.damage(one, damage, attacker, { damageType: event.type, crit: event.crit, tags: ['cleave'] })
				}
			}
		})
	]
}
