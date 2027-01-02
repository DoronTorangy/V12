/** Skarneth, the Promisemaker: a battle mage. Whoever lets him touch them three times has paid for his health, and nobody who fell is done */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	defineListener,
	type Entity,
	type EntityId,
	entityDied,
	hasBuff,
	heroState,
	illusion,
	laneMinion,
	moving,
	portal,
	removeBuff,
	statsOf,
	summoned,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { along, foe, great, innate, self, spot } from '../kit'
import { makeLike } from './malcor'
import type { HeroPart } from './part'

const RISEN = 'rc.risen'
/** A hero who got up, by how they fought */
const HUSK = 'rc.husk'
const FAR_HUSK = 'rc.farhusk'
/** The dead: how long one can still be raised, from how far, how many, and how long they stay up */
const DEAD = { lies: 10, reach: 9, most: 6, minion: 20, hero: 10 }
/** What of their damage a hero who got up does */
const HUSKS = { dealt: 0.6, taken: 1.25 }
/** What comes back of what a debtor does */
const HALF = 0.5
/** An ability that hurts the same one again within so many seconds is still the same one: no cooldown of his is as short */
const SAME = 3
/** How long a hero owes him */
const OWES = 8
const SETTLED = 'settled'

/** Who fell lately and where, for as long as one of him is in the match */
const fallen = defineComponent<{ id: EntityId; type: string; x: number; z: number; until: number; hero?: boolean }[]>({
	id: 'rc.lately',
	default: () => []
})
/** On a hero he hit: when each of his abilities last counted, how many they owe him for and until when, and the one that heals him */
const print = defineComponent<{ by: EntityId; last: Record<string, number>; owes: number; until: number; pays?: string }>({ id: 'rc.print' })

const unit: UnitTypeDef = {
	id: 'skarneth',
	name: 'Skarneth',
	description: 'He opened the gates of his own world once, to save his family. He keeps every bargain to the letter.',
	kind: 'unit',
	radius: 0.55,
	tags: ['hero', 'mage'],
	stats: {
		health: 600,
		healthRegen: 1.2,
		mana: 410,
		manaRegen: 2.3,
		attackDamage: 54,
		attackSpeed: 0.64,
		attackRange: 5.5,
		armor: 25,
		magicResist: 32,
		moveSpeed: 4.3
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8, projectileSpeed: 17 }],
	hero: {
		growth: {
			stats: { health: 98, mana: 44, attackDamage: 3.1, armor: 4.1, magicResist: 1.3, healthRegen: 0.12, manaRegen: 0.13 },
			percent: { attackSpeed: 0.015 }
		},
		learns: ['coldclause', 'fairbargain', 'opengate', 'nobodyleft'],
		innate: 'smallprint'
	}
}

/** His gate: how long it stands open, how wide its mouth is, and how long before the same one can go through again */
const GATE = { open: 4, mouth: 0.95, again: 1 } as const
const DOOR = 'rc.opengate'
/** Who walks through nothing: they belong where they are */
const STAYS = ['gaol', 'host', 'guardian']
/** Where he stood as he opened it */
const stoodAt = defineComponent<{ x: number; z: number }>({ id: 'rc.stoodat' })
/** One end of a gate: the other one, and who stands in its mouth and has not walked into it (they came out there, or were there before it) */
const leadsTo = defineComponent<{ other: EntityId; inside: EntityId[] }>({ id: 'rc.leadsto', index: true })
/** When somebody last came through one */
const cameOut = defineComponent<{ at: number }>({ id: 'rc.cameout' })

const LINE = { shape: 'line', length: 7.5, width: 0.9, affects: 'enemies' } as const

const abilities = [
	innate({
		id: 'smallprint',
		name: 'Small Print',
		description: 'A hero he hit with two abilities within 8 seconds owes him: the third one heals him for what it does',
		effects: []
	}),
	along({
		id: 'coldclause',
		name: 'Cold Clause',
		description: 'A line of pale fire along the ground: {damage} to who is in it or comes into it. It stays for 2 seconds, and slows',
		hotkey: 'Q',
		range: 7.5,
		manaCost: [50, 60, 70, 80],
		cooldown: [7, 6.5, 6, 5.5],
		effects: [
			{
				type: 'zone',
				duration: 2,
				...LINE,
				effects: [
					{ type: 'damage', amount: [5, 8, 11, 14], scaling: { abilityPower: 0.03 }, ...LINE },
					{ type: 'buff', buff: 'rc.slowed', duration: 0.5, ...LINE }
				],
				onEnter: [{ type: 'damage', amount: [60, 95, 130, 165], scaling: { abilityPower: 0.5 } }]
			}
		]
	}),
	foe({
		id: 'fairbargain',
		name: 'Fair Bargain',
		description: 'One enemy hero signs: {damage}, and for 4 seconds half of what they do to others is done to them',
		hotkey: 'W',
		targets: { enemies: true, heroes: true, kinds: ['unit'] },
		range: 6.5,
		manaCost: 70,
		cooldown: [16, 15, 14, 13],
		effects: [
			{ type: 'damage', amount: [60, 90, 120, 150], scaling: { abilityPower: 0.45 } },
			{ type: 'buff', buff: 'rc.bargained' }
		]
	}),
	spot({
		id: 'opengate',
		name: 'Open Gate',
		description:
			'He steps out where he points, and the cold comes with him: {damage} to enemies there, who are much slower for a moment. The gate stays open at both ends for 4 seconds: whoever walks into one comes out of the other, he, his friends and his enemies',
		hotkey: 'E',
		range: 5.5,
		manaCost: [70, 75, 80, 85],
		cooldown: [18, 16, 14, 12],
		effects: [
			{ type: 'blink', distance: 5.5 },
			{ type: 'damage', amount: [70, 110, 150, 190], scaling: { abilityPower: 0.55 }, radius: 2.6, affects: 'enemies' },
			{ type: 'buff', buff: 'rc.chilled', radius: 2.6, affects: 'enemies' }
		]
	}),
	great(
		self({
			id: 'nobodyleft',
			name: 'Nobody Left Behind',
			description:
				'Up to six of those who died near him in the last 10 seconds get up for him, for 20 seconds. A hero who fell there gets up too, for 10 seconds',
			hotkey: 'R',
			castTime: 0.5,
			// (who lies there is the rules' to know: `raise`)
			effects: [],
			ai: (view, caster) => (view.enemies.some(({ type }) => view.registry.unit(type).hero) ? { point: { x: caster.x, z: caster.z } } : null)
		})
	)
]

const buffs: BuffDef[] = [
	{
		id: 'rc.owes',
		name: 'Small Print',
		description: 'At two, his next ability heals him',
		harmful: true,
		duration: 8,
		stacking: 'refresh',
		maxStacks: 2
	},
	{
		id: 'rc.bargained',
		name: 'Fair Bargain',
		description: 'Half of what they do to others is done to them',
		harmful: true,
		duration: 4,
		stacking: 'refresh'
	},
	{ id: 'rc.chilled', name: 'Chilled', harmful: true, duration: 1.5, stacking: 'refresh', percent: { moveSpeed: [-0.35, -0.4, -0.45, -0.5] } },
	{
		id: 'rc.called',
		name: 'Nobody Left Behind',
		description: 'Up again, for him',
		dispellable: false,
		stats: { health: [0, 140, 280], attackDamage: [0, 12, 24] },
		change: (world, _one, { source }) => {
			const his = world.get(source)
			return his && { stats: { health: statsOf(world, his).abilityPower * 0.6, attackDamage: statsOf(world, his).abilityPower * 0.08 } }
		}
	}
]

/** Counts one of his abilities against a hero: the third heals him, for as long as it goes on hurting them */
function reads(world: World, his: Entity, debtor: Entity, ability: string, taken: number): void {
	let page = debtor.get(print)
	if (page?.by !== his.id) debtor.set(print, (page = { by: his.id, last: {}, owes: 0, until: 0 }))
	const again = world.time - (page.last[ability] ?? -SAME) < SAME
	if (!again) {
		page.last[ability] = world.time
		// (kept here, not on the buff alone: whoever the third one kills carries none any more)
		const owed = world.time < page.until ? page.owes : 0
		if (owed >= 2) {
			page.pays = ability
			page.owes = 0
			removeBuff(world, debtor, 'rc.owes')
		} else {
			if (page.pays === ability) delete page.pays
			page.owes = owed + 1
			page.until = world.time + OWES
			const owes = applyBuff(world, debtor, 'rc.owes', undefined, his)
			if (owes) owes.stacks = page.owes
		}
	}
	if (page.pays === ability && his.alive) world.heal(his, taken, his)
	// death pays all debts
	if (!debtor.alive) debtor.remove(print)
}

/** Who stands in the mouth of one end */
const inMouth = (world: World, door: Entity): Entity[] =>
	world.spatial
		.query(door.pos.x, door.pos.z, GATE.mouth, [])
		.filter((one) => {
			if (!one.alive || one.hidden || !one.isUnit || one.def.ignored || one.def.invulnerable || !one.get(moving)) return false
			if (one.def.tags?.some((tag) => STAYS.includes(tag))) return false
			return (one.pos.x - door.pos.x) ** 2 + (one.pos.z - door.pos.z) ** 2 <= GATE.mouth ** 2
		})
		.sort((a, b) => a.id - b.id)

/** Opens it between where he stood and where he is now: whoever is in a mouth already has to step out of it first */
function opens(world: World, his: Entity): void {
	const from = his.get(stoodAt)
	if (!from || (from.x - his.pos.x) ** 2 + (from.z - his.pos.z) ** 2 < 1) return
	// (both face whoever looks on, from the south)
	const [here, there] = [from, his.pos].map(({ x, z }) => world.spawn(DOOR, his.owner, { x, z }, { facing: 0, lifetime: GATE.open }))
	for (const [door, other] of [
		[here, there],
		[there, here]
	])
		// (he is in the far one by now, which the land is not told of until the next tick)
		door.set(leadsTo, { other: other.id, inside: [...inMouth(world, door).map(({ id }) => id), ...(door === there ? [his.id] : [])] })
}

/** The end of an open gate that is nearest to somebody, and where it leads */
export function gateNear(world: World, to: Entity, reach: number): { at: Entity; out: Entity } | undefined {
	let found: { at: Entity; out: Entity } | undefined
	let least = reach ** 2
	for (const at of world.index.with(leadsTo)) {
		const out = at.alive ? world.get(at.get(leadsTo)!.other) : undefined
		if (out?.alive && near(at.pos, to) < least) [found, least] = [{ at, out }, near(at.pos, to)]
	}
	return found
}

function walksThrough(world: World, door: Entity): void {
	const state = door.get(leadsTo)!
	const out = world.get(state.other)
	if (!out?.alive) return
	const here = inMouth(world, door)
	state.inside = state.inside.filter((id) => {
		const one = world.get(id)
		return !!one?.alive && near(door.pos, one) <= GATE.mouth ** 2
	})
	for (const one of here) {
		if (state.inside.includes(one.id) || world.time - (one.get(cameOut)?.at ?? -GATE.again) < GATE.again) continue
		one.set(cameOut, { at: world.time })
		out.get(leadsTo)!.inside.push(one.id)
		// (a minion goes on down its lane; anybody else has arrived, and does not turn round to where they were going)
		if (!one.has(laneMinion)) portal(world, one, out.pos)
		else {
			world.place(one, { ...out.pos })
			one.prevPos.x = one.pos.x
			one.prevPos.z = one.pos.z
		}
	}
}

const near = (at: { x: number; z: number }, his: Entity) => (at.x - his.pos.x) ** 2 + (at.z - his.pos.z) ** 2

/** Those who can still get up near him: the heroes first, then the nearest */
const lying = (world: World, his: Entity) =>
	world
		.state(fallen)
		.filter((one) => one.until > world.time && near(one, his) <= DEAD.reach ** 2)
		.sort((a, b) => Number(!!b.hero) - Number(!!a.hero) || near(a, his) - near(b, his) || a.id - b.id)
		.slice(0, DEAD.most)

function raise(world: World, his: Entity, level: number): void {
	const up = lying(world, his)
	world.setState(
		fallen,
		world.state(fallen).filter((one) => !up.includes(one))
	)
	for (const one of up) {
		// (a hero waits out of the world, and is found among its player's)
		const hero = one.hero ? [...world.index.with(heroState)].find(({ id }) => id === one.id) : undefined
		const type = !hero ? RISEN : hero.def.attacks?.[0]?.projectileSpeed ? FAR_HUSK : HUSK
		const risen = world.spawn(type, his.owner, { x: one.x, z: one.z }, { facing: his.facing, lifetime: hero ? DEAD.hero : DEAD.minion })
		// what they were is what they are drawn as, in his colour
		risen.likeness = { type: one.type, owner: his.owner }
		risen.set(summoned, { by: his.id, follow: true, aggro: 'mastersAttacker', diesWithMaster: true, at: world.time })
		if (hero) {
			risen.set(illusion, { of: hero.id, ...HUSKS })
			makeLike(world, risen, hero, 1)
		} else applyBuff(world, risen, 'rc.called', Infinity, his, level)
	}
}

const up = (id: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef => ({
	id,
	name: 'Left behind',
	kind: 'unit',
	radius: 0.45,
	tags: ['risen'],
	stats: { health: 380, attackDamage: 30, attackSpeed: 0.8, attackRange: 0.8, armor: 15, magicResist: 15, moveSpeed: 4 },
	sight: 8,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 7 }],
	supply: 0,
	corpse: false,
	bounty: [8, 8],
	xp: 20,
	...more
})

export const skarneth: HeroPart = {
	unit,
	build: 'magic',
	abilities,
	buffs,
	components: [fallen, print, stoodAt, leadsTo, cameOut],
	units: [
		{
			id: DOOR,
			name: 'Open Gate',
			kind: 'unit',
			radius: 0.3,
			tags: ['thing'],
			stats: { health: 1 },
			sight: 4,
			invulnerable: true,
			ignored: true,
			supply: 0,
			corpse: false
		},
		up(RISEN),
		up(HUSK),
		up(FAR_HUSK, { attacks: [{ damagePoint: 0.4, acquisitionRange: 8, projectileSpeed: 18 }] })
	],
	looksAs: { [DOOR]: DOOR, [RISEN]: 'rendling', [HUSK]: 'rendling', [FAR_HUSK]: 'rendling' },
	hooks: [
		defineHook({
			hook: 'afterDamage',
			id: 'rc.skarneth.keeps',
			run(world, { source, target, taken, ability, tags }) {
				// (what comes back to a debtor is no blow of anybody's: two bargains would go on for ever)
				if (!source || taken <= 0 || tags?.includes(SETTLED)) return
				if (source.def.id === unit.id && ability && target.has(heroState) && unit.hero!.learns.includes(ability))
					reads(world, source, target, ability, taken)
				if (!source.alive || !source.buffs.length || !hasBuff(source, 'rc.bargained') || !world.areEnemies(source.owner, target.owner)) return
				const bargain = source.buffs.find(({ id }) => id === 'rc.bargained')!
				world.damage(source, taken * HALF, world.get(bargain.source), { damageType: 'true', ability: 'fairbargain', tags: [SETTLED] })
			}
		}),
		defineHook({
			hook: 'canCast',
			id: 'rc.skarneth.nobody',
			run(world, event) {
				if (event.ability.id === 'nobodyleft' && !lying(world, event.caster).length) event.cancel('Nobody lies here')
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.skarneth.raises',
			run(world, { caster, ability, level }) {
				if (ability.id === 'nobodyleft') raise(world, caster, level)
				if (ability.id === 'opengate' && caster.def.id === unit.id) opens(world, caster)
			}
		}),
		defineHook({
			hook: 'beforeCast',
			id: 'rc.skarneth.stood',
			run(_world, { caster, ability }) {
				if (ability.id === 'opengate') caster.set(stoodAt, { x: caster.pos.x, z: caster.pos.z })
			}
		})
	],
	systems: [
		{
			name: 'rc.skarneth.gate',
			update(world) {
				for (const door of [...world.index.with(leadsTo)]) if (door.alive) walksThrough(world, door)
			}
		}
	],
	listeners: [
		defineListener({
			id: 'rc.skarneth.counts',
			event: entityDied,
			run(world, { entity, reason }) {
				if (!entity.isUnit || (reason !== 'damage' && reason !== 'killed') || entity.def.invulnerable || entity.def.ignored) return
				if (entity.has(summoned) || entity.has(illusion)) return
				if (![...world.index.with(heroState)].some((hero) => hero.def.id === unit.id)) return
				const { id, pos, def } = entity
				const hero = entity.has(heroState)
				world.setState(fallen, [
					...world.state(fallen).filter(({ until }) => until > world.time),
					{ id, type: def.id, x: pos.x, z: pos.z, until: world.time + DEAD.lies, ...(hero && { hero }) }
				])
			}
		})
	]
}
