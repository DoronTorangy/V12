/** Malcor, the Duskregent: a trickster. There are three of him, and the wrong one cuts whoever breaks it */
import {
	applyBuff,
	baseStats,
	type BuffDef,
	canAttack,
	converted,
	defineComponent,
	defineHook,
	defineListener,
	type EffectDef,
	type Entity,
	entityDied,
	exactMath,
	hasBuff,
	heroOf,
	heroBehind,
	illusion,
	laneMinion,
	runEffects,
	statsOf,
	summoned,
	summonsOf,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate, self, spot } from '../kit'
import type { HeroPart } from './part'

const IMAGE = 'rc.mirrorimage'
/** What an image deals of his damage, and how much more it takes */
const GLASS = { dealt: 0.45, taken: 1.6 }
/** How far somebody enthralled sees whom to strike at */
const SEES = 7
/** Who bows to nobody */
const TOO_GREAT = ['gaol', 'host', 'guardian']

/** The stats that make a fighter; whoever is made after another takes these from them */
const TAKEN = ['attackDamage', 'attackSpeed', 'attackRange', 'armor', 'magicResist', 'moveSpeed', 'health'] as const
type Taken = Partial<Record<(typeof TAKEN)[number], number>>
/** What the bars over an image say beside its health: his level, and his mana as he made it. An image has neither */
export const mirrored = defineComponent<{ level: number; mana: number }>({ id: 'rc.mirrored', replicate: 'everyone' })
/** On somebody made after another: what they have of them, over what their own type gives */
export const likeness = defineComponent<Taken>({ id: 'rc.likeness' })
/** On a minion he turned: the lane it goes back to */
const turned = defineComponent<{ lane?: { lane: string; from: 0 | 1 } }>({ id: 'rc.turned', index: true })

/** Makes a unit as strong as another is at this moment, and as hurt (`health`, a part of the whole) */
export function makeLike(world: World, one: Entity, as: Entity, health: number): void {
	const [theirs, own] = [statsOf(world, as), baseStats(one.def, world.registry)]
	one.set(likeness, Object.fromEntries(TAKEN.map((stat) => [stat, theirs[stat] - own[stat]])))
	applyBuff(world, one, 'rc.likeness', Infinity, one)
	one.maxHealth = theirs.health
	one.health = theirs.health * health
}

const unit: UnitTypeDef = {
	id: 'duskregent',
	name: 'Malcor',
	description: 'He was seven when they ran. He is the last who saw it, and has told nobody.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'mage'],
	stats: {
		health: 560,
		healthRegen: 1,
		mana: 420,
		manaRegen: 2.4,
		attackDamage: 54,
		attackSpeed: 0.65,
		attackRange: 5.7,
		armor: 22,
		magicResist: 32,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.38, acquisitionRange: 8, projectileSpeed: 17 }],
	hero: {
		growth: {
			stats: { health: 92, mana: 46, attackDamage: 3.2, armor: 4, magicResist: 1.3, healthRegen: 0.1, manaRegen: 0.14 },
			percent: { attackSpeed: 0.02 }
		},
		learns: ['splinter', 'mirrorcourt', 'enthrall', 'eclipse'],
		innate: 'oldglass'
	}
}

/** The half-moons: how large, how far from the middle each begins and ends, how long that takes, and how long before they bite */
const MOONS = { radius: 3.6, from: 6.1, to: 2.5, time: 1.2, bites: 0.2 } as const
/** What is seen of them: a place nothing happens in by itself, turned the way he cast it (a unit's own effects are not turned) */
const sky: EffectDef = { type: 'zone', duration: MOONS.time + 1.6, shape: 'rect', length: 0.1, width: 0.1, effects: [] }
const MOON = 'rc.eclipse'
const TOUCH = { amount: [110, 175, 240], scaling: { abilityPower: 0.5 } }
const MEET = { amount: [60, 95, 130], scaling: { abilityPower: 0.25 } }
const touched: EffectDef[] = [
	{ type: 'damage', ...TOUCH },
	{ type: 'buff', buff: 'rc.slowed', duration: 1.2 }
]
const met: EffectDef[] = [
	{ type: 'damage', ...MEET },
	{ type: 'buff', buff: 'rc.terrified' },
	{ type: 'buff', buff: 'rc.benighted' }
]
/** On the place they close on: whose it is, since when, the way he cast it, and who was touched */
const closing = defineComponent<{ by: number; level: number; at: number; dx: number; dz: number; struck: number[] }>({
	id: 'rc.closing',
	index: true
})

/** The shard and the three it breaks into; for an image, the same with nothing in it */
const shard = (real: boolean): EffectDef & { type: 'missile' } => {
	const cuts = (amount: number[], abilityPower: number): EffectDef[] => (real ? [{ type: 'damage', amount, scaling: { abilityPower } }] : [])
	return {
		type: 'missile',
		speed: 19,
		distance: 6.5,
		radius: 0.45,
		effects: cuts([70, 110, 150, 190], 0.55),
		split: [{ type: 'missile', count: 3, spread: 1, speed: 19, distance: 4, radius: 0.4, effects: cuts([45, 70, 95, 120], 0.35) }]
	}
}

const abilities = [
	innate({
		id: 'oldglass',
		name: 'Old Glass',
		description:
			'Whoever breaks one of his images is slowed by a third and marked for 4 seconds: his side sees them, and they are hurt a tenth more by everything',
		effects: []
	}),
	along({
		id: 'splinter',
		name: 'Splinter',
		description:
			'A shard of dark glass through everybody in line for {damage}. At the end of its way it splits in three. His images throw it too, for show',
		hotkey: 'Q',
		range: 9.5,
		manaCost: [50, 60, 70, 80],
		cooldown: [7, 6.5, 6, 5.5],
		effects: [shard(true), { ...shard(false), origin: { proxy: IMAGE, pick: 'all' } }]
	}),
	self({
		id: 'mirrorcourt',
		name: 'Mirrorcourt',
		description: 'Two of him step out of the glass for 10 seconds. Once in that time he may change places with the one nearest to where he points',
		hotkey: 'W',
		manaCost: [70, 80, 90, 100],
		cooldown: [20, 18, 16, 14],
		effects: [{ type: 'summon', unit: IMAGE, count: 2, lifetime: 10, spread: 1.5 }],
		recast: {
			window: 10,
			target: 'point',
			range: 25,
			cooldown: 'first',
			effects: [{ type: 'swap', origin: { proxy: IMAGE, pick: 'nearest', target: true } }]
		}
	}),
	foe({
		id: 'enthrall',
		name: 'Enthrall',
		description: 'A minion or a monster fights for him for a while. A hero strikes at whoever is nearest for a moment, friends too',
		hotkey: 'E',
		range: 6,
		manaCost: 80,
		cooldown: [18, 16.5, 15, 13.5],
		effects: [
			{
				type: 'if',
				target: { hero: true },
				effects: [
					{ type: 'damage', amount: [60, 90, 120, 150], scaling: { abilityPower: 0.4 } },
					{ type: 'buff', buff: 'rc.enthralled', duration: [0.9, 1.1, 1.3, 1.5] }
				],
				otherwise: [{ type: 'convert', duration: [10, 13, 16, 20] }]
			}
		]
	}),
	great(
		spot({
			id: 'eclipse',
			name: 'Eclipse',
			description:
				'Two half-moons of darkness close on a place from both sides, for a little over a second. Whoever one of them touches takes {damage} and is slowed. Whoever stands where they meet takes {meet} more, flees from him, and hits softer for 5 seconds. The ends stay open: run out there',
			values: { damage: TOUCH, meet: MEET },
			hotkey: 'R',
			range: 8,
			castTime: 0.5,
			aim: { shape: 'circle', radius: MOONS.radius },
			// (the moons are in code: `closes`)
			effects: []
		})
	)
]

/** Turns whoever is enthralled on the nearest there is: a taunt goes for its source, so that is who its source is made */
function nearest(world: World, one: Entity): number {
	let [found, least] = [undefined as Entity | undefined, Infinity]
	for (const other of world.spatial.query(one.pos.x, one.pos.z, SEES, [])) {
		if (other === one || !other.isUnit || other.def.ignored || !world.isVisibleTo(other, world.player(one.owner).team)) continue
		if (!canAttack(world, one, other, true)) continue
		const far = (other.pos.x - one.pos.x) ** 2 + (other.pos.z - one.pos.z) ** 2
		if (far < least || (far === least && found && other.id < found.id)) [found, least] = [other, far]
	}
	return found?.id ?? 0
}

const buffs: BuffDef[] = [
	{
		id: 'rc.likeness',
		name: 'Likeness',
		description: 'As strong as whoever it was made after',
		dispellable: false,
		change: (_world, one) => ({ stats: { ...one.get(likeness) } })
	},
	{
		id: 'rc.glassed',
		name: 'Old Glass',
		description: 'Slowed, seen by his side, and hurt more',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		percent: { moveSpeed: -0.33 },
		stats: { incomingDamage: 0.1 },
		onTick: {
			every: 0.25,
			run(world, { pos }, { source }) {
				const his = world.get(source)
				if (his) world.reveal(world.player(his.owner).team, pos, 1.5, 0.4, { quiet: true })
			}
		}
	},
	{
		id: 'rc.enthralled',
		name: 'Enthralled',
		description: 'Strikes at whoever is nearest, friends too',
		harmful: true,
		duration: 1.5,
		stacking: 'refresh',
		control: 'taunt',
		onApply: (world, one, buff) => void (buff.source = nearest(world, one)),
		onTick: { every: 0.1, run: (world, one, buff) => void (buff.source = nearest(world, one)) }
	},
	{ id: 'rc.terrified', name: 'Terrified', harmful: true, duration: 1.25, stacking: 'refresh', control: 'fear' },
	{
		id: 'rc.benighted',
		name: 'Benighted',
		description: 'Hits softer',
		harmful: true,
		duration: 5,
		stacking: 'refresh',
		stats: { outgoingDamage: [-0.2, -0.27, -0.34] }
	}
]

/** One moment of the two moons: each comes in from its side, its round edge first. Where they meet is a narrow lens, and what is ahead and behind is open */
function closes(world: World, place: Entity): void {
	const state = place.get(closing)!
	const his = world.get(state.by)
	const age = world.time - state.at
	if (!his || age < MOONS.bites) return
	const out = MOONS.from + (MOONS.to - MOONS.from) * Math.min(1, age / MOONS.time)
	const ability = world.registry.ability('eclipse')
	const done = age >= MOONS.time
	const hit = (target: Entity, effects: EffectDef[]) =>
		runEffects({ world, caster: his, ability, level: state.level, target, point: { ...target.pos } }, effects)
	for (const one of world.spatial.query(place.pos.x, place.pos.z, MOONS.from + 1, []).sort((a, b) => a.id - b.id)) {
		if (!one.alive || one.hidden || !one.isUnit || one.def.invulnerable || one.def.ignored || !world.areEnemies(one.owner, his.owner)) continue
		const [x, z] = [one.pos.x - place.pos.x, one.pos.z - place.pos.z]
		const ahead = x * state.dx + z * state.dz
		const side = x * state.dz - z * state.dx
		const reach = (MOONS.radius + one.def.radius) ** 2
		const [left, right] = [-1, 1].map((way) => side * way <= out && ahead ** 2 + (side - way * out) ** 2 <= reach)
		if ((left || right) && !state.struck.includes(one.id)) {
			state.struck.push(one.id)
			hit(one, touched)
		}
		if (done && left && right && one.alive) hit(one, met)
	}
	if (done) world.kill(place, undefined, false, 'expired')
}

/** A minion or a monster that was made his walks with him, and what it kills is his; a minion is no longer of its lane */
function take(world: World, his: Entity, one: Entity): void {
	if (!one.has(converted)) return
	const lane = one.get(laneMinion)
	if (!one.has(turned)) one.set(turned, lane ? { lane: { lane: lane.lane, from: lane.from } } : {})
	one.remove(laneMinion)
	one.set(summoned, { by: his.id, follow: true, aggro: 'mastersAttacker', diesWithMaster: false, at: world.time })
}

/** Its own again: a minion goes on down its lane */
function giveBack(world: World, one: Entity): void {
	const { lane } = one.get(turned)!
	one.remove(turned)
	one.remove(summoned)
	if (!lane) return
	one.set(laneMinion, { ...lane })
	const towards = lane.from === 0 ? 'last' : 'first'
	world.issue({ type: 'order', player: one.owner, entities: [one.id], order: { type: 'attackPath', path: lane.lane, towards } })
}

export const malcor: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [likeness, turned, mirrored, closing],
	units: [
		{
			id: IMAGE,
			name: unit.name,
			kind: 'unit',
			radius: unit.radius,
			tags: ['image'],
			stats: { health: 100, attackDamage: 1, attackSpeed: 0.65, attackRange: 5.7, moveSpeed: 4.35 },
			sight: 8,
			attacks: unit.attacks,
			supply: 0,
			corpse: false,
			bounty: [0, 0],
			xp: 0
		},
		{
			id: MOON,
			name: 'Eclipse',
			kind: 'unit',
			radius: 0.3,
			tags: ['thing'],
			stats: { health: 1 },
			sight: 5,
			invulnerable: true,
			ignored: true,
			supply: 0,
			corpse: false
		}
	],
	looksAs: { [IMAGE]: unit.id, [MOON]: MOON },
	hooks: [
		defineHook({
			hook: 'afterCast',
			id: 'rc.malcor.casts',
			run(world, { caster, ability, level, target, point }) {
				if (caster.def.id !== unit.id) return
				if (ability.id === 'eclipse') {
					const [x, z] = [point.x - caster.pos.x, point.z - caster.pos.z]
					const length = exactMath.hypot(x, z)
					// (on himself: the way he faces)
					const [dx, dz] = length > 0.05 ? [x / length, z / length] : [exactMath.sin(caster.facing), exactMath.cos(caster.facing)]
					const place = world.spawn(MOON, caster.owner, { x: point.x, z: point.z }, { facing: 0, lifetime: MOONS.time + 1 })
					const at = { x: point.x, z: point.z }
					runEffects({ world, caster, ability, level, origin: at, point: at, heading: exactMath.atan2(dx, dz) }, [sky])
					place.set(closing, { by: caster.id, level, at: world.time, dx, dz, struck: [] })
				}
				if (ability.id === 'enthrall' && target?.alive) take(world, caster, target)
				if (ability.id !== 'mirrorcourt') return
				for (const image of summonsOf(world, caster)) {
					if (image.def.id !== IMAGE || image.has(illusion)) continue
					image.set(illusion, { of: caster.id, ...GLASS })
					makeLike(world, image, caster, caster.health / caster.maxHealth)
					image.likeness = { type: caster.def.id, owner: caster.owner }
					image.set(mirrored, { level: heroOf(caster)?.level ?? 1, mana: caster.maxMana > 0 ? caster.mana / caster.maxMana : 0 })
				}
			}
		}),
		defineHook({
			hook: 'canTarget',
			id: 'rc.malcor.bows',
			run(_world, event) {
				if (event.ability.id === 'enthrall' && event.target.def.tags?.some((tag) => TOO_GREAT.includes(tag))) event.cancel('It bows to nobody')
			}
		}),
		// who is enthralled strikes their own too: a taunt asks as an order does
		defineHook({
			hook: 'canAttack',
			id: 'rc.malcor.friends',
			run(world, event) {
				const { attacker, target } = event
				if (!event.cancelled || !event.ordered || !attacker.buffs.length || !hasBuff(attacker, 'rc.enthralled')) return
				if (target.isUnit && world.areAllies(attacker.owner, target.owner)) event.cancelled = false
			}
		})
	],
	listeners: [
		defineListener({
			id: 'rc.malcor.glass',
			event: entityDied,
			run(world, { entity, killer }) {
				if (entity.def.id !== IMAGE || !killer?.alive || !killer.isUnit) return
				const his = heroBehind(world, entity)
				if (his && world.areEnemies(his.owner, killer.owner)) applyBuff(world, killer, 'rc.glassed', undefined, his)
			}
		})
	],
	systems: [
		{
			name: 'rc.malcor.moons',
			update(world) {
				for (const place of [...world.index.with(closing)]) if (place.alive) closes(world, place)
			}
		},
		{
			name: 'rc.malcor.back',
			every: 3,
			update(world) {
				for (const one of [...world.index.with(turned)]) if (one.alive && !one.has(converted)) giveBack(world, one)
			}
		}
	]
}
