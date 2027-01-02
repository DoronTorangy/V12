/** Grin, the Spitejaw: it wears them down. Every hit leaves a tooth in, and at the end it tears them all out again */
import {
	at,
	type BuffDef,
	cooldownOf,
	defineHook,
	defineListener,
	edgeDistance,
	type EffectOf,
	type Entity,
	entityDied,
	exactMath,
	hasBuff,
	heroState,
	launchMissile,
	removeBuff,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, innate, self } from '../kit'
import type { HeroPart } from './part'

export const TEETH = 6
/** The part of the health it has left that each burning tooth costs it */
const COSTS = 0.015
const NEAR = 10
/** A torn-out tooth on its way home: how fast, how far to either side it hits, and the time between one and the next out of the same enemy */
const HOME = { speed: 13, radius: 0.55, every: 0.05, most: 48 } as const
const SPITS = 8

const unit: UnitTypeDef = {
	id: 'spitejaw',
	name: 'Grin',
	description: 'It has no use for a face. Its own teeth, burning, are what it spits.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'marksman'],
	stats: {
		health: 580,
		healthRegen: 1.2,
		mana: 320,
		manaRegen: 1.7,
		attackDamage: 54,
		attackSpeed: 0.72,
		attackRange: 5.8,
		armor: 24,
		magicResist: 30,
		moveSpeed: 4.25
	},
	sight: 13,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 7.5, projectileSpeed: 19 }],
	hero: {
		growth: {
			stats: { health: 92, mana: 40, attackDamage: 2.8, armor: 4, magicResist: 1.2, healthRegen: 0.12, manaRegen: 0.1 },
			percent: { attackSpeed: 0.036 }
		},
		learns: ['burningteeth', 'bile', 'onallfours', 'everylasttooth'],
		innate: 'sourspit'
	}
}

const abilities = [
	innate({
		id: 'sourspit',
		name: 'Sourspit',
		description: `Every hit leaves a tooth in for 6 seconds: that enemy is hurt 3% more by everybody for each, up to ${TEETH} teeth`,
		effects: [{ type: 'onHit', effects: [{ type: 'buff', buff: 'rc.tooth', stack: true }] }]
	}),
	self({
		id: 'burningteeth',
		name: 'Burning Teeth',
		description: 'On or off. While it is on, its attacks burn for 14, 22, 30 or 38 more, and each costs it a little of the health it has left',
		hotkey: 'Q',
		manaCost: 0,
		cooldown: 3,
		castTime: 0,
		// on for a fight, off after it
		ai: ({ enemies }, caster) => {
			const on = !!caster.buffs?.includes('rc.burningteeth')
			const fights =
				enemies.some((one) => (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < 7 ** 2) && caster.health > (caster.maxHealth ?? 0) * 0.3
			return on === fights ? null : { point: { x: caster.x, z: caster.z } }
		},
		effects: [{ type: 'toggle', buff: 'rc.burningteeth' }],
		passive: [
			{
				type: 'onHit',
				whileBuff: 'rc.burningteeth',
				effects: [{ type: 'damage', amount: [14, 22, 30, 38], scaling: { attackDamage: 0.1, abilityPower: 0.2 } }]
			}
		]
	}),
	along({
		id: 'bile',
		name: 'Bile',
		description: 'Spits a line of bile: {damage} to everybody in it. It stays on the ground for 4 seconds and slows by 25% to 40%',
		hotkey: 'W',
		range: SPITS,
		manaCost: [60, 65, 70, 75],
		cooldown: [13, 12, 11, 10],
		effects: [
			{
				type: 'missile',
				speed: 20,
				distance: SPITS,
				radius: 0.7,
				kinds: ['unit'],
				effects: [{ type: 'damage', amount: [60, 100, 140, 180], scaling: { attackDamage: 0.4, abilityPower: 0.5 } }]
			},
			{
				type: 'zone',
				shape: 'line',
				length: SPITS,
				width: 0.8,
				duration: 4,
				affects: 'enemies',
				effects: [{ type: 'buff', buff: 'rc.biled', shape: 'line', length: SPITS, width: 0.8, affects: 'enemies' }]
			}
		]
	}),
	self({
		id: 'onallfours',
		name: 'On All Fours',
		description: 'Drops down and runs for a second and a half, 50% to 80% faster and through everybody',
		hotkey: 'E',
		manaCost: 40,
		cooldown: [18, 16, 14, 12],
		castTime: 0,
		effects: [{ type: 'buff', buff: 'rc.allfours', on: 'caster' }]
	}),
	great(
		self({
			id: 'everylasttooth',
			name: 'Every Last Tooth',
			description:
				'Tears its teeth out of all enemies near: 85, 135 or 185 magic damage, and 22, 36 or 50 more for each tooth. The teeth fly home to it, wherever it goes, and each hurts everybody it passes for 12, 18 or 24. If a hero dies of it, half the cooldown is gone',
			hotkey: 'R',
			castTime: 0.3,
			// for a hero with a mouthful in them
			ai: ({ enemies, registry }, caster) =>
				enemies.some(
					(one) =>
						registry.unit(one.type).hero && (one.stacks?.['rc.tooth'] ?? 0) >= 4 && (one.x - caster.x) ** 2 + (one.z - caster.z) ** 2 < NEAR ** 2
				)
					? { point: { x: caster.x, z: caster.z } }
					: null,
			effects: [
				{
					type: 'damage',
					radius: NEAR,
					affects: 'enemies',
					ifBuff: 'rc.tooth',
					amount: [85, 135, 185],
					scaling: { attackDamage: 0.35, abilityPower: 0.45 },
					byStacks: { buff: 'rc.tooth', amount: [22, 36, 50] }
				}
				// (and out they come: the hook below)
			]
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.tooth',
		name: 'Sourspit',
		description: 'Hurt a little more by everybody, for each tooth',
		harmful: true,
		duration: 6,
		maxStacks: TEETH,
		perStack: true,
		stacking: 'refresh',
		stats: { incomingDamage: 0.03 }
	},
	{ id: 'rc.burningteeth', name: 'Burning Teeth', description: 'Its attacks burn, and cost it health', dispellable: false },
	{
		id: 'rc.biled',
		name: 'Bile',
		harmful: true,
		duration: 0.5,
		stacking: 'refresh',
		percent: { moveSpeed: [-0.25, -0.3, -0.35, -0.4] }
	},
	{ id: 'rc.allfours', name: 'On All Fours', duration: 1.5, phasing: true, percent: { moveSpeed: [0.5, 0.6, 0.7, 0.8] } }
]

/** What a tooth does to whoever it passes on its way. It is on its way back from the start, and touches nobody twice */
const TOOTH: EffectOf<'missile'> = {
	type: 'missile',
	speed: HOME.speed,
	radius: HOME.radius,
	returns: true,
	hitsOnReturn: true,
	kinds: ['unit'],
	effects: [{ type: 'damage', amount: [12, 18, 24], scaling: { attackDamage: 0.05, abilityPower: 0.05 } }],
	// (nothing but the moment it is back in its jaw)
	onEnd: []
}

/** The teeth in somebody come out and set off for its jaw, one after another */
function tears(world: World, grin: Entity, from: Entity, level: number): void {
	const teeth = from.buffs.find(({ id }) => id === 'rc.tooth')?.stacks ?? 0
	if (!teeth) return
	removeBuff(world, from, 'rc.tooth')
	const ability = world.registry.ability('sourspit')
	for (let i = 0; i < teeth && world.missiles.length < HOME.most; i++) {
		const turn = i * 2.4
		const origin = { x: from.pos.x + exactMath.sin(turn) * 0.6, z: from.pos.z + exactMath.cos(turn) * 0.6 }
		for (const tooth of launchMissile({ world, caster: grin, ability, level, origin, point: grin.pos }, TOOTH)) {
			tooth.returning = true
			tooth.left = Infinity
			tooth.delay = tooth.forms = i * HOME.every
			tooth.hit = new Set([from.id])
		}
	}
}

export const grin: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs,
	hooks: [
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.grin.burns',
			run(_world, { attacker, cancelled }) {
				// a part of what is left, so that it never dies of its own teeth
				if (!cancelled && attacker.def.id === unit.id && hasBuff(attacker, 'rc.burningteeth')) attacker.health *= 1 - COSTS
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.grin.tears',
			run(world, { caster, ability, level }) {
				if (ability.id !== 'everylasttooth') return
				for (const one of [...world.spatial.query(caster.pos.x, caster.pos.z, NEAR + 1, [])])
					if (one.alive && world.areEnemies(caster.owner, one.owner) && edgeDistance(caster, one) <= NEAR) tears(world, caster, one, level)
			}
		})
	],
	listeners: [
		defineListener({
			id: 'rc.grin.again',
			event: entityDied,
			run(world, { entity, killer, cause }) {
				// (`sourspit`: of a tooth on its way home)
				if ((cause?.ability !== 'everylasttooth' && cause?.ability !== 'sourspit') || killer?.def.id !== unit.id) return
				const state = killer.abilities.find(({ id }) => id === 'everylasttooth')
				if (!state) return
				// the dead give theirs back as well
				if (killer.alive) tears(world, killer, entity, state.level)
				if (!entity.has(heroState)) return
				// once, however many die of it: no more than half of the whole is left
				const whole = cooldownOf(world, killer, at(world.registry.ability(state.id).cooldown, state.level))
				state.cooldown = Math.min(state.cooldown, whole / 2)
			}
		})
	]
}
