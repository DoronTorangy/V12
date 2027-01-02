/** Ebbe, the Drumcaller: makes a team faster. Every fourth thing he does, the drum does once more */
import {
	type AbilityAiView,
	applyBuff,
	type BuffDef,
	type BuffInstance,
	defineComponent,
	defineHook,
	type EffectDef,
	type Entity,
	holdsUp,
	landEffects,
	removeBuff,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, great, innate, pile, type Ranks, self } from '../kit'
import type { HeroPart } from './part'

/** The beat that is still to come: of which ability, how it was aimed (from him), on whom, and when */
const echo = defineComponent<{ ability: string; level: number; dx: number; dz: number; target?: number; at: number }>({ id: 'rc.echo', index: true })
/** Beats counted, and how long after the fourth it beats again */
const COUNT = 'rc.foursons'
const SONS = 4
const AFTER = 0.6

/**
 * The Rest: how wide its ring is and how wide where he beat in time, when its beats fall after the first, and how long before and after one of them a
 * press is still on it. Two presses, and no more: who drums on it all the time has used them up before it matters
 */
export const REST = { wide: 6.5, wider: 9, beats: [1.1, 2.2], early: 0.3, late: 0.15, presses: 2 } as const
const LONG = REST.beats[REST.beats.length - 1]
/** A beat of it that is heard again (Four Sons) comes so long after the last */
const ONCE_MORE = 0.7
/** What a beat after the first is told as: in its ring, or in the wider one */
const BEATS = { narrow: 'rc.restbeat', wide: 'rc.restwide' } as const
/** The Rest as it goes: where, since when, which beat comes next, when he pressed for it, and whether the fourth son adds one of his own */
const resting = defineComponent<{
	x: number
	z: number
	level: number
	start: number
	next: number
	pressed?: number
	last?: number
	again?: boolean
}>({
	id: 'rc.resting',
	index: true
})
const BASICS = ['thunderskin', 'quickbeat', 'namesspoken'] as const
type Beat = (typeof BASICS)[number] | 'therest'

const unit: UnitTypeDef = {
	id: 'drumcaller',
	name: 'Ebbe',
	description: 'An old man who has buried four sons. Their names are on the drum.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'support'],
	stats: {
		health: 570,
		healthRegen: 1.1,
		mana: 410,
		manaRegen: 2.5,
		attackDamage: 50,
		attackSpeed: 0.65,
		attackRange: 5.8,
		armor: 25,
		magicResist: 30,
		moveSpeed: 4.4
	},
	sight: 13,
	attacks: [{ damagePoint: 0.35, acquisitionRange: 8, projectileSpeed: 16 }],
	hero: {
		growth: { stats: { health: 91, mana: 48, attackDamage: 3, armor: 4, magicResist: 1.3, healthRegen: 0.11, manaRegen: 0.15 } },
		learns: [...BASICS, 'therest'],
		innate: 'foursons'
	}
}

const SKIN: Ranks = [70, 115, 160, 205]
/** What a name heals, each half second of four */
const NAME: Ranks = [9, 14, 19, 24]
const nameScaling = { abilityPower: 0.05 }

/** A beat of The Rest that is not the last: nobody of theirs says a word until a little after the next one */
const HUSHED = 1.3
const hushes: EffectDef[] = [{ type: 'buff', buff: 'rc.rest', duration: HUSHED, radius: REST.wide, affects: 'enemies' }]
const held = (radius: number, part: number): EffectDef[] => [
	{ type: 'buff', buff: 'rc.stunned', duration: [part, 1.25 * part, 1.5 * part], radius, affects: 'enemies' },
	{ type: 'removeBuff', buff: 'rc.rest', radius, affects: 'enemies' }
]

/** What each of his abilities does, whole or half as strong: a buff of half has an id of its own, for it comes on top of the whole one */
function beats(part: 1 | 0.5): Record<Beat, EffectDef[]> {
	const again = part === 1 ? '' : '.again'
	// (farther the second time, or whom the first pushed back would be out of it)
	const length = part === 1 ? 5 : 8.5
	return {
		thunderskin: [
			{
				type: 'damage',
				amount: SKIN.map((amount) => amount * part),
				scaling: { abilityPower: 0.6 * part },
				shape: 'cone',
				length,
				angle: 1.1,
				affects: 'enemies'
			},
			{ type: 'knockback', distance: 2.6 * part, speed: 12, direction: 'aim', shape: 'cone', length, angle: 1.1, affects: 'enemies' }
		],
		quickbeat: [{ type: 'buff', buff: `rc.quickened${again}`, radius: 7, affects: 'allies' }],
		namesspoken: [{ type: 'buff', buff: `rc.named${again}` }],
		therest: [
			...hushes,
			// (empty: it lies there to be seen, and to be walked out of. The beats that follow: `beatsOn`)
			{ type: 'zone', radius: REST.wide, duration: LONG, affects: 'enemies', effects: [] }
		]
	}
}
const [WHOLE, HALF] = [beats(1), beats(0.5)]

/** The computer says the name of whoever is worst off of the heroes near */
function worstOff({ registry, friends }: AbilityAiView, caster: { id: number }) {
	const share = (one: { health: number; maxHealth?: number }) => one.health / (one.maxHealth ?? one.health)
	const [one] = friends
		.filter((friend) => friend.id !== caster.id && registry.unit(friend.type).hero && share(friend) < 0.75)
		.sort((a, b) => share(a) - share(b))
	return one ? { point: { x: one.x, z: one.z }, target: one.id } : null
}

const abilities = [
	innate({
		id: 'foursons',
		name: 'Four Sons',
		description: 'Every fourth ability beats a second time, half as strong',
		effects: []
	}),
	along({
		id: 'thunderskin',
		name: 'Thunderskin',
		description: 'A beat ahead of him: {damage} to every enemy it reaches, and it pushes them back',
		hotkey: 'Q',
		range: 5,
		manaCost: [55, 60, 65, 70],
		cooldown: [9, 8.5, 8, 7.5],
		effects: WHOLE.thunderskin
	}),
	self({
		id: 'quickbeat',
		name: 'Quickbeat',
		description: 'A beat that gets into the feet: allies near walk and strike much faster, in three pulses, all of them at the same time as he does',
		hotkey: 'W',
		manaCost: [70, 75, 80, 85],
		cooldown: [15, 14, 13, 12],
		effects: WHOLE.quickbeat
	}),
	{
		...self({
			id: 'namesspoken',
			name: 'Names Spoken',
			description: 'Says an ally’s name: takes every slow off them, and heals them for {heal} each half second, for 4 seconds',
			values: { heal: { amount: NAME, scaling: nameScaling } },
			hotkey: 'E',
			range: 7.5,
			manaCost: [60, 70, 80, 90],
			cooldown: [12, 11, 10, 9],
			effects: WHOLE.namesspoken
		}),
		target: 'unit' as const,
		targets: { allies: true, self: false, kinds: ['unit' as const] },
		ai: worstOff
	},
	great(
		self({
			id: 'therest',
			name: 'The Rest',
			description:
				'Three beats, a second apart. At the first two no enemy in the ring can cast until the next. At the third whoever is in it is stunned for {stun} seconds. Press again just as the second or the third falls and it reaches much wider. He can press twice; off the beat it does nothing',
			values: { stun: { amount: [1, 1.25, 1.5] } },
			hotkey: 'R',
			cooldown: [120, 105, 90],
			castTime: 0.3,
			effects: WHOLE.therest,
			recast: { window: LONG + REST.late, count: REST.presses, target: 'none', effects: [], cooldown: 'first' }
		})
	),
	// ---- the beats after the first, for all to see
	...Object.values(BEATS).map((id) => innate({ id, name: 'The Rest', description: 'The next beat falls', effects: [] }))
]

/** Slows and nothing else: what holds somebody is not called off by a name */
function unslow(world: World, one: Entity): void {
	for (const { id } of [...one.buffs]) {
		const def = world.registry.buff(id)
		const slower = [def.percent?.moveSpeed, def.stats?.moveSpeed].some((by) => (Array.isArray(by) ? by[0] : (by ?? 0)) < 0)
		if (def.harmful && slower && !holdsUp(def)) removeBuff(world, one, id)
	}
}

/** The three pulses: how long each of them is, and from one to the next */
const PULSE = { time: 1.05, every: 1.6 }
/** Who is in time with him: each pulse goes through them as it comes */
const quickened = (again: '' | '.again'): BuffDef => {
	const pulses = (world: World, carrier: Entity, { source, level }: BuffInstance) =>
		void applyBuff(world, carrier, `rc.pulse${again}`, undefined, world.get(source), level)
	return {
		id: `rc.quickened${again}`,
		name: 'Quickbeat',
		description: 'Faster with every beat of his',
		duration: PULSE.every * 2 + PULSE.time,
		stacking: 'refresh',
		onApply: pulses,
		onTick: { every: PULSE.every, run: pulses }
	}
}
const pulse = (again: '' | '.again', part: number): BuffDef => ({
	id: `rc.pulse${again}`,
	name: 'Quickbeat',
	description: 'The beat is in their feet',
	duration: PULSE.time,
	stacking: 'refresh',
	percent: {
		attackSpeed: [0.3, 0.375, 0.45, 0.525].map((by) => by * part),
		moveSpeed: [0.18, 0.225, 0.27, 0.315].map((by) => by * part)
	}
})
const named = (id: string, part: number): BuffDef => ({
	id,
	name: 'Names Spoken',
	description: 'Healed for 4 seconds',
	duration: 4,
	stacking: 'independent',
	onApply: unslow,
	onTick: {
		every: 0.5,
		effects: [{ type: 'heal', amount: NAME.map((heal) => heal * part), scaling: { abilityPower: nameScaling.abilityPower * part } }]
	}
})

const buffs: BuffDef[] = [
	{ id: COUNT, name: 'Four Sons', description: 'After three, the next ability beats twice', maxStacks: SONS - 1, dispellable: false },
	quickened(''),
	quickened('.again'),
	pulse('', 1),
	pulse('.again', 0.5),
	named('rc.named', 1),
	named('rc.named.again', 0.5),
	{ id: 'rc.rest', name: 'The Rest', description: 'Cannot cast', harmful: true, duration: HUSHED, stacking: 'refresh', silence: true }
]

/** The drum once more, from where he is by now */
function beatAgain(world: World, ebbe: Entity): void {
	const due = ebbe.get(echo)
	if (!due || world.time < due.at) return
	ebbe.remove(echo)
	if (!ebbe.alive || ebbe.hidden) return
	if (due.ability === 'therest') {
		// (one beat more, after the last of them)
		const rest = ebbe.get(resting)
		if (rest) ebbe.set(resting, { ...rest, again: true })
		return
	}
	const target = world.get(due.target)
	// whom he named has fallen: there is nobody to say it to
	if (due.target !== undefined && (!target?.alive || target.hidden)) return
	const point = target ? { ...target.pos } : { x: ebbe.pos.x + due.dx, z: ebbe.pos.z + due.dz }
	landEffects({ world, caster: ebbe, ability: world.registry.ability(due.ability), level: due.level, target, point }, HALF[due.ability as Beat])
}

/** Seconds until the next beat of The Rest that he may press for (under 0: it has just fallen). None while there is none to come */
export function nextBeat(world: World, ebbe: Entity): number | undefined {
	const rest = ebbe.get(resting)
	if (!rest || rest.pressed !== undefined) return undefined
	const at = REST.beats[rest.next]
	return at === undefined ? undefined : rest.start + at - world.time
}

/** A press: on the beat that is about to fall it makes that one wider, and one that has only just fallen reaches the rest of the way now */
function presses(world: World, ebbe: Entity): void {
	const rest = ebbe.get(resting)
	if (!rest) return
	const since = world.time - rest.start
	const coming = REST.beats[rest.next]
	if (coming !== undefined && coming - since <= REST.early) return void ebbe.set(resting, { ...rest, pressed: rest.next })
	const fell = REST.beats[rest.next - 1]
	if (fell === undefined || since - fell > REST.late || rest.last === rest.next - 1) return
	ebbe.set(resting, { ...rest, last: rest.next - 1 })
	falls(world, ebbe, rest, rest.next - 1, true)
}

/** One of the beats after the first */
function falls(world: World, ebbe: Entity, { x, z, level }: { x: number; z: number; level: number }, which: number, wide: boolean, part = 1): void {
	const ability = world.registry.ability(wide ? BEATS.wide : BEATS.narrow)
	const radius = wide ? REST.wider : REST.wide
	const effects = which < REST.beats.length - 1 ? hushes.map((one) => ({ ...one, radius })) : held(radius, part)
	landEffects({ world, caster: ebbe, ability, level, point: { x, z } }, effects as EffectDef[])
}

/** The Rest goes on: its beats fall when they are due, and with him it ends */
function beatsOn(world: World, ebbe: Entity): void {
	const rest = ebbe.get(resting)!
	if (!ebbe.alive || ebbe.hidden) return void ebbe.remove(resting)
	const since = world.time - rest.start
	const at = REST.beats[rest.next] ?? LONG + ONCE_MORE
	if (rest.next > REST.beats.length || (rest.next === REST.beats.length && !rest.again && since > LONG + REST.late)) return void ebbe.remove(resting)
	if (since < at) return
	if (rest.next < REST.beats.length) {
		const wide = rest.pressed === rest.next
		ebbe.set(resting, { ...rest, next: rest.next + 1, pressed: undefined, ...(wide && { last: rest.next }) })
		falls(world, ebbe, rest, rest.next, wide)
	} else if (rest.again) {
		ebbe.remove(resting)
		falls(world, ebbe, rest, rest.next, false, 0.5)
	}
}

export const ebbe: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [echo, resting],
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.ebbe.counts',
			run(world, { caster, ability, level, target, point }) {
				if (caster.def.id !== unit.id || !(ability.id in HALF)) return
				if (ability.id === 'therest') {
					// (pressed again it is the same one still)
					if (ability !== world.registry.ability('therest')) return presses(world, caster)
					caster.set(resting, { x: caster.pos.x, z: caster.pos.z, level, start: world.time, next: 0 })
				}
				const counted = caster.buffs.find(({ id }) => id === COUNT)?.stacks ?? 0
				if (counted + 1 < SONS) return pile(world, caster, COUNT, counted + 1)
				removeBuff(world, caster, COUNT)
				const aimed = ability.target === 'direction'
				caster.set(echo, {
					ability: ability.id,
					level,
					dx: aimed ? point.x - caster.pos.x : 0,
					dz: aimed ? point.z - caster.pos.z : 0,
					...(target && { target: target.id }),
					at: world.time + AFTER
				})
			}
		})
	],
	systems: [
		{
			name: 'rc.ebbe.again',
			update(world) {
				for (const one of [...world.index.with(echo)]) beatAgain(world, one)
				for (const one of [...world.index.with(resting)]) beatsOn(world, one)
			}
		}
	]
}
