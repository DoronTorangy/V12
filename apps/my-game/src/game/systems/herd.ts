import {
	applyBuff,
	type BuffDef,
	defineComponent,
	defineEvent,
	defineListener,
	entityDied,
	type Entity,
	type GamePack,
	hasBuff,
	removeBuff,
	type World
} from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * The Varrek's own (`campaign.md` 1.6; `book-one.md` §6): the Herd, the Blood-Oath and the beacon.
 *
 * - **The Herd.** Cattle follow the nearest herder of their owner's within eight; with none, they wander, and in water
 *   they panic: they go faster and lose strength, and a herd that spreads in water drowns (I.7). A herd is moved by
 *   moving its herders: the cattle follow
 * - **The Blood-Oath.** Units sworn to a chief (`swear`) fight harder near him (`bloodOath`); when he falls they break
 *   (`broken`: they do not fight for a while) unless a new chief is made at a beacon
 * - **The beacon.** Lit, it gives its owner's side sight across the hills round it and says so (`beaconLit`: a mission
 *   calls the clans with it); put out, it does not
 */

/** How near a herder the cattle keep, and how far they look for one */
export const HERD_REACH = 8
/** How far the cattle stray from a herder before they come after him */
const STRAY = 3.5
/** How near their chief the sworn fight harder */
export const OATH_REACH = 10
/** How far a lit beacon lets its side see */
export const BEACON_SIGHT = 30
/** What water takes of a panicking cow, a second */
export const DROWNING = 3

/** The herder a cow follows, by id: it keeps to him while he is not too far ahead */
export const herdedBy = defineComponent<number>({ id: 'warden.herdedBy' })

/** The chief a unit is sworn to, by id */
export const sworn = defineComponent<number>({ id: 'warden.sworn' })
/** Whether a beacon burns, sent to everyone (the view draws its fire) */
export const beaconLit = defineComponent<boolean>({ id: 'warden.beaconLit', replicate: 'everyone', index: true })

/** A beacon lit or put out: a mission calls the clans with it */
export const beaconChanged = defineEvent<{ beacon: number; lit: boolean; owner: number }>({ id: 'warden.beaconChanged', replicate: 'everyone' })
/** A cow lost to the water */
export const cowDrowned = defineEvent<{ cow: number; owner: number }>({ id: 'warden.cowDrowned', replicate: 'everyone' })

export const herdBuffs: BuffDef[] = [
	{
		id: 'bloodOath',
		name: 'Blood-Oath',
		description: 'Near the chief they swore to: +20% attack, +4 armour',
		duration: 1.2,
		percent: { attackDamage: 0.2 },
		stats: { armor: 4 }
	},
	{ id: 'broken', name: 'Broken', description: 'Their chief is down: they will not fight', harmful: true, duration: 20, disarm: true },
	{ id: 'panic', name: 'Panic', description: 'No herder near, and water round it', harmful: true, duration: 1.2, percent: { moveSpeed: 0.4 } }
]

/** Swears units to a chief: they fight harder near him, and break when he falls */
export function swear(units: readonly Entity[], chief: Entity): void {
	for (const each of units) each.set(sworn, chief.id)
}

/** Lights a beacon, or puts it out: its side sees round it while it burns */
export function setBeacon(world: World, beacon: Entity, lit: boolean): void {
	if (beacon.def.id !== UNIT.beacon || !!beacon.get(beaconLit) === lit) return
	beacon.set(beaconLit, lit)
	world.events.emit(beaconChanged, { beacon: beacon.id, lit, owner: beacon.owner })
	if (lit) reveal(world, beacon)
}

/** A lit beacon's sight: its side sees round it for the next while (made again as the herd's clock goes) */
function reveal(world: World, beacon: Entity): void {
	const team = world.player(beacon.owner)?.team
	if (team !== undefined) world.reveal(team, beacon.pos, BEACON_SIGHT, 2.2, { quiet: true })
}

const distance = (a: Entity, b: Entity) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)

/** Whether a unit stands in water */
const inWater = (world: World, entity: Entity) => {
	const { width, depth } = world.terrain
	const x = Math.floor(entity.pos.x)
	const z = Math.floor(entity.pos.z)
	return x >= 0 && z >= 0 && x < width && z < depth && world.terrain.water[z * width + x] !== 0
}

/** Orders a unit to move, as its owner would */
const moveTo = (world: World, entity: Entity, point: { x: number; z: number }) =>
	world.issue({ type: 'order', player: entity.owner, entities: [entity.id], order: { type: 'move', point } })

/** The cattle: to their herder, or wandering, panicking in water */
function herdCattle(world: World): void {
	const herders: Entity[] = []
	const cattle: Entity[] = []
	for (const each of world.units.values()) {
		if (!each.alive) continue
		if (each.def.id === UNIT.herder) herders.push(each)
		else if (each.def.id === UNIT.cow) cattle.push(each)
	}
	for (const cow of cattle) {
		// pushed off by a Kinsman (`systems/line.ts`): it goes where it was driven for now
		if (hasBuff(cow, 'pushed')) continue
		// the herder it follows, while he is not too far ahead; else the nearest of its owner's within reach
		const was = world.get(cow.get(herdedBy) ?? -1)
		const herder =
			was?.alive && distance(was, cow) <= HERD_REACH * 2
				? was
				: herders
						.filter((each) => each.owner === cow.owner && distance(each, cow) <= HERD_REACH)
						.sort((a, b) => distance(a, cow) - distance(b, cow) || a.id - b.id)[0]
		if (herder) cow.set(herdedBy, herder.id)
		else if (was) cow.remove(herdedBy)
		if (herder) {
			if (distance(herder, cow) <= STRAY) continue
			// a place of its own beside him, so a herd is a herd and not one cow on his heels
			const turn = (cow.id * 2.39996) % (Math.PI * 2)
			moveTo(world, cow, { x: herder.pos.x + Math.cos(turn) * 2.2, z: herder.pos.z + Math.sin(turn) * 2.2 })
			continue
		}
		const wet = inWater(world, cow)
		if (wet) {
			applyBuff(world, cow, 'panic', 1.2)
			world.damage(cow, DROWNING * 0.5, undefined, { damageType: 'true', tags: ['drowning'] })
		}
		// a step this way or that, more often in water
		if (world.rng.next() < (wet ? 0.6 : 0.12)) {
			const turn = world.rng.next() * Math.PI * 2
			moveTo(world, cow, { x: cow.pos.x + Math.cos(turn) * 4, z: cow.pos.z + Math.sin(turn) * 4 })
		}
	}
}

/** The Blood-Oath: the sworn near their chief fight harder */
function keepTheOath(world: World): void {
	for (const each of world.units.values()) {
		const chief = each.alive ? world.get(each.get(sworn) ?? -1) : undefined
		if (chief?.alive && distance(each, chief) <= OATH_REACH) applyBuff(world, each, 'bloodOath', 1.2, chief)
	}
}

/** The herd's clock, twice a second: the cattle, the oath, the beacons' sight */
const herdSystem = {
	name: 'warden.herd',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		herdCattle(world)
		keepTheOath(world)
		for (const each of world.index.with(beaconLit)) if (each.alive && each.get(beaconLit)) reveal(world, each)
	}
}

/** A chief down: his sworn break; a cow dead in the water drowned */
const chiefFell = defineListener({
	id: 'warden.chiefFell',
	event: entityDied,
	run(world, { entity }) {
		if (entity.def.id === UNIT.cow && inWater(world, entity)) world.events.emit(cowDrowned, { cow: entity.id, owner: entity.owner })
		for (const each of world.units.values()) {
			if (!each.alive || each.get(sworn) !== entity.id) continue
			removeBuff(world, each, 'bloodOath')
			applyBuff(world, each, 'broken', 20, entity)
		}
	}
})

/** The Herd, the Blood-Oath and the beacon, as a pack of the rules */
export function withHerd(): GamePack {
	return {
		id: 'warden.herd',
		components: [sworn, beaconLit, herdedBy],
		events: [beaconChanged, cowDrowned],
		systems: [herdSystem],
		listeners: [chiefFell]
	}
}
