/** Bram, the Herdfather: he starts fights. The farther he has walked, the harder he arrives */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	type EffectOf,
	hasBuff,
	heroState,
	launchMissile,
	type Missile,
	removeBuff,
	type UnitTypeDef
} from '@v12-engine/engine'
import { along, foe, great, innate, pile, self, spot } from '../kit'
import type { HeroPart } from './part'

/** Where he was when he was last looked at, how far he has walked without a stop, and since when he stands */
const road = defineComponent<{ x: number; z: number; far: number; stood: number }>({ id: 'rc.road' })
/** Cells for one step of his run, and how many steps there are */
const STEP = 1.5
const STEPS = 10
/** Farther than this between two looks is no walking: a toss, a slip, a way home */
const LEAP = 1.2
/** Seconds he may stand before the run is gone */
const RESTS = 1

/** The herd: so many abreast, so far from one another */
const RAMS = 7
const GAP = 1.4
const RUN = { speed: 13, distance: 15 } as const
/** The bellwether: how fast it walks and for how long, and how far behind it and to either side of its way one is in its train */
const BELL = { speed: 4.9, seconds: 4, train: 9, aside: 3 } as const

const unit: UnitTypeDef = {
	id: 'herdfather',
	name: 'Bram',
	description: 'Older than the paths, keeper of the graves. The bells of dead herds hang in his antlers.',
	kind: 'unit',
	radius: 0.7,
	tags: ['hero', 'tank'],
	stats: {
		health: 650,
		healthRegen: 1.8,
		mana: 320,
		manaRegen: 1.8,
		attackDamage: 62,
		attackSpeed: 0.66,
		attackRange: 1.2,
		armor: 34,
		magicResist: 32,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.45, acquisitionRange: 6 }],
	hero: {
		growth: { stats: { health: 102, mana: 42, attackDamage: 3.4, armor: 4.3, magicResist: 1.5, healthRegen: 0.15, manaRegen: 0.1 } },
		learns: ['antlertoss', 'gravemoss', 'gatherhorn', 'stampede'],
		innate: 'longroad'
	}
}

const ram: EffectOf<'missile'> = {
	type: 'missile',
	...RUN,
	radius: 0.8,
	effects: [
		{ type: 'damage', amount: [150, 240, 330], scaling: { abilityPower: 0.55, attackDamage: 0.35 }, damageType: 'physical' },
		{ type: 'buff', buff: 'rc.trampled' }
	]
}
/** The same one on its way back */
const ramBack: EffectOf<'missile'> = {
	...ram,
	effects: [
		{ type: 'damage', amount: [75, 120, 165], scaling: { abilityPower: 0.3, attackDamage: 0.2 }, damageType: 'physical' },
		{ type: 'buff', buff: 'rc.trampled', duration: 0.6 }
	]
}
const bell: EffectOf<'missile'> = {
	type: 'missile',
	speed: BELL.speed,
	distance: BELL.speed * BELL.seconds,
	radius: 0.8,
	tags: ['hero'],
	pierce: false,
	effects: [
		{ type: 'damage', amount: [60, 95, 130, 165], scaling: { attackDamage: 0.3, abilityPower: 0.4 }, damageType: 'physical' },
		{ type: 'knockback', distance: 2.2, speed: 10 }
	]
}
/** Whether one is behind a bellwether, near enough to hear it */
const follows = (ram: Missile, { x, z }: { x: number; z: number }) => {
	const [dx, dz] = [x - ram.x, z - ram.z]
	const ahead = dx * ram.dx + dz * ram.dz
	return ahead < 0.6 && ahead > -BELL.train && Math.abs(dx * ram.dz - dz * ram.dx) < BELL.aside
}

const abilities = [
	innate({
		id: 'longroad',
		name: 'Long Road',
		description: 'Walking without a stop makes him faster, by up to a quarter. His next blow spends the run: up to {most} more damage, and it slows',
		values: { most: { amount: 50, scaling: { level: 4 } } },
		effects: [
			{
				type: 'onHit',
				whileBuff: 'rc.longroad',
				effects: [
					{ type: 'damage', amount: 0, byStacks: { buff: 'rc.longroad', of: 'caster', amount: 5 }, scaling: { level: 4 }, damageType: 'physical' },
					{ type: 'buff', buff: 'rc.slowed', duration: 1.25 },
					{ type: 'removeBuff', buff: 'rc.longroad', on: 'caster' }
				]
			}
		]
	}),
	foe({
		id: 'antlertoss',
		name: 'Antlertoss',
		description: 'Takes one enemy on his antlers and over his back: {damage} physical damage, and they lie there for a second',
		hotkey: 'Q',
		range: 1.3,
		manaCost: [50, 55, 60, 65],
		cooldown: [12, 11, 10, 9],
		effects: [
			{ type: 'damage', amount: [75, 120, 165, 210], scaling: { attackDamage: 0.5, abilityPower: 0.5 }, damageType: 'physical' },
			{ type: 'knockback', direction: 'over', distance: 3.5, leap: 2.6, speed: 9 },
			{ type: 'buff', buff: 'rc.tossed' }
		]
	}),
	self({
		id: 'gravemoss',
		name: 'Grave Moss',
		description: 'Moss grows where he stamps, for 6 seconds: he and his own who stand on it get back {heal} health every quarter of a second',
		hotkey: 'W',
		manaCost: [60, 65, 70, 75],
		cooldown: [15, 14, 13, 12],
		effects: [
			{
				type: 'zone',
				radius: 3,
				duration: 6,
				affects: 'allies',
				effects: [{ type: 'heal', amount: [6, 8, 10, 12], scaling: { abilityPower: 0.03 }, radius: 3, affects: 'allies' }]
			}
		]
	}),
	along({
		id: 'gatherhorn',
		name: 'Bellwether',
		description:
			'The ghost of a ram with a bell walks ahead for 4 seconds. He and his own behind it are faster and nothing slows them. It butts the first enemy hero in its way: {damage} physical damage and a shove, and then it is gone',
		hotkey: 'E',
		range: 9,
		aim: { shape: 'line', length: 9, width: 0.8 },
		manaCost: 60,
		cooldown: [18, 16.5, 15, 13.5],
		effects: [bell]
	}),
	great(
		spot({
			id: 'stampede',
			name: 'Stampede',
			description:
				'All the herds there ever were: seven spirit rams side by side across the field. {damage} physical damage to whoever is in their way, and they are knocked down. Press again while they run: they wheel round and come back, half as hard',
			hotkey: 'R',
			target: 'direction',
			range: 13,
			castTime: 0.6,
			aim: { shape: 'line', length: RUN.distance, width: ((RAMS - 1) * GAP) / 2 + 0.8 },
			// (the one in the middle: the others set off beside it, below)
			effects: [ram],
			recast: { window: RUN.distance / RUN.speed, target: 'none', effects: [{ type: 'after', delay: 0.05, impact: 'rc.herdturns', effects: [] }] }
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.longroad',
		name: 'Long Road',
		description: 'Faster, and the next blow is harder and slows',
		maxStacks: STEPS,
		perStack: true,
		dispellable: false,
		percent: { moveSpeed: 0.025 }
	},
	{ id: 'rc.tossed', name: 'Tossed', harmful: true, duration: 1, stacking: 'refresh', stun: true },
	{
		id: 'rc.mustered',
		name: 'Bellwether',
		description: 'Faster behind the bell, and nothing slows',
		duration: 0.5,
		stacking: 'refresh',
		dispellable: false,
		percent: { moveSpeed: [0.18, 0.22, 0.26, 0.3] }
	},
	{ id: 'rc.trampled', name: 'Trampled', harmful: true, duration: 1.1, stacking: 'refresh', stun: true, down: true }
]

/** What slows and does nothing worse */
const onlySlows = ({ harmful, stun, root, control, percent }: BuffDef) => !!harmful && !stun && !root && !control && slowsBy(percent?.moveSpeed) < 0
const slowsBy = (much: unknown): number => (Array.isArray(much) ? much[0] : typeof much === 'number' ? much : 0)

export const bram: HeroPart = {
	unit,
	build: 'sturdy',
	abilities,
	buffs,
	components: [road],
	systems: [
		{
			name: 'rc.bram.walks',
			every: 3,
			update(world) {
				for (const one of world.index.with(heroState)) {
					if (one.def.id !== unit.id || !one.alive) continue
					const was = one.get(road)
					const { x, z } = one.pos
					const step = was ? Math.sqrt((was.x - x) ** 2 + (was.z - z) ** 2) : 0
					const stood = step < 0.03 ? (was?.stood ?? world.time) : world.time
					const over = world.time - stood >= RESTS
					// (the run a blow has spent starts over)
					const spent = (was?.far ?? 0) >= STEP && !hasBuff(one, 'rc.longroad')
					const far = over || spent ? 0 : Math.min((was?.far ?? 0) + (step > LEAP ? 0 : step), STEP * STEPS)
					one.set(road, { x, z, far, stood })
					if (far >= STEP) pile(world, one, 'rc.longroad', Math.floor(far / STEP))
					else if (over && hasBuff(one, 'rc.longroad')) removeBuff(world, one, 'rc.longroad')
				}
			}
		},
		{
			// who goes in the bellwether's train
			name: 'rc.bram.bell',
			every: 6,
			update(world) {
				for (const ram of world.missiles) {
					const caster = ram.effect === bell ? world.get(ram.source) : undefined
					if (!caster) continue
					const ones = world.spatial.query(ram.x, ram.z, BELL.train + 1, []).filter((one) => one.alive && !one.hidden && one.def.kind === 'unit')
					for (const one of ones.sort((a, b) => a.id - b.id)) {
						if (one.def.ignored || !world.areAllies(caster.owner, one.owner) || !follows(ram, one.pos)) continue
						for (const { id } of [...one.buffs]) if (onlySlows(world.registry.buff(id))) removeBuff(world, one, id)
						applyBuff(world, one, 'rc.mustered', undefined, caster, ram.level)
					}
				}
			}
		}
	],
	hooks: [
		defineHook({
			hook: 'beforeBuff',
			id: 'rc.bram.train',
			run(_world, event) {
				if (onlySlows(event.buff) && hasBuff(event.target, 'rc.mustered')) event.cancel()
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.bram.herd',
			run(world, { caster, ability, level }) {
				if (ability.id !== 'stampede') return
				// pressed again: all that still run turn round, and run as far as they have come
				if (ability.target === 'none') {
					const hit = new Set<number>()
					for (const one of world.missiles) {
						if (one.source !== caster.id || one.effect !== ram) continue
						Object.assign(one, { effect: ramBack, dx: -one.dx, dz: -one.dz, left: one.travelled, hit })
					}
					return
				}
				const middle = [...world.missiles].reverse().find((one) => one.source === caster.id && one.effect === ram)
				if (!middle) return
				const { dx, dz } = middle
				for (let i = 0; i < RAMS; i++) {
					const aside = (i - (RAMS - 1) / 2) * GAP
					if (!aside) continue
					const from = { x: caster.pos.x + dz * aside, z: caster.pos.z - dx * aside }
					const [sent] = launchMissile({ world, caster, ability, level, origin: from, point: { x: from.x + dx * 10, z: from.z + dz * 10 } }, ram)
					// who is between two of them is run down once
					sent.hit = middle.hit
				}
			}
		})
	]
}
