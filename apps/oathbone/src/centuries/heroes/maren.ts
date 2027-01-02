/** Maren, the Reefpiker: a fighter with reach. She wants them at the very point of the pike, and not a step nearer */
import {
	applyBuff,
	type BuffDef,
	dashing,
	defineComponent,
	defineHook,
	distanceToEdge,
	edgeDistance,
	type EffectContext,
	type EffectDef,
	effectHeading,
	type Entity,
	type EntityId,
	exactMath,
	hasBuff,
	isUnstoppable,
	landEffects,
	mayReach,
	movedBy,
	removeBuff,
	startDash,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { along, great, innate, self, spot } from '../kit'
import { atNearest, withNear } from './aldrec'
import { builtPool } from '../resources'
import { builds } from './built'
import type { HeroPart } from './part'

/** Pikewall: from where on it is the point that strikes, and how near is too near */
const PIKE = { point: 1.3, near: 0.7, more: 1.3, less: 0.8 }
/** The line she holds: half its length, how far behind it shelters, and for how many seconds */
export const GAP = { half: 4.5, deep: 6, back: 2.5, speed: 11, lasts: 5 }
const crossing = { amount: [150, 225, 300], scaling: { attackDamage: 0.6 } }
const HURTS: EffectDef = { type: 'damage', ...crossing, damageType: 'physical' }
/** Dead Reef: for how long it stands, and what it does as it breaks */
const REEF = 4
const splinters = { amount: [70, 110, 150, 190], scaling: { attackDamage: 0.4 } }
const BURSTS: EffectDef = { type: 'damage', ...splinters, damageType: 'physical', radius: 3.2, affects: 'enemies' }

/** The wall of it that grows behind her: a piece, how many, how far from one to the next, and how far behind her */
export const CORAL = { unit: 'rc.coral', pieces: 5, apart: 1, back: 2.1 } as const
/** On a piece of it: who it grew behind. It stands as long as the reef is on her */
const grown = defineComponent<{ of: EntityId }>({ id: 'rc.grownbehind', index: true })

/** A low wall across her back. None of it grows where somebody stands: they would be in it */
function grows(world: World, maren: Entity, seconds: number): void {
	const [sin, cos] = [exactMath.sin(maren.facing), exactMath.cos(maren.facing)]
	const taken = new Set<string>()
	for (let i = 0; i < CORAL.pieces; i++) {
		const side = (i - (CORAL.pieces - 1) / 2) * CORAL.apart
		// (what blocks the way stands on whole cells: no two on one)
		const at = {
			x: Math.floor(maren.pos.x - sin * CORAL.back + cos * side) + 0.5,
			z: Math.floor(maren.pos.z - cos * CORAL.back - sin * side) + 0.5
		}
		const cell = `${at.x} ${at.z}`
		if (taken.has(cell)) continue
		taken.add(cell)
		const free = world.nav.closestPoint(at, 0.3)
		if (!free || world.spatial.query(at.x, at.z, 2, []).some((one) => one.alive && !one.hidden && one.isUnit && distanceToEdge(at, one) < 0.6))
			continue
		world.spawn(CORAL.unit, maren.owner, at, { facing: maren.facing, lifetime: seconds }).set(grown, { of: maren.id })
	}
}

interface Gap {
	x: number
	z: number
	/** The way it faces, from her to them */
	dx: number
	dz: number
	level: number
	until: number
	/** Of each enemy about: how far before the line it was last, behind it under nothing; and until when it is in the air */
	seen: { id: EntityId; at: number; thrown: number }[]
}
/** The line she holds, told to everybody: where it lies, which way it faces, and until when */
export const gap = defineComponent<Gap, Omit<Gap, 'seen' | 'level'>>({
	id: 'rc.gap',
	index: true,
	replicate: 'everyone',
	snapshot: ({ x, z, dx, dz, until }) => ({ x, z, dx, dz, until }),
	same: (a, b) => a.x === b.x && a.z === b.z && a.until === b.until
})

const unit: UnitTypeDef = {
	id: 'reefpiker',
	name: 'Maren',
	description: 'She stood in the gap at Saltmarsh until the reef had begun to grow on her.',
	kind: 'unit',
	radius: 0.5,
	tags: ['hero', 'fighter'],
	stats: {
		health: 610,
		healthRegen: 1.5,
		attackDamage: 60,
		attackSpeed: 0.66,
		attackRange: 2.1,
		armor: 32,
		magicResist: 31,
		moveSpeed: 4.35
	},
	sight: 13,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	pools: builtPool('grit', 'Grit', '#d8433a', 'rc.gritted'),
	hero: {
		growth: {
			stats: { health: 97, attackDamage: 3.5, armor: 4.1, magicResist: 1.4, healthRegen: 0.14 },
			percent: { attackSpeed: 0.025 }
		},
		learns: ['longthrust', 'deadreef', 'vault', 'saltmarsh'],
		innate: 'pikewall'
	}
}

/** She stands, and every blow given and taken there is so much more (`built.ts`) */
const grit = builds({ hero: unit.id, pool: 'grit', buff: { id: 'rc.gritted', name: 'Gritted Teeth' }, spend: ['longthrust', 'deadreef'] })

const abilities = [
	innate({
		id: 'pikewall',
		name: 'Pikewall',
		description: 'Blows with the very point of the pike hurt 30% more and slow for a second. Up close they hurt 20% less',
		effects: []
	}),
	along({
		id: 'longthrust',
		name: 'Long Thrust',
		description: 'A stab far ahead, through everybody: {damage} physical damage. She holds two of them',
		hotkey: 'Q',
		range: 5.5,
		cooldown: 0.8,
		charges: { count: 2, refill: [9, 8, 7, 6] },
		castTime: 0.3,
		ai: atNearest(5.5, 'all'),
		effects: [
			{
				type: 'damage',
				amount: [60, 95, 130, 180],
				scaling: { attackDamage: 0.7 },
				damageType: 'physical',
				shape: 'line',
				length: 5.5,
				width: 0.5,
				affects: 'enemies'
			}
		]
	}),
	self({
		id: 'deadreef',
		name: 'Dead Reef',
		description:
			'Coral closes over her and takes {shield} damage, for 4 seconds, and grows up in a low wall behind her that nobody walks through. Broken before that, its splinters hurt all around for {splinters}, and the wall falls',
		values: { splinters, shield: { amount: [90, 145, 200, 255], scaling: { health: 0.05 } } },
		hotkey: 'W',
		cooldown: [15, 14, 13, 12],
		castTime: 0.1,
		ai: withNear(4),
		effects: [{ type: 'buff', buff: 'rc.deadreef' }]
	}),
	along({
		id: 'vault',
		name: 'Vault',
		description: 'Plants the pike and swings {distance} cells over whoever or whatever is in the way, thin walls too',
		hotkey: 'E',
		range: 4.5,
		cooldown: [17, 15, 13, 11],
		castTime: 0.1,
		// into a fight, not out of one
		ai: atNearest(5.5),
		effects: [{ type: 'dash', distance: 4.5, speed: 13, leap: 1.8 }]
	}),
	great(
		spot({
			id: 'saltmarsh',
			name: 'The Gap at Saltmarsh',
			description:
				'Draws a line and holds it for 5 seconds. Enemies who cross it take {damage} physical damage and are thrown back; allies behind it are hurt a quarter less',
			values: { damage: crossing },
			hotkey: 'R',
			manaCost: 0,
			range: 4,
			castTime: 0.4,
			aim: { shape: 'rect', length: 0.8, width: GAP.half },
			ai: atNearest(5),
			// (what it does is done in code: this is where it lies, for whoever draws it)
			effects: [{ type: 'zone', duration: GAP.lasts, shape: 'rect', length: 0.8, width: GAP.half, affects: 'enemies', effects: [] }]
		})
	)
]

const buffs: BuffDef[] = [
	{ id: 'rc.pricked', name: 'Pikewall', harmful: true, duration: 1, stacking: 'refresh', percent: { moveSpeed: -0.25 } },
	{
		id: 'rc.deadreef',
		name: 'Dead Reef',
		description: 'Goes in splinters as it breaks',
		duration: REEF,
		stacking: 'refresh',
		shield: [90, 145, 200, 255],
		shieldScaling: { health: 0.05 }
	},
	{
		id: 'rc.behindthegap',
		name: 'The Gap at Saltmarsh',
		description: 'Hurt less behind her line',
		duration: 0.4,
		stacking: 'refresh',
		stats: { incomingDamage: -0.25 }
	}
]

/** Throws somebody who came over the line back to where they came from */
function throwBack(context: EffectContext, line: Gap, one: Entity, side: number, now: number): number {
	const { world } = context
	const way = side < 0 ? -1 : 1
	const far = GAP.back * way - now
	const aim = { x: one.pos.x + line.dx * far, z: one.pos.z + line.dz * far }
	const to = world.nav.closestPoint(aim, 4) ?? aim
	// (a blink may have taken them farther than a throw does: they are back in the same time)
	const speed = Math.max(GAP.speed, Math.abs(far) / 0.3)
	const rush = one.get(dashing)
	if (rush) {
		// a leap comes down on the side it set off from, and what it would have done there is not done
		one.remove(movedBy)
		Object.assign(rush, { x: to.x, z: to.z, speed, effects: [] })
		delete rush.target
	} else startDash(world, one, { x: to.x, z: to.z, speed, ability: context.ability.id, level: line.level, effects: [] })
	return Math.abs(far) / speed + 0.1
}

const before = (line: Gap, at: Vec2) => (at.x - line.x) * line.dx + (at.z - line.z) * line.dz
const beside = (line: Gap, at: Vec2) => (at.x - line.x) * line.dz - (at.z - line.z) * line.dx

function hold(world: World, maren: Entity, line: Gap): void {
	const ability = world.registry.ability('saltmarsh')
	const was = new Map(line.seen.map((one) => [one.id, one]))
	line.seen = []
	const reach = GAP.half + GAP.deep
	for (const one of world.spatial.query(line.x, line.z, reach, [])) {
		if (!one.alive || one.hidden || !one.isUnit) continue
		const [now, across] = [before(line, one.pos), beside(line, one.pos)]
		if (!world.areEnemies(maren.owner, one.owner)) {
			if (now < 0 && now >= -GAP.deep && Math.abs(across) <= GAP.half && world.areAllies(maren.owner, one.owner))
				applyBuff(world, one, 'rc.behindthegap', undefined, maren, line.level)
			continue
		}
		const last = was.get(one.id)
		if (last && last.thrown > world.time) {
			line.seen.push(last)
			continue
		}
		const over = last && last.at < 0 !== now < 0 && Math.abs(across) <= GAP.half + one.def.radius
		const context = { world, caster: maren, ability, level: line.level, target: one, point: { x: one.pos.x, z: one.pos.z } }
		if (!over || one.def.invulnerable || !mayReach(context, HURTS, one)) {
			line.seen.push({ id: one.id, at: now, thrown: 0 })
			continue
		}
		landEffects(context, [HURTS])
		if (!one.alive) continue
		// who is dragged goes where they are dragged, and nothing throws who cannot be stopped
		const thrown = !one.get(dashing)?.pulled && !isUnstoppable(world, one)
		line.seen.push(thrown ? { ...last, thrown: world.time + throwBack(context, line, one, last.at, now) } : { id: one.id, at: now, thrown: 0 })
	}
}

export const maren: HeroPart = {
	unit,
	build: 'attack',
	abilities,
	buffs: [...buffs, ...grit.buffs],
	components: [gap, grown, ...grit.components],
	units: [
		{
			id: CORAL.unit,
			name: 'Dead Reef',
			kind: 'building',
			radius: 0.5,
			footprint: { w: 1, d: 1 },
			tags: ['thing'],
			stats: { health: 1 },
			sight: 1,
			invulnerable: true,
			ignored: true,
			supply: 0,
			corpse: false
		}
	],
	looksAs: { [CORAL.unit]: CORAL.unit },
	hooks: [
		...grit.hooks,
		defineHook({
			hook: 'beforeAttack',
			id: 'rc.maren.pike',
			run(_world, event) {
				const { attacker, target } = event
				if (attacker.def.id !== unit.id || !target?.isUnit || event.miss) return
				const far = edgeDistance(attacker, target)
				if (far >= PIKE.point) {
					event.damage *= PIKE.more
					event.tags = [...(event.tags ?? []), 'rc.point']
				} else if (far <= PIKE.near) event.damage *= PIKE.less
			}
		}),
		defineHook({
			hook: 'afterDamage',
			id: 'rc.maren.struck',
			run(world, { target, source, tags }) {
				if (!target.alive) return
				if (tags?.includes('rc.point')) applyBuff(world, target, 'rc.pricked', undefined, source)
				const reef = target.buffs.find(({ id }) => id === 'rc.deadreef')
				if (!reef || reef.shield! > 0) return
				const { level } = reef
				removeBuff(world, target, 'rc.deadreef')
				const ability = world.registry.ability('deadreef')
				landEffects({ world, caster: target, ability, level, point: { x: target.pos.x, z: target.pos.z } }, [BURSTS])
			}
		}),
		defineHook({
			hook: 'afterCast',
			id: 'rc.maren.line',
			run(world, { caster, ability, level, point }) {
				if (ability.id === 'deadreef') grows(world, caster, REEF)
				if (ability.id !== 'saltmarsh') return
				// (at her own feet: the way she faces)
				const way = effectHeading({ world, caster, ability, level, point })
				caster.set(gap, { x: point.x, z: point.z, dx: exactMath.sin(way), dz: exactMath.cos(way), level, until: world.time + GAP.lasts, seen: [] })
			}
		})
	],
	systems: [
		{
			name: 'rc.maren.coral',
			update(world) {
				for (const piece of [...world.index.with(grown)]) {
					const maren = world.get(piece.get(grown)!.of)
					if (piece.alive && !(maren?.alive && hasBuff(maren, 'rc.deadreef'))) world.kill(piece, undefined, false, 'removed')
				}
			}
		},
		{
			name: 'rc.maren.gap',
			update(world) {
				for (const maren of [...world.index.with(gap)]) {
					const line = maren.get(gap)!
					if (!maren.alive || world.time >= line.until) maren.remove(gap)
					else hold(world, maren, line)
				}
			}
		}
	]
}
