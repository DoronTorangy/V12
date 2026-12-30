/**
 * The five markstones: who holds them, what is said as one changes hands, and the two ways it ends. Four of the five called the storm
 * down: from then on every second with four counts, and a second with fewer waits. All five in the kilns' hands for too long, and there
 * is no grass left to come back to
 */
import { capturePoint, captured, type Mission, ping, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, RIVAL } from '../../../ids'
import { byDifficulty, countdown, countdownEnded, placeOf, stopCountdown, timeLeft, turnLand } from '../../lib/index'
import { held, NEEDED, STONES, theirs } from './places'

const HOLD = { easy: 150, normal: 200, hard: 240 }
/** Seconds they may have all five */
const BURNS = { easy: 120, normal: 90, hard: 70 }
const ASH = 'ash'
/** How far round a stone the land turns */
const TURNS = 22

export function theStones(mission: Mission) {
	const take = mission.objective({ id: 'take', text: 'quest.windsteads.take', detail: 'quest.windsteads.take.detail' })
	const hold = mission.objective({ id: 'hold', text: 'quest.windsteads.hold', detail: 'quest.windsteads.hold.detail' })
	/** Seconds held with four, and the most stones there ever were at once */
	const tally = mission.component<{ seconds: number; most: number }>({ id: 'tally', default: () => ({ seconds: 0, most: 0 }) })
	const isOpen = (world: World, id: string) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open'

	mission.on(captured, (world, { id, owner, from }) => {
		const stone = STONES.find((name) => name === id)
		if (!stone) return
		if (from === PLAYER) {
			world.message(PLAYER, `windsteads.lost.${stone}`, 'info')
			ping(world, PLAYER, placeOf(world, stone), 'danger')
		}
		// what the watch takes, or the mountain, it takes for the kilns (which is told here again)
		if (owner === RIVAL) return void capturePoint(world, stone, ENEMY)
		const now = held(world)
		const { most } = world.state(tally)
		if (now > most) world.setState(tally, { ...world.state(tally), most: now })
		if (isOpen(world, take.id)) world.objectives.progress(PLAYER, take.id, Math.min(now, NEEDED), { max: NEEDED })
		if (owner === PLAYER) world.message(PLAYER, `windsteads.taken.${stone}`, 'info')
	})
	mission.on(countdownEnded, (world, { id }) => {
		if (id !== ASH) return
		for (const quest of [take.id, hold.id]) if (isOpen(world, quest)) world.objectives.fail(PLAYER, quest, 'windsteads.defeat.ash')
	})

	/** All five theirs: a clock is on it, until one is not */
	function burn(world: World): void {
		const all = theirs(world) === STONES.length
		if (!all) stopCountdown(world, ASH)
		else if (timeLeft(world, ASH) === undefined) {
			countdown(world, { id: ASH, seconds: byDifficulty(world, BURNS), label: 'windsteads.ash' })
			world.hint(PLAYER, 'windsteads.hint.ash', { seconds: 12 })
		}
	}

	return {
		take,
		hold,
		most: (world: World) => world.state(tally).most,
		begin(world: World): void {
			turnLand(world, STONES, { radius: TURNS, lands: { [PLAYER]: 'windhollow', [ENEMY]: 'coldforge' }, settled: true })
		},
		give(world: World): void {
			world.objectives.add(PLAYER, take, { progress: { value: held(world), max: NEEDED } })
		},
		/** The storm is down: now they only have to stay */
		holdOn(world: World): void {
			world.objectives.add(PLAYER, hold, { progress: { value: 0, max: byDifficulty(world, HOLD) } })
			world.objectives.complete(PLAYER, take.id)
		},
		heldLongEnough: (world: World) => world.state(tally).seconds >= byDifficulty(world, HOLD),
		lose(world: World, reason: string): void {
			for (const quest of [take.id, hold.id]) if (isOpen(world, quest)) world.objectives.fail(PLAYER, quest, reason)
		},
		/** Once a second */
		second(world: World): void {
			burn(world)
			if (!isOpen(world, hold.id) || held(world) < NEEDED) return
			const seconds = world.state(tally).seconds + 1
			world.setState(tally, { ...world.state(tally), seconds })
			world.objectives.progress(PLAYER, hold.id, Math.min(seconds, byDifficulty(world, HOLD)))
		}
	}
}
export type Stones = ReturnType<typeof theStones>
