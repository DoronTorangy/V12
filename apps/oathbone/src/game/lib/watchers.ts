/**
 * Those who keep watch: each sees in a cone before it, or in a ring of light round it, and no further, nor past what is taller than a
 * man (`sightline.ts`). Who stays in it for a moment is noticed, and so is whoever strikes one of them. The whole group goes there, and
 * back to its posts and rounds once it has seen nobody for a while.
 *
 *     keepWatch(world, guards, { group: 'house', sight: { range: 9, angle: 70 } })               // a cone, 70 degrees across
 *     keepWatch(world, lamps, { group: 'house', sight: { range: 6 }, shows: true })              // a ring of light: shows who is faded, too
 *     keepWatch(world, patrol, { group: 'house', sight: { range: 9, angle: 60 }, rounds: 'eastWalk' }) // along a path and back
 *     mission.on(noticed, (world, { group, by, who }) => { … })
 *     mission.on(calmAgain, (world, { group }) => { … })
 *     standDown(world, [lamp])   // put out, bought, freed: it sees nobody any more
 *     lure(world, [guard], lamp.pos)   // goes to look what that was, and back
 *     alarmed(world, 'house')
 *
 * Until the alarm they stand and walk peacefully (the stance `holdFire`). The field of view that the screen draws for each is `watching`, sent to everyone
 */
import {
	defineComponent,
	defineEvent,
	detection,
	type Entity,
	exactMath,
	fighting,
	type GamePack,
	stance,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { reachOf, wallsOn } from './sightline'
import { away, isSomeone, order } from './units'

export interface Sight {
	range: number
	/** How wide it is, in degrees, about the way the watcher faces; all round when left out */
	angle?: number
}
export interface Watch {
	group: string
	sight: Sight
	/** Whether its light shows those who are faded from sight; else it does not see them */
	shows?: boolean
	/** The path of the map it walks up and down; it stands where it is when left out */
	rounds?: string
	/** Seconds one has to be in its sight to be noticed */
	notices?: number
	/** Seconds after which the group gives up, having seen nobody */
	calms?: number
}
interface Watching extends Watch {
	post: Vec2 & { facing: number }
	/** While it has gone to look at something: when it turns back */
	lured?: number
	/** It has noticed somebody, or one of its group has */
	roused?: boolean
}
interface Alarm {
	/** When any of the group last saw somebody */
	seen: number
}

const RULE = { notices: 0.8, calms: 12, every: 6, looksRound: 5 }

/** On a watcher: what it sees in, for the rules and for the screen */
export const watching = defineComponent<Watching>({ id: 'oathbone.watching', replicate: 'everyone', index: true })
/** On one who is in somebody's sight: how much of being noticed is there yet, 0 to 1 */
export const suspected = defineComponent<number>({ id: 'oathbone.suspected', replicate: 'everyone', index: true })
/** On everybody of a side that somebody is after, until all who were have given up */
export const hunted = defineComponent<boolean>({ id: 'oathbone.hunted', replicate: 'everyone', index: true })
const alarms = defineComponent<Record<string, Alarm>>({ id: 'oathbone.alarms', default: () => ({}) })

export const noticed = defineEvent<{ group: string; by: number; who: number }>({ id: 'oathbone.noticed', replicate: 'everyone' })
export const calmAgain = defineEvent<{ group: string }>({ id: 'oathbone.calmAgain', replicate: 'everyone' })

export function keepWatch(world: World, units: readonly Entity[], watch: Watch): void {
	for (const unit of units) {
		const known: Watching = { ...watch, post: { x: unit.pos.x, z: unit.pos.z, facing: unit.facing } }
		unit.set(watching, known)
		goBack(world, unit, known)
	}
}

export function standDown(world: World, units: readonly Entity[]): void {
	for (const unit of units) unit.remove(watching)
	order(
		world,
		units.filter((unit) => unit.isUnit),
		{ type: 'hold' }
	)
}

export const alarmed = (world: World, group: string): boolean => !!world.state(alarms)[group]

const members = (world: World, group: string): Entity[] =>
	[...world.index.with(watching)].filter((one) => one.alive && one.get(watching)!.group === group)

/** Has some of them go and look at a place for so many seconds, and back to what they did. One that has noticed somebody is not to be lured */
export function lure(world: World, units: readonly Entity[], to: Vec2, seconds = RULE.looksRound): void {
	for (const unit of units) {
		const watch = unit.get(watching)
		if (!watch || !unit.isUnit || !unit.alive || alarmed(world, watch.group)) continue
		unit.set(watching, { ...watch, lured: world.time + away(unit.pos, to) / unit.def.stats!.moveSpeed! + seconds })
		order(world, [unit], { type: 'move', point: { x: to.x, z: to.z } })
	}
}

/** Peacefully to its post or on its rounds: it fights nobody it has not noticed */
function goBack(world: World, unit: Entity, { lured, roused, ...watch }: Watching): void {
	const { rounds, post } = watch
	if (lured !== undefined || roused) unit.set(watching, watch)
	if (!unit.isUnit) return
	unit.set(stance, 'holdFire')
	if (rounds) order(world, [unit], { type: 'patrolPath', path: rounds })
	else order(world, [unit], { type: 'move', point: { x: post.x, z: post.z }, facing: post.facing })
}

/** Whether a place is in what a watcher sees */
export function inSight(world: World, watcher: Entity, { range, angle }: Sight, at: Vec2): boolean {
	const far = away(watcher.pos, at)
	if (far > range) return false
	if (far < 1) return true
	const along = { x: (at.x - watcher.pos.x) / far, z: (at.z - watcher.pos.z) / far }
	if (angle !== undefined) {
		const towards = along.x * exactMath.sin(watcher.facing) + along.z * exactMath.cos(watcher.facing)
		if (towards < exactMath.cos((angle / 360) * Math.PI)) return false
	}
	const buildings = world.query({ near: watcher, radius: far, kinds: ['building', 'resource'] }).filter((other) => other !== watcher)
	const walls = wallsOn(
		world.terrain,
		buildings.map(({ pos, halfWidth, halfDepth }) => ({ x: pos.x, z: pos.z, halfWidth, halfDepth }))
	)
	return reachOf(world.terrain, walls, watcher.pos, along, far) >= far
}

/** Shown to a team, though faded, for a moment more than until the next look */
function show(who: Entity, team: number): void {
	const found = who.get(detection) ?? new Map<number, number>()
	found.set(team, Math.max(found.get(team) ?? 0, 0.5))
	who.set(detection, found)
}

/** The groups that have anybody left who can go after somebody: a lamp by itself shows who is faded, and calls nobody */
const manned = (world: World): Set<string> =>
	new Set([...world.index.with(watching)].filter((one) => one.isUnit && one.alive).map((one) => one.get(watching)!.group))

function raise(world: World, group: string, by: Entity, who: Entity): void {
	const known = alarmed(world, group)
	world.setState(alarms, { ...world.state(alarms), [group]: { seen: world.time } })
	for (const one of world.query({ owner: who.owner, kinds: ['unit'] })) if (isSomeone(one) && !one.has(hunted)) one.set(hunted, true)
	for (const one of members(world, group)) {
		const { lured: _, ...watch } = one.get(watching)!
		if (!watch.roused) one.set(watching, { ...watch, roused: true })
		if (!one.isUnit) continue
		one.remove(stance)
		// (one with somebody to fight is not called off them)
		if (!known || !one.currentOrder || one.currentOrder.type === 'patrolPath')
			order(world, [one], { type: 'attackMove', point: { x: who.pos.x, z: who.pos.z } })
	}
	if (!known) world.events.emit(noticed, { group, by: by.id, who: who.id })
}

const system = {
	name: 'oathbone.watchers',
	phase: 'cleanup' as const,
	every: RULE.every,
	update(world: World) {
		const step = RULE.every * world.dt
		const inView = new Map<Entity, { by: Entity; watch: Watching }>()
		const calling = manned(world)
		for (const watcher of [...world.index.with(watching)]) {
			if (!watcher.alive || !watcher.operational) continue
			const watch = watcher.get(watching)!
			const { team } = world.player(watcher.owner)
			if (watch.lured !== undefined && world.time >= watch.lured && !alarmed(world, watch.group)) goBack(world, watcher, watch)
			// (struck, it need not see anybody first)
			const struck = world.time - watcher.hurtAt < step ? world.get(watcher.get(fighting)?.lastAttacker) : undefined
			if (struck && calling.has(watch.group)) raise(world, watch.group, watcher, struck)
			for (const other of world.query({ near: watcher, radius: watch.sight.range, is: 'enemy', of: watcher.owner, kinds: ['unit'] })) {
				if (!isSomeone(other) || world.player(other.owner).neutral || !inSight(world, watcher, watch.sight, other.pos)) continue
				if (watch.shows) show(other, team)
				else if (world.sight.isInvisible(other) && !other.get(detection)?.has(team)) continue
				if (!inView.has(other) && calling.has(watch.group)) inView.set(other, { by: watcher, watch })
			}
		}
		for (const [who, { by, watch }] of inView) {
			const much = Math.min(1, (who.get(suspected) ?? 0) + step / (watch.notices ?? RULE.notices))
			who.set(suspected, much)
			if (much >= 1) raise(world, watch.group, by, who)
		}
		for (const who of [...world.index.with(suspected)]) {
			if (inView.has(who)) continue
			const much = who.get(suspected)! - step
			if (much > 0) who.set(suspected, much)
			else who.remove(suspected)
		}
		calm(world)
	}
}

/** The groups that have seen nobody for long enough go back to what they did; one of which nobody is left is over at once */
function calm(world: World): void {
	const calling = manned(world)
	for (const [group, { seen }] of Object.entries(world.state(alarms))) {
		const all = members(world, group)
		const longest = all.reduce((most, one) => Math.max(most, one.get(watching)!.calms ?? RULE.calms), 0)
		if (calling.has(group) && world.time - seen < longest) continue
		const { [group]: _, ...rest } = world.state(alarms)
		world.setState(alarms, rest)
		for (const one of all) goBack(world, one, one.get(watching)!)
		world.events.emit(calmAgain, { group })
	}
	if (!Object.keys(world.state(alarms)).length) for (const one of [...world.index.with(hunted)]) one.remove(hunted)
}

export const watchersPack: GamePack = {
	id: 'oathbone.watchers',
	components: [watching, suspected, hunted, alarms],
	events: [noticed, calmAgain],
	systems: [system]
}
