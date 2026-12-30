/**
 * The Unburied: who falls near the Dreadmarrow gets up and fights for them, as what they were. Slower and weaker, with nothing left of
 * what they could do, and rotting: they fall for good unless they keep killing, or stand on dead ground.
 *
 * How it goes: a body near one of the Dreadmarrow lies longer than others (`leavesBody`), and stirs after a few seconds, unless one of
 * the living stands over it. What burnt leaves nothing to raise, and heroes stay down by themselves. One player holds up only so many
 * at once (`grip`); of who is raised by a mission there may be any number:
 *
 *     raise(world, brother, 3)                          // this one, alive or just fallen, a hero too: gives who got up
 *     raise(world, brother, 3, { lasts: true })         // … and does not rot
 *     bodiesLie(world, 600)                             // from here on the fallen lie ten minutes, whoever is near
 *     raiseField(world, 3, { x: 60, z: 40, radius: 50 }) // everybody who lies there, in a wave from the middle
 *     setGrip(world, 3, 60)                             // so much supply of them may stand at once by themselves
 */
import {
	type AbilityState,
	applyBuff,
	type BuffDef,
	type Component,
	type Corpse,
	corpses,
	defineComponent,
	defineEvent,
	defineHook,
	defineHookType,
	defineTimer,
	type Entity,
	type EntityId,
	exactMath,
	type GamePack,
	hasBuff,
	type HookDef,
	type PlayerId,
	type SystemDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { DEAD } from './rule'

export { DEAD } from './rule'

// ---- the seam to a game with ground that dies

/** How dead the ground is at a place, 0 to 1: a game whose land withers answers it (`defineHook({ hook: withers, … })`), with the most of what is there already */
export const withers = defineHookType<{ readonly x: number; readonly z: number; much: number }>({ id: 'folk.withers' })
/** One of the dead gets up at a place; `body` is who lay there, for the screen to take the lying one away */
export const unburiedRose = defineEvent<{ entity: EntityId; body: EntityId; x: number; z: number; owner: PlayerId }>({
	id: 'folk.unburiedRose',
	replicate: 'everyone'
})

// ---- what is kept

interface Unburied {
	/** Until when, in seconds of the game, a kill keeps it from rotting */
	fed: number
	/** Does not rot: raised by the story */
	lasts?: true
}
/** On whoever got up again */
export const unburied: Component<Unburied> = defineComponent<Unburied>({
	id: 'folk.unburied',
	index: true,
	replicate: 'everyone',
	snapshot: () => ({ fed: 0 }),
	same: () => true
})

interface Lying {
	/** The way it faced as it fell, and how it was drawn */
	facing: number
	scale: number
	name?: string
	/** Seconds one of the Dreadmarrow has stood by with nobody over it */
	stirs: number
}
interface Dead {
	/** Of each body, by the id of who it was: what the engine's own (`corpses`) does not say */
	lying: Record<EntityId, Lying>
	/** What each player may hold up, where a mission says so */
	grips: Record<PlayerId, number>
	/** Seconds every body lies, where a mission says so */
	lies?: number
}
export const dead: Component<Dead> = defineComponent<Dead>({ id: 'folk.dead', default: () => ({ lying: {}, grips: {} }) })

/** Whether one is of the Unburied: on the screen as in the rules */
export const isUnburied = (one: { has(key: typeof unburied): boolean }): boolean => one.has(unburied)

const isDread = (one: Entity) => one.def.race === 'dreadmarrow'
const supplyOf = (one: { supply?: unknown }) => Number(one.supply ?? 0)
/** Who can make a body stir: any of them who fights */
const stirsThem = (one: Entity) => one.alive && one.isUnit && isDread(one) && !one.def.tags?.includes('worker') && !one.def.tags?.includes('called')

// ---- what it leaves

/** Whom a mission or the editor took out of the world: they did not die, and leave nothing to get up */
const takenAway = new WeakSet<Entity>()
/**
 * What the death of one of the folk leaves (`UnitTypeDef.corpse`): nothing of the Dreadmarrow, who are dead, of who rose once already, and
 * of who was on fire. Where the Dreadmarrow are near it lies long enough for them, elsewhere as long as the game says
 */
export function leavesBody(world: World, one: Entity): boolean | number {
	if (takenAway.has(one) || isDread(one) || isUnburied(one) || hasBuff(one, 'burning')) return false
	const { lies } = world.state(dead)
	if (lies) return lies
	const { x, z } = one.pos
	const near = world.spatial.query(x, z, DEAD.lies.reach, about).some(stirsThem)
	return near ? DEAD.lies.seconds : true
}
const about: Entity[] = []

/** From now on every body lies so many seconds, whoever is near; `undefined` for as it was */
export function bodiesLie(world: World, seconds: number | undefined): void {
	world.state(dead).lies = seconds
}

/** How much supply of the Unburied a player may hold up at once by what falls near their own; what a mission raises is not counted against it */
export function setGrip(world: World, player: PlayerId, most: number): void {
	world.state(dead).grips[player] = most
}
/** What a player holds up now, and may */
export function gripOf(world: World, player: PlayerId): { held: number; most: number } {
	const { grips } = world.state(dead)
	let held = 0
	for (const one of world.index.with(unburied)) if (one.alive && one.owner === player && !one.get(unburied)!.lasts) held += supplyOf(one.def)
	const upgraded = world.find({ owner: player, type: 'throneofpromises' }).some((hall) => hall.operational)
	return { held, most: grips[player] ?? DEAD.grip.most + (upgraded ? DEAD.grip.more : 0) }
}

/** Whether what lies there can get up by itself: heroes do only when the story says so, nor who never fought */
const canRise = (world: World, body: Corpse) => {
	if (!world.registry.units.has(body.type)) return false
	const def = world.registry.unit(body.type)
	return !def.hero && !def.tags?.includes('hero') && !!def.attacks?.length && supplyOf(def) > 0 && def.race !== 'dreadmarrow'
}

// ---- getting up

export interface Raising {
	/** Does not rot, and is not counted (`setGrip`) */
	lasts?: boolean
	/** The part of the health it has as one of them that it gets up with: all when left out */
	health?: number
	/** What it is called for the rules (`world.named`): as it was when left out */
	name?: string
}

/** Gets one up again for a player: a body that lies there (`corpses`), or somebody, alive or falling just now, heroes too. Gives who stands there after */
export function raise(world: World, who: Corpse | Entity, owner: PlayerId, { lasts, health = 1, name }: Raising = {}): Entity {
	const state = world.state(dead)
	const lay = state.lying[who.id]
	const body = 'pos' in who ? { type: who.def.id, x: who.pos.x, z: who.pos.z } : { type: who.type, x: who.x, z: who.z }
	const was: Omit<Lying, 'stirs'> | undefined = 'pos' in who ? { facing: who.facing, scale: who.scale ?? 1, name: world.nameOf(who) } : lay
	takeBody(world, who.id)
	if ('pos' in who) world.setName(who, undefined)
	if ('pos' in who && who.alive) world.kill(who, undefined, false, 'removed')
	takeBody(world, who.id)
	const called = name ?? was?.name
	const risen = world.spawn(body.type, {
		at: { x: body.x, z: body.z },
		owner,
		facing: was?.facing,
		...(was && was.scale !== 1 && { scale: was.scale }),
		...(called && !world.named(called) && { name: called }),
		data: { [unburied.id]: { fed: world.time + DEAD.rises + DEAD.rot.fed, ...(lasts && { lasts: true }) } }
	})
	// (what they could do is gone with who they were, what they gave to those round them too)
	;(risen.abilities as AbilityState[]).length = 0
	applyBuff(world, risen, 'unburied')
	applyBuff(world, risen, 'unearthing')
	risen.health = risen.maxHealth * health
	world.events.emit(unburiedRose, { entity: risen.id, body: who.id, x: body.x, z: body.z, owner })
	return risen
}

/** A body out of the world: it is up, or nothing is left of it */
export function takeBody(world: World, id: EntityId): boolean {
	const all = world.state(corpses)
	delete world.state(dead).lying[id]
	if (!all.some((body) => body.id === id)) return false
	world.setState(
		corpses,
		all.filter((body) => body.id !== id)
	)
	return true
}

/** Whoever is falling just now gets up for a player as soon as they lie */
export function riseSoon(world: World, falling: Entity, owner: PlayerId): void {
	if (!falling.def.hero && !falling.def.tags?.includes('hero')) world.timers.after(0.4, risesInTurn, { body: falling.id, owner })
}
/** Takes the nearest body away, for good: gives where it lay */
export function takeNearest(world: World, at: Vec2, radius: number): Corpse | undefined {
	const away = (body: Corpse) => exactMath.hypot(body.x - at.x, body.z - at.z)
	const [nearest] = world
		.state(corpses)
		.filter((body) => canRise(world, body) && away(body) <= radius)
		.sort((a, b) => away(a) - away(b) || a.id - b.id)
	if (nearest) takeBody(world, nearest.id)
	return nearest
}

export interface Field extends Vec2 {
	radius: number
}
/** One of a whole field, when its turn comes */
const risesInTurn = defineTimer<{ body: EntityId; owner: PlayerId; lasts?: boolean }>({
	id: 'folk.risesInTurn',
	run(world, { body, owner, lasts }) {
		const lies = world.state(corpses).find((one) => one.id === body)
		if (lies) raise(world, lies, owner, { lasts })
	}
})
/**
 * Everybody who lies on a field gets up for a player, from the middle outwards, `over` seconds from the first to the last (4). Heroes only
 * where `heroes` says so. Gives how many. Bodies lie long enough for it where the Dreadmarrow are near, or where `bodiesLie` said so
 */
export function raiseField(
	world: World,
	owner: PlayerId,
	field: Field,
	{ over = 4, lasts, most = 60, heroes = false }: { over?: number; lasts?: boolean; most?: number; heroes?: boolean } = {}
): number {
	const away = (body: Corpse) => exactMath.hypot(body.x - field.x, body.z - field.z)
	const isHero = (body: Corpse) => world.registry.units.has(body.type) && !!world.registry.unit(body.type).tags?.includes('hero')
	const lie = world
		.state(corpses)
		.filter((body) => away(body) <= field.radius && (canRise(world, body) || (heroes && isHero(body))))
		.sort((a, b) => away(a) - away(b) || a.id - b.id)
		.slice(0, most)
	for (const body of lie) {
		const wait = (away(body) / Math.max(field.radius, 1)) * over
		body.until = Math.max(body.until, world.time + wait + 1)
		world.timers.after(wait, risesInTurn, { body: body.id, owner, lasts })
	}
	return lie.length
}

// ---- how long it lasts

/** Where the ground is dead of itself: round a Grave Furnace that burns */
const furnaces = (world: World) => world.find({ type: 'gravefurnace' }).filter((one) => one.operational)
/** Whether the ground at a place is dead, by what the game says of it or a Grave Furnace near */
export function onDeadGround(world: World, at: Vec2, burning: readonly Entity[] = furnaces(world)): boolean {
	if (burning.some((one) => exactMath.hypot(one.pos.x - at.x, one.pos.z - at.z) <= DEAD.ground.furnace)) return true
	return world.hooks.run(withers, { x: at.x, z: at.z, much: 0 }).much >= DEAD.ground.from
}

const knowsOf = (world: World, player: PlayerId, upgrade: string) => (world.players.get(player)?.upgrades.get(upgrade) ?? 0) > 0

const STEP = 0.5
/** Twice a second: who is up rots, and who lies stirs */
const system: SystemDef = {
	name: 'folk.unburied',
	phase: 'resolve',
	every: STEP * 30,
	update(world) {
		const up = world.index.ordered(unburied)
		if (up.length) {
			const burning = furnaces(world)
			for (const one of [...up]) rots(world, one, burning)
		}
		const lie = world.state(corpses)
		const { lying } = world.state(dead)
		if (!lie.length) {
			for (const id in lying) delete lying[id]
			return
		}
		const room = new Map<PlayerId, number>()
		for (const body of [...lie]) stirs(world, body, lying, room)
		const left = world.state(corpses)
		if (left.length > DEAD.bodies) for (const body of left.slice(0, left.length - DEAD.bodies)) takeBody(world, body.id)
		const there = new Set(world.state(corpses).map(({ id }) => id))
		for (const id in lying) if (!there.has(Number(id))) delete lying[id]
	}
}

function rots(world: World, one: Entity, burning: readonly Entity[]): void {
	const { fed, lasts } = one.get(unburied)!
	if (!one.alive || lasts || fed > world.time || hasBuff(one, 'ordered') || hasBuff(one, 'sungto') || onDeadGround(world, one.pos, burning)) return
	one.health -= one.maxHealth * (knowsOf(world, one.owner, 'slowrot') ? DEAD.rot.slow : DEAD.rot.part) * STEP
	if (one.health <= 0) world.kill(one, undefined, false, 'rotted')
}

function stirs(world: World, body: Corpse, lying: Dead['lying'], room: Map<PlayerId, number>): void {
	if (!canRise(world, body)) return
	const lay = lying[body.id]
	if (!lay) return
	let by: Entity | undefined
	const near = world.spatial.query(body.x, body.z, DEAD.stirs.reach, about)
	for (const one of near) if (stirsThem(one) && !isUnburied(one) && (!by || nearer(one, by, body))) by = one
	if (!by || near.some((one) => stands(world, one, body, by))) {
		lay.stirs = 0
		return
	}
	lay.stirs += STEP
	if (lay.stirs < (knowsOf(world, by.owner, 'earlygrave') ? DEAD.stirs.soon : DEAD.stirs.after)) return
	if (!room.has(by.owner)) {
		const { held, most } = gripOf(world, by.owner)
		room.set(by.owner, most - held)
	}
	const [left, takes] = [room.get(by.owner)!, supplyOf(world.registry.unit(body.type))]
	if (takes > left) return
	room.set(by.owner, left - takes)
	raise(world, body, by.owner)
}
const nearer = (one: Entity, than: Entity, at: Vec2) =>
	exactMath.hypot(one.pos.x - at.x, one.pos.z - at.z) < exactMath.hypot(than.pos.x - at.x, than.pos.z - at.z)
/** Whether one of the living stands over a body and keeps it down */
const stands = (world: World, one: Entity, body: Corpse, against: Entity) =>
	one.alive &&
	one.isUnit &&
	!one.flying &&
	world.areEnemies(one.owner, against.owner) &&
	exactMath.hypot(one.pos.x - body.x, one.pos.z - body.z) <= DEAD.held + one.def.radius

/** Up to so many bodies near a place, at once, whoever stands over them, as far as the player can hold them up: what a spell does. Gives how many */
export function raiseNear(world: World, owner: PlayerId, at: Vec2, radius: number, most: number, options: Raising & { free?: boolean } = {}): number {
	const { held, most: grip } = gripOf(world, owner)
	let left = options.free ? Infinity : grip - held
	const bodies = world
		.state(corpses)
		.filter((body) => canRise(world, body) && exactMath.hypot(body.x - at.x, body.z - at.z) <= radius)
		// (the largest first)
		.sort((a, b) => supplyOf(world.registry.unit(b.type)) - supplyOf(world.registry.unit(a.type)) || a.id - b.id)
	let up = 0
	for (const body of bodies) {
		const takes = supplyOf(world.registry.unit(body.type))
		if (up >= most || takes > left) continue
		left -= takes
		up++
		raise(world, body, owner, options)
	}
	return up
}
/** How many near a place would get up for a spell */
export const bodiesNear = (world: World, at: Vec2, radius: number) =>
	world.state(corpses).filter((body) => canRise(world, body) && exactMath.hypot(body.x - at.x, body.z - at.z) <= radius).length

export const deadBuffs: BuffDef[] = [
	{
		id: 'unearthing',
		name: 'Getting up',
		duration: DEAD.rises,
		dispellable: false,
		stun: true,
		untargetable: true,
		invulnerable: true
	},
	{
		id: 'unburied',
		name: 'Unburied',
		description: 'Slower, weaker, and rotting: it falls for good unless it keeps killing or stands on dead ground',
		dispellable: false,
		silence: true,
		percent: { health: -DEAD.less.health, attackDamage: -DEAD.less.damage, attackSpeed: -DEAD.less.strikes, moveSpeed: -DEAD.less.walks }
	}
]

const hooks: HookDef[] = [
	defineHook({
		hook: 'beforeDeath',
		id: 'folk.taken-away',
		run(_world, { entity, reason }) {
			if (reason === 'removed') takenAway.add(entity)
		}
	}),
	defineHook({
		hook: 'death',
		id: 'folk.lies',
		run(world, { entity, killer }) {
			if (killer?.alive && isUnburied(killer)) {
				killer.set(unburied, { ...killer.get(unburied)!, fed: world.time + DEAD.rot.fed })
				killer.health = Math.min(killer.health + killer.maxHealth * DEAD.rot.kill, killer.maxHealth)
			}
			if (!entity.isUnit || isDread(entity) || isUnburied(entity)) return
			world.state(dead).lying[entity.id] = { facing: entity.facing, scale: entity.scale ?? 1, name: world.nameOf(entity), stirs: 0 }
		}
	}),
	defineHook({
		hook: 'beforeXp',
		id: 'folk.little-from-the-dead',
		run(_world, event) {
			if (event.from && isUnburied(event.from)) event.amount *= 0.25
		}
	})
]

/** The dead who get up, as a part of the rules: laid in with `folkRules.packs()` */
export const deadPack = (): GamePack => ({
	id: 'folk.dead',
	components: [unburied, dead],
	events: [unburiedRose],
	timers: [risesInTurn],
	systems: [system],
	hooks,
	// (nobody feeds them)
	settings: (rules) => ({
		supply: { of: (world, unit) => ('has' in unit && unit.has(unburied) ? 0 : rules.supply.of(world, unit)) }
	})
})
