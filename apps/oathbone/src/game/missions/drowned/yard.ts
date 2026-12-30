/**
 * The gate yard: Fusewick, who throws kegs, among his own powder. His coat turns blades and not a whole stack of powder: a stack that goes off by
 * him burns it for a while, and that is when he can be hurt. Three parts, by how much of him is left:
 *
 *	down   on the ground, kegs and rockets, his band round him
 *	up     on a stump of chalk over the yard, out of reach of blades: shot at, reeled in, or he comes down by himself
 *	fuse   he has lit the great fuse. The wall goes when it has burnt down, and the mission with it
 *
 * He is not killed: he goes off with a bang, and lives to do it again
 */
import {
	applyBuff,
	type Entity,
	type Mission,
	playCinematic,
	removeBuff,
	setGate,
	stance,
	type Step,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { season } from 'folk'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../../ids'
import { away, byDifficulty, countdown, countdownEnded, order, reinforce, stopCountdown } from '../../lib/index'
import { isSaved } from './families'
import type { Fallen } from './heroes'
import { fusewickOf } from './places'
import type { Raiders } from './raiders'

const FUSE = 'fuse'
const BURNS = { easy: 130, normal: 85, hard: 60 }
const LEVEL = { easy: 4, normal: 6, hard: 8 }
/** What is left of him as each part begins, and as he has had enough */
const UP = 0.66
const LIT = 0.4
const ENOUGH = 0.12
/** The yard, this side of the wall: from its middle, so far each way */
const YARD = { x: 192, z: 60, wide: 8.5, deep: 9.5 }
/** How long he keeps to his stump */
const KEEPS_UP = 32
const ON_LEDGE = 2.6

const part = (one: Entity | undefined) => (one?.alive ? one.health / one.maxHealth : 0)

export function theYard(mission: Mission, { raiders, fallen }: { raiders: Raiders; fallen: Fallen }) {
	const quest = mission.objective({ id: 'fusewick', text: 'quest.drowned.fusewick', detail: 'quest.drowned.fusewick.detail', required: false })
	/** The tick he went up at */
	const up = mission.component<number>({ id: 'up', default: () => 0 })

	mission.on(countdownEnded, (world, { id }) => {
		if (id !== FUSE) return
		playCinematic(world, 'drowned.wall', { to: PLAYER })
		fallen.lost(world, 'drowned.defeat.wall')
	})

	/** Out of one place with a rocket under him, and down in another */
	function hop(world: World, to: string): void {
		const him = fusewickOf(world)
		if (!him) return
		world.fx('rockethop', { at: { x: him.pos.x, z: him.pos.z } })
		const { x, z } = world.map.point(to)
		world.place(him, { x, z })
		world.fx('rockethop', { at: { x, z } })
	}

	/** He stays with his powder: whoever throws or pulls him over the wall, or out onto the road, has him back with a rocket under him */
	const stays = mission.timer({
		id: 'stays',
		run(world) {
			const him = fusewickOf(world)
			if (!him?.alive || him.hidden || away(him.pos, world.map.point('ledge')) <= ON_LEDGE) return
			if (Math.abs(him.pos.x - YARD.x) > YARD.wide || Math.abs(him.pos.z - YARD.z) > YARD.deep) hop(world, 'boss')
		}
	})

	/** Those of the kiln who came through with Orsen speak for him: the band puts its weapons down */
	function speakFor(world: World): void {
		const band = raiders.alive(world, 'yard')
		if (!isSaved(world, 'kiln') || !band.length) return
		world.dialog.say(PLAYER, { speaker: 'dama', text: 'drowned.yard.dama', seconds: 4 })
		const door = world.map.point('stand-aside')
		for (const one of band) {
			world.setOwner(one, ALLY)
			one.set(stance, 'noAttack')
		}
		order(world, band, { type: 'move', point: { x: door.x, z: door.z } })
	}

	const stacks = (world: World) => world.find({ owner: RIVAL }).filter(({ def }) => def.id === 'powderstack')

	const fight: (Step<undefined> | Step<undefined>[])[] = [
		(world) => {
			for (const stack of stacks(world)) removeBuff(world, stack, 'under-canvas')
		},
		waitUntil((world) => part(fusewickOf(world)) < UP),
		(world) => {
			hop(world, 'ledge')
			const him = fusewickOf(world)!
			him.set(stance, 'defensive')
			world.setState(up, world.tick)
			world.dialog.say(PLAYER, { speaker: 'fusewick', text: 'drowned.yard.up', seconds: 3 })
			world.hint(PLAYER, 'drowned.hint.reelin', { seconds: 9 })
			speakFor(world)
		},
		waitUntil((world) => {
			const him = fusewickOf(world)
			return (
				!him || away(him.pos, world.map.point('ledge')) > ON_LEDGE || part(him) < LIT || world.tick >= world.state(up) + KEEPS_UP * world.tickRate
			)
		}),
		(world) => {
			const him = fusewickOf(world)
			if (!him) return
			if (away(him.pos, world.map.point('ledge')) <= ON_LEDGE) hop(world, 'boss')
			him.remove(stance)
			countdown(world, { id: FUSE, seconds: byDifficulty(world, BURNS), label: 'drowned.fuse' })
			world.dialog.say(PLAYER, { speaker: 'fusewick', text: 'drowned.yard.fuse', seconds: 3.5 })
			const { x, z } = world.map.point('great-fuse')
			world.fx('crate-lit', { at: { x, z }, params: { time: byDifficulty(world, BURNS) } })
			if (!isSaved(world, 'kiln')) reinforce(world, { player: ENEMY, units: { shardrunner: 3 }, at: 'stand-aside', to: 'boss' })
		},
		waitUntil((world) => part(fusewickOf(world)) <= ENOUGH),
		(world) => {
			stopCountdown(world, FUSE)
			const him = fusewickOf(world)
			if (him) {
				world.fx('rockethop', { at: { x: him.pos.x, z: him.pos.z } })
				world.setHidden(him, true)
			}
			for (const one of raiders.alive(world, 'yard')) if (one.owner === ENEMY) world.kill(one)
			world.objectives.complete(PLAYER, quest.id)
		}
	]

	return {
		quest,
		/** Everything stands there before anyone comes: the yard can be seen from the pans */
		ready(world: World): void {
			raiders.stand(world, 'yard')
			const { x, z, facing } = world.map.point('boss')
			const him = world.spawn('fusewick', ENEMY, { x, z }, { facing, name: 'fusewick' })
			season(world, him, byDifficulty(world, LEVEL))
			applyBuff(world, him, 'blastcoat')
			for (const { name, x, z } of world.map.points)
				if (name.startsWith('powder-')) applyBuff(world, world.spawn('powderstack', RIVAL, { x, z }, { facing: x }), 'under-canvas')
		},
		give(world: World): void {
			world.objectives.add(PLAYER, quest)
			world.timers.every(1, stays, {})
		},
		fight,
		/** The gate is opened from inside, and Patience is let in first */
		open: (world: World) => void setGate(world, 'harbor-gate', true),
		shut: (world: World) => void setGate(world, 'harbor-gate', false)
	}
}
