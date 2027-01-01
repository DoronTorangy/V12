/** Fusewick: hits from very far. Whatever he does, every fourth time something of it is left lying, lit */
import {
	applyBuff,
	type BuffDef,
	defineHook,
	type EffectDef,
	type Entity,
	launchMissile,
	madeBy,
	removeBuff,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { along, great, innate, pile, spot } from '../kit'
import type { HeroPart } from './part'

const KEG = 'rc.keg'
const CHARGE = 'rc.charge'
/** Of attacks and abilities, each of these drops a charge */
const FOURTH = 4
/** The crate: so many rockets besides the one where he aimed, one after another, all over so wide a place */
const CRATE = { more: 11, every: 0.12, wide: 3.6 }

/** About where he stands, wherever he aimed: an open cone goes off from the caster, a circle lies where it was aimed */
const ROUND_HIM = { shape: 'cone', length: 2.4, angle: 6.28, affects: 'enemies' } as const

const unit: UnitTypeDef = {
	id: 'fusewick',
	name: 'Fusewick',
	description: 'Half as tall as the rest and twice as loud, because somebody has to be.',
	kind: 'unit',
	radius: 0.45,
	tags: ['hero', 'mage'],
	stats: {
		health: 545,
		healthRegen: 0.9,
		mana: 440,
		manaRegen: 2.5,
		attackDamage: 53,
		attackSpeed: 0.64,
		attackRange: 6.3,
		armor: 21,
		magicResist: 30,
		moveSpeed: 4.2
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 8, projectileSpeed: 17 }],
	hero: {
		growth: {
			stats: { health: 90, mana: 50, attackDamage: 3.1, armor: 3.9, magicResist: 1.2, healthRegen: 0.1, manaRegen: 0.15 },
			percent: { attackSpeed: 0.018 }
		},
		learns: ['squib', 'kegtoss', 'rockethop', 'grandfinale'],
		innate: 'shortfuse'
	}
}

const rocket = (delay: number): EffectDef & { type: 'missile' } => ({
	type: 'missile',
	toPoint: true,
	distance: 40,
	radius: 1.7,
	delay,
	arc: { height: 5, time: 0.9 },
	effects: [{ type: 'damage', amount: [60, 95, 130], scaling: { abilityPower: 0.2 } }]
})
/** What a squib that was the fourth leaves where it went off */
const leaves: EffectDef = {
	type: 'if',
	caster: { buff: 'rc.squibfuse' },
	effects: [
		{ type: 'spawn', unit: CHARGE },
		{ type: 'removeBuff', buff: 'rc.squibfuse', on: 'caster' }
	]
}

const abilities = [
	innate({
		id: 'shortfuse',
		name: 'Short Fuse',
		description:
			'Every fourth attack or ability drops a small charge by its target. A second later: 25 damage and 7 for each of his levels, and a quarter of his magic power',
		effects: []
	}),
	along({
		id: 'squib',
		name: 'Squib',
		description: 'A rocket that goes off at the first enemy it meets: {damage} to all near. It flies farther than anybody can see alone',
		hotkey: 'Q',
		range: 18,
		manaCost: [55, 65, 75, 85],
		cooldown: [9, 8, 7, 6],
		castTime: 0.35,
		effects: [
			{
				type: 'missile',
				speed: 20,
				distance: 18,
				radius: 0.45,
				pierce: false,
				effects: [{ type: 'damage', amount: [75, 120, 165, 210], scaling: { abilityPower: 0.65 }, radius: 1.8, affects: 'enemies' }, leaves],
				onEnd: [leaves]
			}
		]
	}),
	spot({
		id: 'kegtoss',
		name: 'Keg Toss',
		description:
			'Three kegs with lit fuses. One goes off when an enemy comes near, or after 6 seconds, and sets off the next: {damage} to all near each',
		// (what a keg does is the keg's own ability, so the words cannot find it in this one)
		values: { damage: { amount: [35, 55, 75, 95], scaling: { abilityPower: 0.25 } } },
		hotkey: 'W',
		range: 7.5,
		manaCost: [70, 80, 90, 100],
		cooldown: [14, 13, 12, 11],
		effects: [
			{
				type: 'missile',
				toPoint: true,
				distance: 9,
				radius: 0.1,
				arc: { height: 2.5, time: 0.5 },
				onEnd: [{ type: 'spawn', unit: KEG, duration: 6, ring: { count: 3, radius: 1.2 } }]
			}
		]
	}),
	spot({
		id: 'rockethop',
		name: 'Rocket Hop',
		description: 'Lights one under himself: {damage} to those near, who are thrown back, and he is over there',
		hotkey: 'E',
		range: 6,
		manaCost: 60,
		cooldown: [18, 16, 14, 12],
		castTime: 0.1,
		effects: [
			{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.45 }, ...ROUND_HIM },
			{ type: 'knockback', distance: 2, speed: 10, ...ROUND_HIM },
			{ type: 'dash', distance: 6, speed: 14, leap: 3 }
		]
	}),
	great(
		spot({
			id: 'grandfinale',
			name: 'Grand Finale',
			description: 'The whole crate at once: twelve rockets come down all over a place, {damage} to all round each',
			hotkey: 'R',
			range: 13,
			castTime: 0.5,
			// (the rest of the crate comes down where chance has it: `crate`)
			effects: [rocket(0)]
		})
	),
	// ---- what goes off by itself
	innate({
		id: 'rc.kegburst',
		name: 'Keg',
		description: 'Goes off',
		target: 'none',
		maxLevel: 4,
		effects: [{ type: 'damage', amount: [35, 55, 75, 95], scaling: { abilityPower: 0.25 }, radius: 2, affects: 'enemies' }]
	}),
	innate({ id: 'rc.kegtouched', name: 'Keg', description: 'Somebody came too near', target: 'none', effects: [] }),
	innate({
		id: 'rc.chargeburst',
		name: 'Short Fuse',
		description: 'Goes off',
		target: 'none',
		effects: [{ type: 'damage', amount: 25, scaling: { level: 7, abilityPower: 0.25 }, radius: 1.7, affects: 'enemies', kinds: ['unit'] }]
	})
]

const buffs: BuffDef[] = [
	{
		id: 'rc.fuse',
		name: 'Short Fuse',
		description: 'After three, the next attack or ability drops a charge',
		maxStacks: FOURTH - 1,
		dispellable: false
	},
	{ id: 'rc.squibfuse', name: 'Short Fuse', description: 'The squib in the air leaves a charge', duration: 3, dispellable: false }
]

/** One more attack or ability of his; true for the fourth */
function counted(world: World, wick: Entity): boolean {
	const before = wick.buffs.find(({ id }) => id === 'rc.fuse')?.stacks ?? 0
	if (before + 1 < FOURTH) {
		pile(world, wick, 'rc.fuse', before + 1)
		return false
	}
	removeBuff(world, wick, 'rc.fuse')
	return true
}

function drop(world: World, wick: Entity, at: Vec2): void {
	world.spawn(CHARGE, wick.owner, { x: at.x, z: at.z }).set(madeBy, { by: wick.id, ability: 'shortfuse', level: 1 })
}

/** All but the first rocket of the crate */
function crate(world: World, caster: Entity, level: number, point: Vec2): void {
	const ability = world.registry.ability('grandfinale')
	for (let i = 1; i <= CRATE.more; i++) {
		const [x, z] = [world.rng.range(-1, 1), world.rng.range(-1, 1)]
		// (a square drawn in to a circle)
		const far = CRATE.wide * (x * x + z * z > 1 ? 0.7 : 1)
		launchMissile({ world, caster, ability, level, point: { x: point.x + x * far, z: point.z + z * far } }, rocket(i * CRATE.every))
	}
}

const lit = (id: string, name: string, more: Partial<UnitTypeDef>): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	radius: 0.3,
	tags: ['thing'],
	stats: { health: 30 },
	sight: 2,
	ignored: true,
	supply: 0,
	corpse: false,
	...more
})

export const fusewick: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	units: [
		// (touched it is gone, and gone it bursts: the touch itself does nothing, or it would hurt twice)
		lit(KEG, 'Keg', { trigger: { ability: 'rc.kegtouched', radius: 1.2, arm: 0.5 }, burst: { ability: 'rc.kegburst', chain: 2.8 } }),
		lit(CHARGE, 'Charge', { radius: 0.2, lifetime: 1, invulnerable: true, burst: { ability: 'rc.chargeburst' } })
	],
	looksAs: { [KEG]: 'powderkeg', [CHARGE]: 'powderkeg' },
	hooks: [
		defineHook({
			hook: 'afterDamage',
			id: 'rc.fusewick.attacks',
			run(world, { attack, source, target }) {
				if (attack && source?.def.id === unit.id && source.alive && counted(world, source)) drop(world, source, target.pos)
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.fusewick.casts',
			run(world, { caster, ability, level, point }) {
				if (caster.def.id !== unit.id) return
				if (ability.id === 'grandfinale') crate(world, caster, level, point)
				if (!unit.hero!.learns.includes(ability.id) || !counted(world, caster)) return
				// a squib's is where it goes off; a hop's where he was, as those it is for were near him
				if (ability.id === 'squib') applyBuff(world, caster, 'rc.squibfuse', undefined, caster)
				else drop(world, caster, ability.id === 'rockethop' ? caster.pos : point)
			}
		})
	]
}
