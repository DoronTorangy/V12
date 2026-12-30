/**
 * The twelve heroes: three of each race, each for something nobody else is for, and what they alone can do. An ability of
 * theirs is found on no other, and the last of each three is what they are known by: it turns a battle, and is long in
 * coming back (`ultimate`)
 *
 * - Brinehold: Tidesworn holds the line, Krakenbride calls what is below, Whalebane hunts the largest one there is
 * - Coldforge: Cinderhart burns and rises, Glazemother keeps the rest whole, Fusewick blows things up from far away
 * - Windhollow: Stormshepherd is the weather, Skyquiver shoots a sky full, Herdfather goes through them
 * - Mothveil: Palewing keeps the dying alive, Silkreaver takes one out of the middle, Duskregent turns them on each other
 */
import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	castRange,
	defineEffect,
	defineHook,
	type EffectDef,
	edgeDistance,
	type Entity,
	hasBuff,
	type HookDef,
	illusion,
	launchMissile,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { withLevels } from './levels'
import { allies, around, blast, type Cast, enemies, hurts, RULE, slow } from './races'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** The shells of the caster's own near it are whole again, a part of them over */
		reshell: object
		/** Rockets, one after another, each somewhere within the `radius` of where it was aimed; `effects` where each comes down */
		barrage: { count: number; every: number; effects: EffectDef[] }
		/** So many missiles side by side, `gap` apart, setting off from a little behind the caster; nobody is hit by two */
		abreast: { count: number; gap: number; missile: EffectDef & { type: 'missile' } }
	}
}

export const effectTypes = [
	defineEffect({
		type: 'reshell',
		run: ({ world, caster }, effect) => {
			for (const one of [caster, ...allies(world, caster, Number(effect.radius))]) {
				const shell = one.buffs.find((buff) => buff.id === 'shelled')
				if (shell) shell.shield = one.maxHealth * RULE.shell.part * 1.5
			}
		}
	}),
	defineEffect({
		type: 'barrage',
		run: (context, effect) => {
			const { world, point } = context
			for (let i = 0; i < effect.count; i++) {
				const [x, z] = [world.rng.range(-1, 1), world.rng.range(-1, 1)]
				// (a square drawn in to a circle: no root of the engine's own needed)
				const far = Number(effect.radius) * (x * x + z * z > 1 ? 0.7 : 1)
				launchMissile(
					{ ...context, target: undefined, point: { x: point.x + x * far, z: point.z + z * far } },
					{
						type: 'missile',
						toPoint: true,
						distance: 40,
						radius: 1.7,
						delay: i * effect.every,
						arc: { height: 5, time: 0.9 },
						effects: effect.effects
					}
				)
			}
		}
	}),
	defineEffect({
		type: 'abreast',
		run: (context, effect) => {
			const { caster, point } = context
			const [dx, dz] = [point.x - caster.pos.x, point.z - caster.pos.z]
			const long = edgeOf(dx, dz)
			const way = long > 0.01 ? { x: dx / long, z: dz / long } : { x: 0, z: 1 }
			let hit: Set<number> | undefined
			for (let i = 0; i < effect.count; i++) {
				const aside = (i - (effect.count - 1) / 2) * effect.gap
				const from = { x: caster.pos.x - way.x * 2 + way.z * aside, z: caster.pos.z - way.z * 2 - way.x * aside }
				const sent = launchMissile(
					{ ...context, target: undefined, origin: from, point: { x: from.x + way.x * 20, z: from.z + way.z * 20 } },
					effect.missile
				)
				for (const one of sent) one.hit = hit ??= one.hit
			}
		}
	})
]
const edgeOf = (x: number, z: number) => Math.sqrt(x * x + z * z)

/** Ground that does this to who stands on it, four times a second: each effect over all of it */
export const ground = (zone: Omit<EffectDef & { type: 'zone' }, 'type' | 'effects'>, effects: EffectDef[]): EffectDef => {
	const { radius, shape, length, width, affects } = zone
	const over = JSON.parse(JSON.stringify({ radius, shape, length, width, affects })) as object
	return { type: 'zone', ...zone, effects: effects.map((effect) => ({ ...over, ...effect }) as EffectDef) }
}

// ---- whom they cast at when nobody tells them

/** The one within reach that is worth the most to it, if any is worth more than nothing */
export const prey =
	(worth: (world: World, caster: Entity, one: Entity) => number): AbilityDef['autoAim'] =>
	(world, caster, state) => {
		const reach = castRange(world, caster, world.registry.ability(state.id), state.level)
		let best: Entity | undefined
		let most = 0
		for (const one of enemies(world, caster, reach)) {
			const value = worth(world, caster, one)
			if (value > most) [most, best] = [value, one]
		}
		return best ? { target: best.id } : null
	}
export const supply = (one: Entity) => Number(one.def.supply ?? 0)
const is = (one: Entity, tag: string) => one.def.tags?.includes(tag) ?? false
const held = (one: Entity) => hasBuff(one, 'stunned') || hasBuff(one, 'cocooned') || hasBuff(one, 'asleep')

/** A spot by whichever of its own has the most of the others hurt round it */
const wounded =
	(radius: number, least: number): AbilityDef['autoAim'] =>
	(world, caster, state) => {
		const reach = castRange(world, caster, world.registry.ability(state.id), state.level)
		const all = [caster, ...allies(world, caster, reach)].filter((one) => one.health < one.maxHealth * 0.75)
		let best: Vec2 | undefined
		let most = least - 1
		for (const one of all) {
			const near = all.filter((other) => (other.pos.x - one.pos.x) ** 2 + (other.pos.z - one.pos.z) ** 2 <= radius * radius).length
			if (near > most) [most, best] = [near, { x: one.pos.x, z: one.pos.z }]
		}
		return best ? { point: best } : null
	}
/** Now, with this many of its own near and worse off than this, and somebody there who did it */
const failing =
	(reach: number, least: number, below: number): AbilityDef['autoAim'] =>
	(world, caster) =>
		allies(world, caster, reach).filter((one) => one.health < one.maxHealth * below).length >= least && enemies(world, caster, reach).length > 1
			? {}
			: null

// ---- the abilities

export const at = (def: Cast): AbilityDef => ({ target: 'unit', targets: { enemies: true, kinds: ['unit'] }, castTime: 0.45, autocast: true, ...def })
/** What each is known by: dear, and a minute until it is there again */
export const ultimate = (def: AbilityDef): AbilityDef => ({ manaCost: 150, cooldown: 60, tags: ['ultimate'], ...def })

const theirs: AbilityDef[] = [
	// ---- Tidesworn, who holds the line
	around(3, 2, {
		id: 'breaker',
		name: 'Breaker',
		description: 'The anchor comes down: 110 to all around, knocked senseless for a second',
		manaCost: 80,
		cooldown: 12,
		effects: [
			{ type: 'damage', amount: 110, radius: 3.4, affects: 'enemies', layers: ['ground'] },
			{ type: 'buff', buff: 'stunned', radius: 3.4, affects: 'enemies', layers: ['ground'] }
		]
	}),
	around(5, 3, {
		id: 'standfast',
		name: 'Stand Fast',
		description: 'Every enemy near turns on him and nobody else for 3 seconds, and he is much harder to hurt',
		manaCost: 60,
		cooldown: 16,
		castTime: 0.35,
		effects: [
			{ type: 'buff', buff: 'steadfast', on: 'caster' },
			{ type: 'buff', buff: 'dared', radius: 5.5, affects: 'enemies' }
		]
	}),
	ultimate(
		blast(3.5, 4, {
			id: 'highwater',
			name: 'Highwater',
			description:
				'The sea comes through: a wave as broad as a street, 160 to all it meets, carried back with it. The shells of his own near are whole again, and half as thick again',
			range: 9,
			castTime: 0.84,
			effects: [
				{ type: 'reshell', radius: 10 },
				{
					type: 'missile',
					speed: 9,
					distance: 14,
					radius: 2.8,
					effects: [
						{ type: 'damage', amount: 160 },
						{ type: 'knockback', distance: 4.5, speed: 11, direction: 'aim', layers: ['ground'] },
						{ type: 'buff', buff: 'brined' }
					]
				}
			]
		})
	),
	// ---- Krakenbride, who is not alone
	blast(2.4, 1.5, {
		id: 'grasp',
		name: 'Grasp',
		description: 'Two arms of what she is wed to come up and fight there for 14 seconds',
		manaCost: 75,
		cooldown: 13,
		effects: [{ type: 'spawn', unit: 'krakenarm', duration: 14, ring: { count: 2, radius: 2 } }]
	}),
	blast(3, 2, {
		id: 'inkcloud',
		name: 'Inkcloud',
		description: 'A cloud of ink, 6 seconds of it: who stands in it is slow, and most of what they strike at is not there',
		manaCost: 60,
		cooldown: 14,
		effects: [ground({ radius: 3, duration: 6, affects: 'enemies' }, [{ type: 'buff', buff: 'inked' }])]
	}),
	ultimate(
		blast(3.4, 4, {
			id: 'krakenrise',
			name: 'Krakenrise',
			description: 'It comes up itself: 130 to all within and into the air with them, and six arms in a ring round what is left, for 18 seconds',
			castTime: 1,
			effects: [
				{ type: 'damage', amount: 130, radius: 3.6, affects: 'enemies' },
				{ type: 'buff', buff: 'thrown', radius: 3.6, affects: 'enemies', layers: ['ground'] },
				{ type: 'spawn', unit: 'krakenarm', duration: 18, ring: { count: 6, radius: 3.2 } }
			]
		})
	),
	// ---- Whalebane, who hunts the largest one there is
	at({
		id: 'reelin',
		name: 'Reel In',
		description: 'An iron on a line: 70, and whoever it takes is dragged to his feet, out of breath',
		range: 9,
		manaCost: 60,
		cooldown: 12,
		// (who stands far behind the rest is who he wants)
		autoAim: prey((_world, caster, one) =>
			edgeDistance(caster, one) > 3 && !one.flying ? supply(one) + (one.def.attacks?.[0]?.projectileSpeed ? 3 : 0) : 0
		),
		effects: [
			{
				type: 'missile',
				homing: true,
				speed: 26,
				effects: [
					{ type: 'damage', amount: 70 },
					{ type: 'pull', seconds: 0.5, effects: [{ type: 'buff', buff: 'stunned' }] }
				]
			}
		]
	}),
	blast(1.4, 1.5, {
		id: 'runthrough',
		name: 'Run Through',
		description: 'A lance thrown flat: 120 to everyone on its way, and 100 more to what is large',
		range: 9,
		manaCost: 60,
		cooldown: 9,
		castTime: 0.5,
		effects: [
			{
				type: 'missile',
				speed: 22,
				distance: 11,
				radius: 0.7,
				effects: [
					{ type: 'damage', amount: 120 },
					{ type: 'damage', amount: 100, tags: ['large', 'hero'] }
				]
			}
		]
	}),
	ultimate(
		at({
			id: 'lastiron',
			name: 'The Last Iron',
			description:
				'The one he has kept: across half the field, 550 to whoever it is meant for. With under a third of their health left, it is the end of them',
			range: 15,
			castTime: 0.74,
			autoAim: prey((_world, _caster, one) => (supply(one) >= 3 && one.health > 200 ? supply(one) + (one.health < one.maxHealth / 3 ? 8 : 0) : 0)),
			effects: [
				{
					type: 'missile',
					homing: true,
					speed: 24,
					effects: [
						{
							type: 'damage',
							damageType: 'true',
							amount: (_context, target) => (target && target.health < target.maxHealth / 3 ? 5000 : 550)
						}
					]
				}
			]
		})
	),
	// ---- Cinderhart, who burns
	around(3, 2, {
		id: 'heartfire',
		name: 'Heartfire',
		description: 'Opens the ember at her heart: 65 to all around, set alight',
		manaCost: 70,
		cooldown: 11,
		effects: [
			{ type: 'damage', amount: 65, radius: 3.6, affects: 'enemies' },
			{ type: 'buff', buff: 'burning', radius: 3.6, affects: 'enemies' }
		]
	}),
	blast(2.2, 1, {
		id: 'cinderleap',
		name: 'Cinderleap',
		description: 'Over their heads and down among them: 70 where she lands, and the ground alight for 4 seconds',
		range: 7,
		manaCost: 50,
		cooldown: 10,
		castTime: 0.2,
		effects: [
			{
				type: 'dash',
				distance: 7,
				speed: 15,
				leap: 2.2,
				effects: [
					{ type: 'damage', amount: 70, radius: 2.4, affects: 'enemies' },
					ground({ radius: 2.2, duration: 4, affects: 'enemies' }, [{ type: 'buff', buff: 'burning' }])
				]
			}
		]
	}),
	ultimate(
		around(4, 3, {
			id: 'phoenixfire',
			name: 'Phoenixfire',
			description:
				'For 10 seconds she is a fire: 24 a second to all near, her blows half as fast again. Should she fall in it she rises out of the ashes with a third of her health, in a blast of 150',
			castTime: 0.92,
			effects: [{ type: 'buff', buff: 'aflame', on: 'caster' }]
		})
	),
	// ---- Glazemother, who keeps the rest whole
	{
		id: 'secondskin',
		name: 'Second Skin',
		description: 'Glazes one of her own: it takes the next 200 for them. As it goes, it goes in splinters: 80 to every enemy near',
		target: 'unit',
		targets: { allies: true, self: true, kinds: ['unit'] },
		range: 8,
		manaCost: 40,
		cooldown: 6,
		castTime: 0.4,
		autocast: true,
		// (whoever is in the thick of it)
		autoAim: (world, caster, state) => {
			const reach = castRange(world, caster, world.registry.ability(state.id), state.level)
			let best: Entity | undefined
			let most = 1
			for (const one of [caster, ...allies(world, caster, reach)]) {
				if (hasBuff(one, 'reskinned') || !supply(one)) continue
				const worth = enemies(world, one, 2.5).length * (2 - one.health / one.maxHealth)
				if (worth > most) [most, best] = [worth, one]
			}
			return best ? { target: best.id } : null
		},
		effects: [{ type: 'buff', buff: 'reskinned' }]
	},
	blast(2.5, 2.5, {
		id: 'firewall',
		name: 'Firewall',
		description: 'A wall of hot brick across their way for 7 seconds: nobody walks through it, and no spell flies through',
		range: 8,
		manaCost: 60,
		cooldown: 18,
		effects: [
			{ type: 'spawn', unit: 'kilnwall', duration: 7, line: { count: 5, length: 5, across: true } },
			ground({ radius: 2.8, duration: 7, affects: 'enemies' }, [{ type: 'buff', buff: 'burning' }])
		]
	}),
	ultimate(
		around(10, 1, {
			id: 'secondfiring',
			name: 'Second Firing',
			description:
				'What is fired twice does mend: every one of her own near gets back 160 and a quarter of all they can have, and is harder for 8 seconds',
			castTime: 0.8,
			autoAim: failing(10, 4, 0.6),
			effects: [
				// (what lets it mend them: `races.ts`, `beforeHeal`)
				{ type: 'buff', buff: 'refired', radius: 10, affects: 'allies' },
				{ type: 'heal', amount: (_context, target) => 160 + (target?.maxHealth ?? 0) / 4, radius: 10, affects: 'allies' }
			]
		})
	),
	// ---- Fusewick, who should not be left alone with it
	blast(2.4, 1.5, {
		id: 'kegtoss',
		name: 'Keg Toss',
		description: 'Three kegs, fuses lit: whoever comes near one has 85 of it, and one sets off the next',
		range: 7.5,
		manaCost: 60,
		cooldown: 12,
		effects: [
			{
				type: 'missile',
				toPoint: true,
				distance: 9,
				radius: 0.1,
				arc: { height: 2.5, time: 0.6 },
				onEnd: [{ type: 'spawn', unit: 'powderkeg', duration: 25, ring: { count: 3, radius: 1.2 } }]
			}
		]
	}),
	{
		id: 'rockethop',
		name: 'Rocket Hop',
		description: 'Lights one under himself: 70 to all who got too near, thrown back, and he is over there',
		target: 'point',
		range: 7,
		manaCost: 50,
		cooldown: 13,
		castTime: 0.15,
		autocast: true,
		autoAim: (world, caster) => {
			const near = enemies(world, caster, 1.8).filter((one) => !one.flying)
			if (!near.length) return null
			const away = near.reduce((sum, one) => ({ x: sum.x + caster.pos.x - one.pos.x, z: sum.z + caster.pos.z - one.pos.z }), { x: 0, z: 0 })
			const long = edgeOf(away.x, away.z)
			return long < 0.1 ? null : { point: { x: caster.pos.x + (away.x / long) * 6.5, z: caster.pos.z + (away.z / long) * 6.5 } }
		},
		effects: [
			{ type: 'damage', amount: 70, radius: 2.4, affects: 'enemies', on: 'caster' },
			{ type: 'knockback', distance: 2, speed: 10, radius: 2.4, affects: 'enemies', layers: ['ground'], on: 'caster' },
			{ type: 'dash', distance: 7, speed: 14, leap: 3 }
		]
	},
	ultimate(
		blast(4, 4, {
			id: 'grandfinale',
			name: 'Grand Finale',
			description: 'The whole crate at once: 14 rockets come down all over the place, 75 to all round each',
			range: 12,
			castTime: 0.6,
			effects: [{ type: 'barrage', count: 14, every: 0.12, radius: 4, effects: [{ type: 'damage', amount: 75 }] }]
		})
	),
	// ---- Stormshepherd, who is the weather
	at({
		id: 'forklight',
		name: 'Forklight',
		description: 'A bolt that has not had enough: 95 to one, and on to four more, a little less each time',
		range: 8,
		manaCost: 55,
		cooldown: 7,
		autoAim: prey((world, _caster, one) => (allies(world, one, 4).length >= 2 ? supply(one) : 0)),
		effects: [
			{ type: 'missile', homing: true, speed: 40, bounce: { count: 4, range: 4.5, falloff: 0.15 }, effects: [{ type: 'damage', amount: 95 }] }
		]
	}),
	blast(2.8, 2, {
		id: 'skybreak',
		name: 'Skybreak',
		description: 'Calls the sky down on them: 120 to all within',
		manaCost: 80,
		cooldown: 12,
		effects: [{ type: 'damage', amount: 120, radius: 2.8, affects: 'enemies' }]
	}),
	ultimate(
		around(7.5, 4, {
			id: 'tempest',
			name: 'Tempest',
			description: 'The storm goes where he goes, 9 seconds long: 64 a second to all in it, who hardly get along',
			castTime: 1,
			effects: [
				ground({ radius: 8, duration: 9, follow: 'caster', affects: 'enemies' }, [
					{ type: 'damage', amount: 16 },
					{ type: 'buff', buff: 'brined' }
				])
			]
		})
	),
	// ---- Skyquiver, who shoots a sky full
	blast(2.4, 1.5, {
		id: 'fanquill',
		name: 'Fanquill',
		description: 'Nine arrows off one string: 60 to the first two each of them meets',
		range: 8,
		manaCost: 50,
		cooldown: 8,
		castTime: 0.45,
		effects: [
			{
				type: 'missile',
				count: 9,
				spread: 1,
				speed: 20,
				distance: 10,
				radius: 0.4,
				pierce: 1,
				effects: [{ type: 'damage', amount: 60, damageType: 'physical' }]
			}
		]
	}),
	blast(2.2, 1.5, {
		id: 'updraft',
		name: 'Updraft',
		description: 'The ground wind takes them: up into the air for a second and a half, and 50 as they come down',
		manaCost: 60,
		cooldown: 13,
		effects: [{ type: 'buff', buff: 'updrawn', radius: 2.3, affects: 'enemies', layers: ['ground'] }]
	}),
	ultimate(
		blast(4.5, 4, {
			id: 'arrowfall',
			name: 'Arrowfall',
			description: 'She shoots at the sun, and it answers: arrows all over a field for 5 seconds, 60 a second to all under them',
			range: 14,
			castTime: 0.9,
			effects: [
				{
					type: 'after',
					delay: 0.5,
					effects: [ground({ radius: 4.6, duration: 5, affects: 'enemies' }, [{ type: 'damage', amount: 15, damageType: 'physical' }])]
				}
			]
		})
	),
	// ---- Herdfather, who goes through them
	at({
		id: 'antlertoss',
		name: 'Antlertoss',
		description: 'Takes one on his antlers and over his back: 90, and they land among his own, out of breath',
		targets: { enemies: true, kinds: ['unit'], layers: ['ground'] },
		range: 1.2,
		manaCost: 45,
		cooldown: 9,
		castTime: 0.4,
		autoAim: prey((_world, _caster, one) => (one.flying ? 0 : supply(one))),
		effects: [
			{ type: 'damage', amount: 90, damageType: 'physical' },
			{ type: 'knockback', direction: 'over', distance: 3.5, leap: 2.6, speed: 9 },
			{ type: 'buff', buff: 'tossed' }
		]
	}),
	around(8, 1, {
		id: 'gatherhorn',
		name: 'Gatherhorn',
		description: 'Every one of his own near is of the herd for 9 seconds, wherever they stray, faster, and has a running start at once',
		manaCost: 60,
		cooldown: 16,
		effects: [
			{ type: 'buff', buff: 'mustered', radius: 9, affects: 'allies' },
			{ type: 'buff', buff: 'charged', radius: 9, affects: 'allies' }
		]
	}),
	ultimate(
		blast(3.5, 4, {
			id: 'stampede',
			name: 'Stampede',
			description: 'All the herds there ever were: seven spirit rams abreast across the field, 170 to whoever is in their way, and over with them',
			range: 10,
			castTime: 1.02,
			effects: [
				{
					type: 'abreast',
					count: 7,
					gap: 1.5,
					missile: {
						type: 'missile',
						speed: 12,
						distance: 19,
						radius: 0.8,
						effects: [
							{ type: 'damage', amount: 170, damageType: 'physical' },
							{ type: 'buff', buff: 'trampled', layers: ['ground'] }
						]
					}
				}
			]
		})
	),
	// ---- Palewing, who keeps the dying alive
	around(3.5, 2, {
		id: 'moonfall',
		name: 'Moonfall',
		description: 'Moonlight falls round her: 75 to every enemy in it, and it heals her own for 80',
		manaCost: 70,
		cooldown: 11,
		effects: [
			{ type: 'damage', amount: 75, radius: 4, affects: 'enemies' },
			{ type: 'heal', amount: 80, radius: 4, affects: 'allies' }
		]
	}),
	blast(3, 2, {
		id: 'moonwell',
		name: 'Moonwell',
		description: 'A pool of light on the ground for 8 seconds: her own who stand in it get back 36 a second',
		manaCost: 65,
		cooldown: 14,
		autoAim: wounded(3, 2),
		effects: [ground({ radius: 3.2, duration: 8, affects: 'allies' }, [{ type: 'heal', amount: 9 }])]
	}),
	ultimate(
		around(9, 1, {
			id: 'moonrise',
			name: 'Moonrise',
			description: 'None of her own near can die for 4 seconds, whatever is done to them. As it sets, they get back a fifth of all they can have',
			castTime: 0.96,
			autoAim: failing(9, 3, 0.45),
			effects: [{ type: 'buff', buff: 'moonlit', radius: 9, affects: 'allies' }]
		})
	),
	// ---- Silkreaver, who takes one out of the middle
	at({
		id: 'webline',
		name: 'Webline',
		description: 'On a thread to whoever she has picked, past everyone else: 100 as she lands on them',
		range: 9,
		manaCost: 50,
		cooldown: 9,
		castTime: 0.2,
		autoAim: prey((_world, caster, one) =>
			edgeDistance(caster, one) > 2.5 && !one.flying ? 3 - 2 * (one.health / one.maxHealth) + (one.def.attacks?.[0]?.projectileSpeed ? 3 : 0) : 0
		),
		effects: [{ type: 'dash', to: 'target', speed: 24, effects: [{ type: 'damage', amount: 100, damageType: 'physical' }] }]
	}),
	at({
		id: 'cocoon',
		name: 'Cocoon',
		description: 'Spins one of them up from head to foot: out of the fight for 3 seconds, and 80 as it tears',
		range: 6,
		manaCost: 60,
		cooldown: 14,
		autoAim: prey((_world, _caster, one) => (held(one) ? 0 : supply(one) + (is(one, 'hero') ? 4 : 0) - 1)),
		effects: [{ type: 'missile', homing: true, speed: 20, effects: [{ type: 'buff', buff: 'cocooned' }] }]
	}),
	ultimate(
		around(6, 4, {
			id: 'redthread',
			name: 'Red Thread',
			description: 'She cannot be touched for 3 seconds, and is everywhere: ten cuts of 95, each at whoever near has the least left',
			castTime: 0.7,
			effects: [{ type: 'buff', buff: 'threading', on: 'caster' }]
		})
	),
	// ---- Duskregent, who turns them on each other
	around(8, 2, {
		id: 'mirrorcourt',
		name: 'Mirrorcourt',
		description: 'Two of him step out of the glass for 14 seconds. They strike two thirds as hard, and nobody can tell which is which',
		manaCost: 70,
		cooldown: 18,
		effects: [{ type: 'illusion', count: 2, duration: 14, dealt: 0.67, taken: 1.5, on: 'caster' }]
	}),
	at({
		id: 'enthrall',
		name: 'Enthrall',
		description: 'Shows one of them what they would rather be: they fight for him for 16 seconds. No hero looks',
		targets: { enemies: true, kinds: ['unit'] },
		range: 7,
		manaCost: 90,
		cooldown: 22,
		autoAim: prey((_world, _caster, one) => (is(one, 'hero') || one.has(illusion) ? 0 : supply(one) - 1)),
		effects: [{ type: 'convert', duration: 16, where: (_context, one) => !is(one, 'hero') }]
	}),
	ultimate(
		around(6, 4, {
			id: 'eclipse',
			name: 'Eclipse',
			description: 'The light goes out: 160 to every enemy near, who run from him for 2 and a half seconds, and strike far softer in the dark for 8',
			castTime: 1.06,
			effects: [
				{ type: 'damage', amount: 160, radius: 7.5, affects: 'enemies' },
				{ type: 'buff', buff: 'terrified', radius: 7.5, affects: 'enemies' },
				{ type: 'buff', buff: 'benighted', radius: 7.5, affects: 'enemies' }
			]
		})
	),
	// ---- what goes off by itself
	{
		id: 'kegburst',
		name: 'Powder keg',
		description: 'Goes off',
		target: 'none',
		effects: [{ type: 'damage', amount: 85, radius: 2, affects: 'enemies' }]
	}
]
/** What no unit's card has: a keg's own */
export const UNSEEN: readonly string[] = ['kegburst']
/** (one out of a looking glass casts nothing by itself: it is not him) */
export const heroic = (written: AbilityDef): AbilityDef => {
	const ability = UNSEEN.includes(written.id) ? written : withLevels(written)
	const { autoAim } = ability
	return autoAim ? { ...ability, autoAim: (world, caster, state) => (caster.has(illusion) ? null : autoAim(world, caster, state)) } : ability
}
export const heroAbilities: AbilityDef[] = theirs.map(heroic)

// ---- what is on them

/** Now here, now there: a cut at whoever near her has the least left, of those she has not just been at, and she is by them */
function cutOnce(world: World, carrier: Entity): void {
	let weakest: Entity | undefined
	const worse = (one: Entity, than: Entity) => {
		const [fresh, stale] = [hasBuff(one, 'cutting'), hasBuff(than, 'cutting')]
		return fresh === stale ? one.health < than.health : stale
	}
	for (const one of enemies(world, carrier, 7)) if (!one.flying && (!weakest || worse(one, weakest))) weakest = one
	if (!weakest) return
	const { x, z } = weakest.pos
	const [ex, ez] = [
		[1, 0],
		[-1, 0],
		[0, 1],
		[0, -1]
	][world.rng.int(0, 3)]
	const beside = { x: x + ex, z: z + ez }
	const spot = world.nav.closestPoint(beside, 2)
	const from = { x: carrier.pos.x, z: carrier.pos.z }
	if (spot) {
		world.place(carrier, spot)
		// (the thread, from where she was to where she is)
		const [dx, dz] = [spot.x - from.x, spot.z - from.z]
		world.fx('thread-line', { at: { x: from.x + dx / 2, z: from.z + dz / 2 }, params: { dx, dz } })
	}
	world.damage(weakest, 95, carrier, { damageType: 'physical', ability: 'redthread' })
	applyBuff(world, weakest, 'cutting', undefined, carrier)
	world.fx('thread-cuts', { at: { x, z } })
}

export const heroBuffs: BuffDef[] = [
	{ id: 'steadfast', name: 'Stand Fast', duration: 4, stats: { armor: 10 }, unstoppable: true },
	{ id: 'dared', name: 'Dared', harmful: true, duration: 3, stacking: 'refresh', control: 'taunt' },
	{
		id: 'inked',
		name: 'Inked',
		description: 'Cannot see what it strikes at',
		harmful: true,
		duration: 0.6,
		stacking: 'refresh',
		percent: { moveSpeed: -0.35, attackDamage: -0.6 }
	},
	{ id: 'thrown', name: 'Thrown up', harmful: true, duration: 1.2, stacking: 'refresh', stun: true, airborne: true },
	{
		id: 'aflame',
		name: 'Phoenixfire',
		duration: 10,
		percent: { attackSpeed: 0.5, moveSpeed: 0.15 },
		onTick: { every: 0.5, effects: [{ type: 'damage', amount: 12, radius: 3.4, affects: 'enemies' }] },
		passive: [
			{
				type: 'onFatal',
				health: 0.35,
				cooldown: 30,
				effects: [
					{ type: 'damage', amount: 150, radius: 4.5, affects: 'enemies' },
					{ type: 'buff', buff: 'risen', on: 'caster' }
				]
			}
		]
	},
	{ id: 'risen', name: 'Risen', duration: 1, invulnerable: true },
	{ id: 'reskinned', name: 'Second Skin', duration: 8, shield: 200, onEnd: [{ type: 'damage', amount: 80, radius: 2.6, affects: 'enemies' }] },
	{ id: 'refired', name: 'Second Firing', duration: 8, stacking: 'refresh', stats: { armor: 4 } },
	{
		id: 'updrawn',
		name: 'Updraft',
		harmful: true,
		duration: 1.5,
		stacking: 'refresh',
		stun: true,
		airborne: true,
		onEnd: [{ type: 'damage', amount: 50 }]
	},
	{ id: 'tossed', name: 'Tossed', harmful: true, duration: 1.4, stacking: 'refresh', stun: true },
	{ id: 'mustered', name: 'Gatherhorn', duration: 9, stacking: 'refresh', percent: { moveSpeed: 0.2, attackSpeed: 0.1 } },
	{ id: 'trampled', name: 'Trampled', harmful: true, duration: 1.3, stacking: 'refresh', stun: true, down: true },
	{
		id: 'moonlit',
		name: 'Moonrise',
		description: 'Cannot die',
		duration: 4,
		stacking: 'refresh',
		minHealth: 1,
		onEnd: [{ type: 'heal', amount: (_context, target) => (target?.maxHealth ?? 0) / 5 }]
	},
	{
		id: 'cocooned',
		name: 'Cocoon',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		stun: true,
		onEnd: [{ type: 'damage', amount: 80, damageType: 'physical' }]
	},
	{
		id: 'threading',
		name: 'Red Thread',
		duration: 3,
		untargetable: true,
		disarm: true,
		unstoppable: true,
		phasing: true,
		onTick: { every: 0.3, run: cutOnce }
	},
	{ id: 'cutting', name: 'Red Thread', harmful: true, duration: 1.1, stacking: 'refresh', ...slow(0.5) },
	{ id: 'terrified', name: 'Terrified', harmful: true, duration: 2.5, stacking: 'refresh', control: 'fear' },
	{
		id: 'benighted',
		name: 'Benighted',
		harmful: true,
		duration: 8,
		stacking: 'refresh',
		percent: { attackDamage: -0.35 },
		stats: { armor: -2 },
		onTick: hurts(4)
	}
]

export const heroHooks: HookDef[] = [
	defineHook({
		hook: 'afterDamage',
		id: 'wilds.second-skin',
		run(_world, { target }) {
			// (glaze that has taken all it can does not wait for its time)
			const glaze = target.buffs.find((buff) => buff.id === 'reskinned')
			if (glaze && (glaze.shield ?? 0) <= 0) glaze.remaining = 0
		}
	})
]

// ---- what they set down

export const setDown: UnitTypeDef[] = [
	{
		id: 'kilnwall',
		race: 'coldforge',
		name: 'Firewall',
		kind: 'building',
		radius: 0.55,
		footprint: { w: 1, d: 1 },
		tags: ['thing'],
		stats: { health: 700, armor: 5 },
		sight: 2,
		ignored: true,
		blocksMissiles: 'enemies'
	},
	{
		id: 'powderkeg',
		race: 'coldforge',
		name: 'Powder keg',
		kind: 'unit',
		radius: 0.3,
		tags: ['thing'],
		stats: { health: 30, moveSpeed: 0 },
		sight: 2,
		ignored: true,
		trigger: { ability: 'kegburst', radius: 1.4, arm: 0.7 },
		burst: { ability: 'kegburst', chain: 2.6 }
	}
]
