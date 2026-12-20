import {
	applyBuff,
	type BuffDef,
	damaged,
	defineComponent,
	defineEvent,
	defineListener,
	entityDied,
	type Entity,
	type GamePack,
	hasBuff,
	type PlayerId,
	removeBuff,
	type World
} from '@v12-engine/engine'
import { PLAYER, UNIT } from '../../ids'
import { spare } from './ledger'

/*
 * Knocked down, held, captive (`book-one.md` §5, `campaign.md` I.5, I.6, I.8): what Book I asks of a fight that Edrin
 * is in. A Varrek fighter brought under a third of his health goes down (`downed`: he lies there and cannot act); a
 * Boarding Charge puts anyone it hits down. A man down is finished, or held: three of the player's beside him for three
 * seconds and he is a captive (`captive`), and spared (the Ledger's count). One who surrenders, as I.6's agents do when
 * three stand round them, is held the same way, standing. A man down left alone gets up again. Finishing one who was
 * down or held is said (`finished`), for the missions that care (I.8's Tomas, the Ledger's second sheet the other way)
 */

/** How far under his health a fighter goes down */
export const DOWN_AT = 0.3
/** How long one lies down before he gets up, if nobody holds or finishes him */
export const DOWN_FOR = 40
/** How many of the player's must stand beside one to hold him, how near, and for how long */
export const HOLD = { by: 3, reach: 1.6, seconds: 3 }

/** Who goes down rather than dies, by type: the Varrek who fight */
export const DOWNABLE = new Set<string>([UNIT.horseArcher, UNIT.oathRider, UNIT.spearman])

/** One being held: since when the hands have been on him, of whose */
export interface Holding {
	player: PlayerId
	since: number
}

/** The holding of a man down or surrendering, as it goes */
export const holding = defineComponent<Holding>({ id: 'warden.holding' })
/** One who gives himself up when he is surrounded (I.6's agents), standing */
export const surrenders = defineComponent<boolean>({ id: 'warden.surrenders' })
/** That one went down, kept while he is down or held: what his death is told by, his buffs gone by then */
export const wasDown = defineComponent<boolean>({ id: 'warden.wasDown' })

/** Whether going down is in this mission at all: Book I's missions with Edrin's rule turn it on (`setDowning`) */
export const downing = defineComponent<boolean>({ id: 'warden.downing', default: () => false })

/** A man went down; was held, a captive; was finished down or held */
export const wentDown = defineEvent<{ entity: number; type: string }>({ id: 'warden.wentDown', replicate: 'everyone' })
export const heldCaptive = defineEvent<{ entity: number; type: string; by: PlayerId }>({ id: 'warden.heldCaptive', replicate: 'everyone' })
export const finished = defineEvent<{ entity: number; type: string; killer?: number; held: boolean }>({ id: 'warden.finished', replicate: 'everyone' })

export const downedBuffs: BuffDef[] = [
	{
		id: 'downed',
		name: 'Down',
		description: 'On the ground: cannot act. Three beside him hold him',
		harmful: true,
		duration: DOWN_FOR,
		stun: true,
		down: true
	},
	{ id: 'captive', name: 'Held', description: 'Held, a captive: spared', harmful: true, stun: true, disarm: true }
]

/** Turns going down on for a mission, or off */
export const setDowning = (world: World, on: boolean) => world.setState(downing, on)

/** Whether a unit is down, or held */
export const isDown = (entity: Entity) => hasBuff(entity, 'downed')
export const isCaptive = (entity: Entity) => hasBuff(entity, 'captive')

/** Puts a man down where he stands (a charge, a blow too many) */
export function knockDown(world: World, entity: Entity, seconds = DOWN_FOR): void {
	if (!entity.alive || entity.def.kind !== 'unit' || isCaptive(entity)) return
	const was = isDown(entity)
	applyBuff(world, entity, 'downed', seconds)
	entity.set(wasDown, true)
	if (!was) world.events.emit(wentDown, { entity: entity.id, type: entity.def.id })
}

/** A man held: a captive, and spared */
export function hold(world: World, entity: Entity, by: PlayerId): void {
	if (!entity.alive || isCaptive(entity)) return
	removeBuff(world, entity, 'downed')
	entity.remove(holding)
	applyBuff(world, entity, 'captive', Infinity)
	entity.set(wasDown, true)
	spare(world, entity, 'held')
	world.events.emit(heldCaptive, { entity: entity.id, type: entity.def.id, by })
}

/** A blow that brings a Varrek fighter under a third: he goes down */
const goneDown = defineListener({
	id: 'warden.goneDown',
	event: damaged,
	run(world, { target }) {
		if (!world.state(downing) || !target.alive || !DOWNABLE.has(target.def.id) || isDown(target) || isCaptive(target)) return
		if (target.health / target.maxHealth < DOWN_AT) knockDown(world, target)
	}
})

/** One down or held, killed: said */
const finishedOff = defineListener({
	id: 'warden.finishedOff',
	event: entityDied,
	run(world, { entity, killer }) {
		const held = isCaptive(entity)
		if (!held && !isDown(entity) && !entity.get(wasDown)) return
		world.events.emit(finished, { entity: entity.id, type: entity.def.id, ...(killer && { killer: killer.id }), held })
	}
})

/** The units of a player's beside one, alive, that fight or carry */
function handsOn(world: World, entity: Entity, player: PlayerId): number {
	let count = 0
	for (const other of world.spatial.query(entity.pos.x, entity.pos.z, entity.def.radius + HOLD.reach + 1, [])) {
		if (other === entity || !other.alive || other.owner !== player || other.def.kind !== 'unit' || other.hidden) continue
		const gap = Math.hypot(other.pos.x - entity.pos.x, other.pos.z - entity.pos.z) - other.def.radius - entity.def.radius
		if (gap <= HOLD.reach) count++
	}
	return count
}

/** Twice a second: the hands on each man down or surrendering, and those held long enough taken */
const holdingSystem = {
	name: 'warden.holding',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		for (const entity of world.units.values()) {
			if (!entity.alive || isCaptive(entity) || entity.owner === PLAYER) continue
			// got up again, nobody having held or finished him
			if (entity.get(wasDown) && !isDown(entity)) entity.remove(wasDown)
			if (!isDown(entity) && !entity.get(surrenders)) continue
			const hands = handsOn(world, entity, PLAYER)
			const was = entity.get(holding)
			if (hands < HOLD.by) {
				if (was) entity.remove(holding)
				continue
			}
			if (!was) entity.set(holding, { player: PLAYER, since: world.time })
			else if (world.time - was.since >= HOLD.seconds) hold(world, entity, PLAYER)
		}
	}
}

/** Knocked down, held, captive, as a pack of the rules */
export function withDowned(): GamePack {
	return {
		id: 'warden.downed',
		components: [holding, surrenders, downing, wasDown],
		events: [wentDown, heldCaptive, finished],
		systems: [holdingSystem],
		listeners: [goneDown, finishedOff]
	}
}
