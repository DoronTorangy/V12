/**
 * The lampkeepers in their cocoons. Whoever of the player's stands by one cuts it open, which takes a while; she comes along with her lamp and
 * one more, and the rest who were spun up with her slip away to wait where the wood is still theirs. The stag in the web is one more of those.
 * A lampkeeper who is struck down on the way is not lost: she puts her lamp out, and waits with them for the turn
 */
import { defineEvent, type Entity, entityDied, MAP_NEUTRAL, type Mission, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { hunted, isSomeone, order, reinforce } from '../../lib/index'
import { HELD, type Keeper, KEEPERS, LAMPS } from './places'

/** By how near one cuts, how long it takes, and how often it is looked at */
const CUTS = { within: 2.9, seconds: 4, every: 0.25 }
/** Those who slip away are seen for this long */
const LEAVES = 4

export const freed = defineEvent<{ keeper: Keeper; count: number }>({ id: 'mothwood.freed' })

export function theHeld(mission: Mission) {
	const lamps = mission.objective({ id: 'lamps', text: 'quest.mothwood.lamps', detail: 'quest.mothwood.lamps.detail' })
	const all = mission.objective({ id: 'all', text: 'quest.mothwood.all', detail: 'quest.mothwood.all.detail', required: false })
	const stag = mission.objective({ id: 'stag', text: 'quest.mothwood.stag', detail: 'quest.mothwood.stag.detail', required: false })
	const free = mission.component<Keeper[]>({ id: 'free', default: () => [] })
	/** Those who wait for the turn, by their ids */
	const waiting = mission.component<number[]>({ id: 'waiting', default: () => [] })
	/** The turn has come: from here on whoever falls is dead */
	const gathered = mission.component<boolean>({ id: 'gathered', default: () => false })

	const gone = mission.timer<{ ids: number[] }>({
		id: 'gone',
		run(world, { ids }) {
			for (const id of ids) {
				const one = world.get(id)
				// (not those who were called back meanwhile)
				if (one?.alive && world.state(waiting).includes(id)) world.setHidden(one, true)
			}
		}
	})
	const slipAway = (world: World, units: Entity[]) => {
		const ids = units.map(({ id }) => id)
		order(world, units, { type: 'move', point: world.map.point('beforeGate') })
		world.setState(waiting, [...world.state(waiting), ...ids])
		world.timers.after(LEAVES, gone, { ids })
	}

	mission.before('beforeDeath', (world, death) => {
		const one = death.entity
		if (!death.fromDamage || one.def.id !== 'lampkeeper' || one.owner !== PLAYER || world.state(gathered)) return
		death.cancel()
		one.health = 1
		one.remove(hunted)
		world.fx('lamp-out', { at: { x: one.pos.x, z: one.pos.z } })
		world.setHidden(one, true)
		world.setState(waiting, [...world.state(waiting), one.id])
		world.hint(PLAYER, 'mothwood.hint.slips', { seconds: 8 })
	})

	const open = (world: World, cocoon: Entity, keeper: Keeper) => {
		const at = { x: cocoon.pos.x, z: cocoon.pos.z }
		world.kill(cocoon, undefined, false, 'opened')
		world.spawn('lampkeeper', { at, owner: PLAYER, name: `keeper-${keeper}`, facing: Math.PI })
		const { along, ahead } = HELD[keeper]
		world.spawn(along, { at: { x: at.x + 1.4, z: at.z - 1 }, owner: PLAYER, facing: Math.PI })
		slipAway(world, reinforce(world, { player: MAP_NEUTRAL, units: ahead, at: { x: at.x, z: at.z - 1.5 }, exact: true }))
		const list = [...world.state(free), keeper]
		world.setState(free, list)
		if (world.objectives.has(PLAYER, lamps.id) && world.objectives.get(PLAYER, lamps.id).status === 'open')
			world.objectives.progress(PLAYER, lamps.id, Math.min(list.length, LAMPS))
		if (list.length === LAMPS && world.objectives.has(PLAYER, lamps.id)) world.objectives.complete(PLAYER, lamps.id)
		if (world.objectives.has(PLAYER, all.id)) {
			world.objectives.progress(PLAYER, all.id, list.length)
			if (list.length === KEEPERS.length) world.objectives.complete(PLAYER, all.id)
		}
		world.events.emit(freed, { keeper, count: list.length })
	}

	const cuts = mission.timer({
		id: 'cuts',
		run(world) {
			for (const keeper of KEEPERS) {
				const cocoon = world.named(keeper)
				if (!cocoon?.alive) continue
				const near = world.query({ near: cocoon, radius: CUTS.within, owner: PLAYER, kinds: ['unit'] }).some(isSomeone)
				if (!near) continue
				const left = Math.ceil((cocoon.health / cocoon.maxHealth) * CUTS.seconds)
				cocoon.health -= (cocoon.maxHealth * CUTS.every) / CUTS.seconds
				// (each second of it is seen and heard)
				if (Math.ceil((cocoon.health / cocoon.maxHealth) * CUTS.seconds) < left) world.fx('thread-cuts', { at: { x: cocoon.pos.x, z: cocoon.pos.z } })
				if (cocoon.health <= 1) open(world, cocoon, keeper)
			}
		}
	})

	mission.on(entityDied, (world, { entity }) => {
		if (world.nameOf(entity) !== 'stagWeb') return
		const beast = world.named('stag')
		if (!beast?.alive) return
		slipAway(world, [beast])
		if (!world.objectives.has(PLAYER, stag.id)) world.objectives.add(PLAYER, stag)
		world.objectives.complete(PLAYER, stag.id)
	})

	return {
		lamps,
		all,
		stag,
		count: (world: World): number => world.state(free).length,
		begin(world: World): void {
			// those of the row weave on: they look away from whoever goes by
			for (const name of ['weaver1', 'weaver2', 'weaver3']) {
				const { x, z, facing } = world.map.point(name)
				world.spawn('silkspinner', { at: { x, z }, owner: MAP_NEUTRAL, facing })
			}
			world.timers.every(CUTS.every, cuts, { data: undefined })
		},
		/** Everybody who slipped away comes out, at a place, and is the player's */
		gather(world: World, at: string): Entity[] {
			const units = world.state(waiting).flatMap((id) => world.get(id) ?? [])
			const { x, z } = world.map.point(at)
			units.forEach((one, i) => {
				if (!one.alive) return
				world.setHidden(one, false, { x: x + (i % 5) * 1.5 - 3, z: z - Math.floor(i / 5) * 1.5 })
				world.setOwner(one, PLAYER)
				world.heal(one, one.maxHealth)
			})
			world.setState(waiting, [])
			world.setState(gathered, true)
			return units
		}
	}
}
export type TheHeld = ReturnType<typeof theHeld>
