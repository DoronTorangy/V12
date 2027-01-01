/**
 * The Last Door (`design/red-centuries/plan.md`, 5.4): twice late in a match its three arches light up in the middle of the river. A side opens it by standing
 * there unopposed; then somebody of theirs has to walk in of their own will. The arch they choose is the lane the Host walks; they are gone for
 * a minute, and those who are left are harder to hurt
 */
import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineHook,
	type Entity,
	type EntityId,
	hasBuff,
	heroState,
	homeOf,
	MAP_NEUTRAL,
	type SystemDef,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { bonesOf } from './bones'
import { down } from './march'
import { DOOR, type Side, SIDE_IDS, sideOf, SIDES } from './numbers'

export const ARCH = 'rc.arch'
const LIT = 'rc.arch.lit'
export const HOST = 'promisebound'
const LEFT = 'rc.left'

const arch = (id: string, name: string): UnitTypeDef => ({
	id,
	name,
	kind: 'unit',
	tags: ['prop'],
	radius: 0.2,
	corpse: false,
	supply: 0,
	sight: 0,
	invulnerable: true,
	ignored: true,
	stats: { health: 100, moveSpeed: 0 }
})
export const doorUnits: UnitTypeDef[] = [
	arch(ARCH, 'The Last Door'),
	arch(LIT, 'The Last Door'),
	{
		id: HOST,
		name: 'The Host',
		kind: 'unit',
		tags: ['host'],
		corpse: false,
		supply: 0,
		sight: 9,
		level: 15,
		radius: 1,
		bounty: [250, 250],
		xp: 400,
		stats: { health: DOOR.host, attackDamage: 170, attackSpeed: 0.7, attackRange: 1.6, armor: 40, magicResist: 40, moveSpeed: 2.8 },
		attacks: [{ damagePoint: 0.5, acquisitionRange: 6 }]
	}
]
export const doorBuffs: BuffDef[] = [
	{
		id: LEFT,
		name: 'Paid for',
		description: 'Somebody walked through the Last Door for you: a fifth less damage',
		duration: DOOR.gone,
		dispellable: false
	}
]

interface Door {
	/** How many times it has lit up, and until when it burns now */
	lit: number
	until: number
	/** How long each side has stood there */
	stood: Record<Side, number>
	/** The side it is open to, and until when; who stood in an arch as it opened has to step out first */
	open?: { side: Side; until: number; still: EntityId[] }
	/** Who walked in, and when they are back */
	gone: { hero: EntityId; back: number }[]
}
const state = defineComponent<Door>({ id: 'rc.door', default: () => ({ lit: 0, until: 0, stood: { sworn: 0, forsworn: 0 }, gone: [] }) })
export const doorComponents = [state]

const near = (a: Vec2, b: Vec2, cells: number) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 <= cells * cells
const archesOf = (world: World) => world.map.points.filter(({ name }) => name?.startsWith('door.'))
const needs = (world: World, side: Side) => DOOR.stand - DOOR.boneTakes * bonesOf(world, side).length

/** Seconds until somebody who walked in is back: none for who did not */
export function goneFor(world: World, hero: Entity): number {
	const away = world.state(state).gone.find(({ hero: id }) => id === hero.id)
	return away ? Math.max(0, away.back - world.time) : 0
}

/** The door, from half a minute before it lights up until it is dark again */
export function doorTold(world: World): { phase: 'soon' | 'lit' | 'open'; in: number; side?: Side; part?: number } | undefined {
	const door = world.state(state)
	if (!archesOf(world).length) return undefined
	if (door.open) return { phase: 'open', in: Math.ceil(door.open.until - world.time), side: door.open.side }
	if (world.time < door.until) {
		const [side] = SIDE_IDS.filter((side) => door.stood[side] > 0).sort((a, b) => door.stood[b] - door.stood[a])
		return {
			phase: 'lit',
			in: Math.ceil(door.until - world.time),
			...(side && { side, part: Math.round((door.stood[side] / needs(world, side)) * 100) / 100 })
		}
	}
	const at = DOOR.at[door.lit]
	return at !== undefined && world.time >= at - DOOR.told ? { phase: 'soon', in: Math.ceil(at - world.time) } : undefined
}

function dark(world: World, door: Door): void {
	door.until = 0
	delete door.open
	for (const unit of [...world.units.values()]) if (unit.def.id === LIT && unit.alive) world.kill(unit, undefined, false, 'removed')
}

function pay(world: World, door: Door, hero: Entity, lane: string): void {
	const { side } = door.open!
	dark(world, door)
	door.gone.push({ hero: hero.id, back: world.time + DOOR.gone })
	world.setHidden(hero, true)
	down(world, lane, SIDES[side].keeper, [HOST], 'middle')
	for (const other of world.index.with(heroState))
		if (other !== hero && other.alive && world.player(other.owner).team === SIDES[side].team) applyBuff(world, other, LEFT, DOOR.gone, hero)
}

export const doorSystems: SystemDef[] = [
	{
		name: 'rc.door',
		every: 6,
		update(world, dt) {
			const arches = archesOf(world)
			if (!arches.length) return
			const door = world.state(state)
			for (const away of [...door.gone]) {
				if (world.time < away.back) continue
				door.gone.splice(door.gone.indexOf(away), 1)
				// (one who waits out of the world is found among its player's heroes)
				const hero = [...world.index.with(heroState)].find(({ id }) => id === away.hero)
				if (!hero) continue
				world.setHidden(hero, false, homeOf(world, hero.owner) ?? undefined)
				hero.health = hero.maxHealth
				hero.mana = hero.maxMana
			}
			if (world.time >= (DOOR.at[door.lit] ?? Infinity)) {
				door.lit++
				door.until = world.time + DOOR.burns
				door.stood = { sworn: 0, forsworn: 0 }
				for (const { x, z } of arches) world.spawn(LIT, MAP_NEUTRAL, { x, z })
			}
			const middle = arches.find(({ name }) => name === 'door.gallows')!
			const heroes = [...world.index.with(heroState)].filter((hero) => hero.alive && !hero.hidden).sort((a, b) => a.id - b.id)
			if (door.open) {
				const { side, until, still } = door.open
				if (world.time >= until) return dark(world, door)
				for (const hero of heroes) {
					if (world.player(hero.owner).team !== SIDES[side].team) continue
					const through = arches.find((arch) => near(hero.pos, arch, DOOR.step))
					if (!through) door.open.still = door.open.still.filter((id) => id !== hero.id)
					else if (!still.includes(hero.id)) return pay(world, door, hero, through.name!.slice('door.'.length))
				}
				return
			}
			if (!door.until) return
			if (world.time >= door.until) return dark(world, door)
			const about = heroes.filter((hero) => near(hero.pos, middle, DOOR.circle))
			const sides = new Set(about.map((hero) => sideOf(world.player(hero.owner).team)))
			if (sides.size !== 1) return
			const [side] = sides
			door.stood[side] += dt
			if (door.stood[side] < needs(world, side)) return
			const still = about.filter((hero) => arches.some((arch) => near(hero.pos, arch, DOOR.step))).map(({ id }) => id)
			door.open = { side, until: world.time + DOOR.offered, still }
		}
	}
]

export const doorHooks = [
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.left',
		run(_world, event) {
			if (!event.cancelled && event.target.buffs.length && hasBuff(event.target, LEFT)) event.amount *= 1 - DOOR.spares
		}
	})
]
