/**
 * The Gaol (`design/red-centuries/plan.md`, 5.3): a prison that walks the river at night, from one end to the other. It swallows the hero nearest to it; who is
 * inside is hurt by nobody outside, hits its heart twice as hard and burns, until their own side breaks its ribs or it spits them out.
 * Whoever kills it gets the Keys: freed giants on every lane, and their heroes mended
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
	lanesOf,
	MAP_CREEPS,
	removeBuff,
	type SystemDef,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { down } from './march'
import { DAY, GAOL, LONG_NIGHT, type Side, sideOf, SIDES } from './numbers'
import { WAVES } from './units'

export const GAOL_TYPE = 'dreadhulk'
const INSIDE = 'rc.inside'

export const gaolUnits: UnitTypeDef[] = [
	{
		id: GAOL_TYPE,
		name: 'The Gaol',
		kind: 'unit',
		tags: ['beast', 'gaol'],
		corpse: false,
		supply: 0,
		sight: 10,
		level: 12,
		radius: 1.5,
		bounty: [200, 200],
		xp: 500,
		stats: { health: GAOL.health, attackDamage: 90, attackSpeed: 0.5, attackRange: 2, armor: 30, magicResist: 30, moveSpeed: 2 },
		attacks: [{ damagePoint: 0.5, acquisitionRange: 5 }]
	}
]
export const gaolBuffs: BuffDef[] = [
	{
		id: INSIDE,
		name: 'In the Gaol',
		description: 'Its fire burns you, and nobody outside can hurt you. Hit its heart',
		root: true,
		// (two bodies in one place would push each other down the river)
		phasing: true,
		grounded: true,
		dispellable: false
	}
]

interface Gaol {
	/** The night it walked last, by number */
	night: number
	id: EntityId
	/** The end of the river it walks to, and when it goes under */
	to: Vec2
	until: number
	/** The hero it goes for, none while it walks */
	hits: EntityId
	/** When it swallows next, who is inside since when, and what their own side has done to its ribs */
	next: number
	inside: { hero: EntityId; until: number; ribs: number }[]
	/** Who holds the Keys, how many giants are still to come on each lane, and when */
	keys?: { side: Side; left: number; next: number }
}
const state = defineComponent<Gaol>({
	id: 'rc.gaol',
	default: () => ({ night: 0, id: 0, to: { x: 0, z: 0 }, until: 0, hits: 0, next: 0, inside: [] })
})
export const gaolComponents = [state]

const far = (a: Vec2, b: Vec2) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2
const DUSK = DAY.length * ((DAY.dusk - DAY.dawn) / 24)
const riverOf = (world: World) => [0, 1].map((i) => world.map.points.find(({ name }) => name === `river.${i}`)).filter((end) => !!end)

/** The Gaol while it walks: how much is left of it, and who is inside */
export function gaolTold(world: World): { health: number; inside: number[] } | undefined {
	const gaol = world.state(state)
	const one = world.get(gaol.id)
	if (!one?.alive) return undefined
	return { health: Math.round((one.health / one.maxHealth) * 100) / 100, inside: gaol.inside.flatMap(({ hero }) => world.get(hero)?.owner ?? []) }
}

function free(world: World, gaol: Gaol, id: EntityId): void {
	gaol.inside = gaol.inside.filter(({ hero }) => hero !== id)
	const hero = world.get(id)
	if (hero?.alive) removeBuff(world, hero, INSIDE)
}

function wake(world: World, gaol: Gaol): void {
	const ends = riverOf(world)
	const from = world.rng.int(0, 1)
	const one = world.spawn(GAOL_TYPE, MAP_CREEPS, ends[from])
	applyBuff(world, one, 'rc.grown', Infinity, one, Math.max(Math.floor(world.time / 60), 1))
	one.health = one.maxHealth
	const { x, z } = ends[1 - from]
	Object.assign(gaol, {
		id: one.id,
		to: { x, z },
		until: world.time + DAY.length - DUSK - GAOL.after,
		hits: 0,
		next: world.time + GAOL.swallows,
		inside: []
	})
}

function walk(world: World, gaol: Gaol, one: Entity): void {
	if (world.time >= gaol.until || far(one.pos, gaol.to) < 9) {
		for (const { hero } of [...gaol.inside]) free(world, gaol, hero)
		world.kill(one, undefined, false, 'removed')
		gaol.id = 0
		return
	}
	const [hero] = [...world.index.with(heroState)]
		.filter((hero) => hero.alive && !hero.hidden && !hasBuff(hero, INSIDE) && far(hero.pos, one.pos) <= GAOL.reach ** 2)
		.sort((a, b) => far(a.pos, one.pos) - far(b.pos, one.pos) || a.id - b.id)
	// it hits whoever of the heroes is closest, and walks on past everything else
	const wants = hero?.id ?? 0
	if (wants !== gaol.hits || !one.orders.length) {
		gaol.hits = wants
		const order = hero ? ({ type: 'attack', target: hero.id } as const) : ({ type: 'move', point: gaol.to } as const)
		world.issue({ type: 'order', player: MAP_CREEPS, entities: [one.id], order })
	}
	if (!hero || world.time < gaol.next) return
	gaol.next = world.time + GAOL.swallows
	applyBuff(world, hero, INSIDE, Infinity, hero)
	gaol.inside.push({ hero: hero.id, until: world.time + GAOL.holds, ribs: 0 })
}

export const gaolSystems: SystemDef[] = [
	{
		name: 'rc.gaol',
		every: 15,
		update(world) {
			if (!riverOf(world).length) return
			const gaol = world.state(state)
			const night = Math.floor(world.time / DAY.length) + 1
			if (
				night > gaol.night &&
				world.time >= GAOL.from &&
				world.time < LONG_NIGHT.from + DAY.length &&
				world.time % DAY.length >= DUSK + GAOL.after
			) {
				gaol.night = night
				wake(world, gaol)
			}
			const one = world.get(gaol.id)
			if (one?.alive) walk(world, gaol, one)
			const { keys } = gaol
			if (!keys || world.time < keys.next) return
			for (const { path } of lanesOf(world)) down(world, path, SIDES[keys.side].keeper, [WAVES[keys.side].giant], 'home')
			keys.left--
			keys.next += GAOL.giantsEvery
			if (!keys.left) delete gaol.keys
		}
	},
	{
		// who is inside goes where it goes, and burns; the fire alone kills nobody
		name: 'rc.inside',
		every: 3,
		update(world, dt) {
			const gaol = world.state(state)
			if (!gaol.inside.length) return
			const one = world.get(gaol.id)
			for (const { hero: id, until } of [...gaol.inside]) {
				const hero = world.get(id)
				if (!hero?.alive || !one?.alive || world.time >= until) {
					free(world, gaol, id)
					continue
				}
				if (far(hero.pos, one.pos) > 0.25) world.place(hero, one.pos)
				hero.health = Math.max(hero.health - hero.maxHealth * GAOL.burns * dt, Math.min(hero.health, hero.maxHealth * 0.05))
			}
		}
	}
]

const within = (entity?: Entity) => !!entity?.buffs.length && hasBuff(entity, INSIDE)
export const gaolHooks = [
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.ribs',
		run(_world, event) {
			const { target, source } = event
			if (event.cancelled) return
			const inside = within(source)
			if (target.def.id === GAOL_TYPE) {
				// a prize for heroes: no wave takes it, and no tower
				if (!source?.def.hero) return event.cancel()
				if (inside) event.amount *= 2
				return
			}
			// neither out through the ribs nor in
			if (source && source !== target && inside !== within(target)) event.cancel()
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'rc.broken',
		run(world, { target, source, taken }) {
			if (target.def.id !== GAOL_TYPE || !source || within(source)) return
			const gaol = world.state(state)
			for (const held of [...gaol.inside]) {
				const hero = world.get(held.hero)
				if (!hero || world.player(hero.owner).team !== world.player(source.owner).team) continue
				held.ribs += taken
				if (held.ribs >= target.maxHealth * GAOL.ribs) free(world, gaol, held.hero)
			}
		}
	}),
	defineHook({
		hook: 'beforeBuff',
		id: 'rc.through',
		run(_world, event) {
			if (event.cancelled || !event.buff.harmful || !event.source || event.source === event.target) return
			if (event.source.def.id !== GAOL_TYPE && event.target.def.id !== GAOL_TYPE && within(event.source) !== within(event.target)) event.cancel()
		}
	}),
	defineHook({
		hook: 'death',
		id: 'rc.keys',
		run(world, { entity, killer, reason }) {
			if (entity.def.id !== GAOL_TYPE || reason === 'removed') return
			const gaol = world.state(state)
			for (const { hero } of [...gaol.inside]) free(world, gaol, hero)
			gaol.id = 0
			const team = killer && world.player(killer.owner).team
			if (team !== SIDES.sworn.team && team !== SIDES.forsworn.team) return
			gaol.keys = { side: sideOf(team), left: GAOL.giants, next: world.time }
			for (const hero of world.index.with(heroState)) {
				if (!hero.alive || hero.hidden || world.player(hero.owner).team !== team) continue
				const most = hero.maxHealth * GAOL.mends
				if (hero.health < most) world.heal(hero, most - hero.health)
			}
		}
	})
]
