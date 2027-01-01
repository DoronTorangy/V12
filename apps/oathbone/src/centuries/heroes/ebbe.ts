/** Ebbe, the Drumcaller: makes a team faster. Every fourth thing he does, the drum does once more */
import {
	type AbilityAiView,
	type BuffDef,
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

const RING = 6.5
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
			{ type: 'buff', buff: 'rc.rest', duration: 2 * part, radius: RING, affects: 'enemies' },
			{
				// (empty but for its end: it lies there to be seen, and to be walked out of)
				type: 'zone',
				radius: RING,
				duration: 2,
				affects: 'enemies',
				effects: [],
				onEnd: [{ type: 'buff', buff: 'rc.stunned', duration: [part, 1.25 * part, 1.5 * part], radius: RING, affects: 'enemies' }]
			}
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
		description: 'A beat that gets into the feet: allies near walk and strike faster for 5 seconds',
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
				'One beat, and no enemy in a wide ring can cast for 2 seconds. Then comes the next: whoever is in the ring is stunned for {stun} seconds',
			values: { stun: { amount: [1, 1.25, 1.5] } },
			hotkey: 'R',
			cooldown: [120, 105, 90],
			castTime: 0.3,
			effects: WHOLE.therest
		})
	)
]

/** Slows and nothing else: what holds somebody is not called off by a name */
function unslow(world: World, one: Entity): void {
	for (const { id } of [...one.buffs]) {
		const def = world.registry.buff(id)
		const slower = [def.percent?.moveSpeed, def.stats?.moveSpeed].some((by) => (Array.isArray(by) ? by[0] : (by ?? 0)) < 0)
		if (def.harmful && slower && !holdsUp(def)) removeBuff(world, one, id)
	}
}

const quickened = (id: string, part: number): BuffDef => ({
	id,
	name: 'Quickbeat',
	duration: 5,
	stacking: 'refresh',
	percent: {
		attackSpeed: [0.2, 0.25, 0.3, 0.35].map((by) => by * part),
		moveSpeed: [0.12, 0.15, 0.18, 0.21].map((by) => by * part)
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
	quickened('rc.quickened', 1),
	quickened('rc.quickened.again', 0.5),
	named('rc.named', 1),
	named('rc.named.again', 0.5),
	{ id: 'rc.rest', name: 'The Rest', description: 'Cannot cast', harmful: true, duration: 2, silence: true }
]

/** The drum once more, from where he is by now */
function beatAgain(world: World, ebbe: Entity): void {
	const due = ebbe.get(echo)
	if (!due || world.time < due.at) return
	ebbe.remove(echo)
	if (!ebbe.alive || ebbe.hidden) return
	const target = world.get(due.target)
	// whom he named has fallen: there is nobody to say it to
	if (due.target !== undefined && (!target?.alive || target.hidden)) return
	const point = target ? { ...target.pos } : { x: ebbe.pos.x + due.dx, z: ebbe.pos.z + due.dz }
	landEffects({ world, caster: ebbe, ability: world.registry.ability(due.ability), level: due.level, target, point }, HALF[due.ability as Beat])
}

export const ebbe: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [echo],
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.ebbe.counts',
			run(world, { caster, ability, level, target, point }) {
				if (caster.def.id !== unit.id || !(ability.id in HALF)) return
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
			}
		}
	]
}
