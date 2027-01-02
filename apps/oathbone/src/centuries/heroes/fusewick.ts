/** Fusewick: hits from very far. Whatever he does, every fourth time something of it is left lying, lit */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	type EffectDef,
	endRecast,
	exactMath,
	type Entity,
	hasBuff,
	madeBy,
	type Missile,
	removeBuff,
	removeMissile,
	runEffects,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { along, great, innate, pile, spot } from '../kit'
import type { HeroPart } from './part'

const KEG = 'rc.keg'
const CHARGE = 'rc.charge'
const CHARGED = { amount: 25, scaling: { level: 7, abilityPower: 0.25 } }
/** Of attacks and abilities, each of these drops a charge */
const FOURTH = 4
/** The rocket: how fast, for how long, how quickly it turns; and the fireworks in it, one after another on along its way */
const FINALE = { speed: 7.5, seconds: 4, turns: 2.4, bursts: 7, apart: 1.45, every: 0.11, wide: 1.8 } as const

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

/** What one firework of the rocket does: the first is the largest */
const firework = (i: number): EffectDef => ({
	type: 'after',
	delay: 0.02 + i * FINALE.every,
	impact: i ? 'rc.finalenext' : 'rc.finalefirst',
	effects: [
		{
			type: 'damage',
			amount: i ? [55, 85, 115] : [130, 200, 270],
			scaling: { abilityPower: i ? 0.18 : 0.45 },
			radius: i ? FINALE.wide : FINALE.wide + 0.5,
			affects: 'enemies'
		}
	]
})
const chain = Array.from({ length: FINALE.bursts }, (_, i) => firework(i))
/** The fuse they go off along: nothing but something to see, turned the way the rocket flew */
const trail: EffectDef = { type: 'zone', duration: 1.7, shape: 'line', length: FINALE.apart * (FINALE.bursts - 1), width: 0.4, effects: [] }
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
		description: 'Every fourth attack or ability drops a small charge by its target. A second later it hurts all near for {damage}',
		values: { damage: CHARGED },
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
		along({
			id: 'grandfinale',
			name: 'Grand Finale',
			description:
				'One rocket, far too large. He stands still and steers it with the pointer for up to 4 seconds. At a hero, at the end, or when he presses again, it goes off: {damage}, and six more fireworks burst one after another on along the way it flew, {next} each. Stun him, and it goes out',
			values: {
				damage: { amount: [130, 200, 270], scaling: { abilityPower: 0.45 } },
				next: { amount: [55, 85, 115], scaling: { abilityPower: 0.18 } }
			},
			hotkey: 'R',
			range: FINALE.speed * FINALE.seconds,
			castTime: 0.5,
			effects: [
				{ type: 'buff', buff: 'rc.steers', on: 'caster' },
				{
					type: 'missile',
					speed: FINALE.speed,
					distance: FINALE.speed * FINALE.seconds,
					radius: 0.7,
					pierce: false,
					only: 'heroes',
					affects: 'enemies',
					steer: { rate: FINALE.turns },
					// (where it bursts, and which way: `flies`)
					effects: [{ type: 'buff', buff: 'rc.burstnow', on: 'caster' }],
					onEnd: [{ type: 'buff', buff: 'rc.burstnow', on: 'caster' }]
				}
			],
			recast: { window: FINALE.seconds + 0.2, target: 'none', cooldown: 'first', effects: [{ type: 'buff', buff: 'rc.burstnow', on: 'caster' }] }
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
		effects: [{ type: 'damage', ...CHARGED, radius: 1.7, affects: 'enemies', kinds: ['unit'] }]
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
	{
		id: 'rc.steers',
		name: 'Grand Finale',
		description: 'Stands still and steers his rocket',
		duration: FINALE.seconds + 0.1,
		root: true,
		disarm: true,
		dispellable: false
	},
	{ id: 'rc.burstnow', name: 'Grand Finale', description: 'It goes off', duration: 0.2, dispellable: false },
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

/** His rocket in the air, and as it was a moment ago: it is gone by the time it bursts */
const finale = defineComponent<{ x: number; z: number; dx: number; dz: number; level: number }>({ id: 'rc.finale', index: true })
/** The rocket he steers, if one flies */
export const steered = (world: World, wick: Entity): Missile | undefined =>
	world.missiles.find((one) => one.ability === 'grandfinale' && one.source === wick.id)

function flies(world: World, wick: Entity): void {
	const last = wick.get(finale)!
	const now = steered(world, wick)
	const bursts = hasBuff(wick, 'rc.burstnow')
	if (now) Object.assign(last, { x: now.x, z: now.z, dx: now.dx, dz: now.dz })
	// (hands that are held let it fall)
	const falls = !wick.alive || wick.buffs.some(({ id }) => world.registry.buff(id).stun)
	if (now && !bursts && !falls) {
		// it is seen by, that far out
		if (world.tick % 5 === 0) world.reveal(world.player(wick.owner).team, now, 4.5, 0.4, { quiet: true })
		return
	}
	if (now) removeMissile(world, now)
	wick.remove(finale)
	for (const buff of ['rc.steers', 'rc.burstnow']) removeBuff(world, wick, buff)
	const state = wick.abilities.find(({ id }) => id === 'grandfinale')
	if (state) endRecast(state)
	if (!bursts || falls) return
	const ability = world.registry.ability('grandfinale')
	// (its fuse, for all to see: it lies the way the rest will go off)
	const at = { x: last.x, z: last.z }
	runEffects({ world, caster: wick, ability, level: last.level, origin: at, point: at, heading: exactMath.atan2(last.dx, last.dz) }, [trail])
	chain.forEach((burst, i) => {
		const far = i * FINALE.apart
		runEffects({ world, caster: wick, ability, level: last.level, point: { x: last.x + last.dx * far, z: last.z + last.dz * far } }, [burst])
	})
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
	components: [finale],
	systems: [
		{
			name: 'rc.fusewick.finale',
			update(world) {
				for (const wick of [...world.index.with(finale)]) flies(world, wick)
			}
		}
	],
	hooks: [
		defineHook({
			hook: 'canCast',
			id: 'rc.fusewick.hands',
			run(_world, event) {
				if (event.ability.id !== 'grandfinale' && hasBuff(event.caster, 'rc.steers')) event.cancel('He has both hands on the rocket')
			}
		}),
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
				if (ability.id === 'grandfinale') {
					// pressed again: counted already
					if (ability.target === 'none') return
					const rocket = steered(world, caster)
					if (rocket) caster.set(finale, { x: rocket.x, z: rocket.z, dx: rocket.dx, dz: rocket.dz, level })
				}
				if (!unit.hero!.learns.includes(ability.id) || !counted(world, caster)) return
				// a squib's is where it goes off; a hop's where he was, as those it is for were near him
				if (ability.id === 'squib') applyBuff(world, caster, 'rc.squibfuse', undefined, caster)
				else drop(world, caster, ability.id === 'rockethop' ? caster.pos : point)
			}
		})
	]
}
