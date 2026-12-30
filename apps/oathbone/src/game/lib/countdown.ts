/**
 * A clock on the player's screen, by a name of the mission's, and an event as it runs out:
 *
 *     countdown(world, { id: 'blackfurnace', seconds: 900, label: 'quest.coldmountain.kiln' })
 *     mission.on(countdownEnded, (world, { id }) => { if (id === 'blackfurnace') world.objectives.fail(PLAYER, stop.id, 'quest.coldmountain.burnt') })
 *     addTime(world, 'blackfurnace', 60) // a vent broken: a minute more
 *     stopCountdown(world, 'blackfurnace')
 */
import { defineComponent, defineEvent, defineTimer, type GamePack, type MessageRef, type PlayerId, type World } from '@v12-engine/engine'
import { PLAYER } from '../../ids'

export interface Countdown {
	id: string
	seconds: number
	/** What stands beside the clock; none: it is not shown */
	label?: MessageRef
	/** Who sees it: the player when left out */
	to?: PlayerId[]
}
type Running = Omit<Countdown, 'seconds'> & { timer: number }

export const countdownEnded = defineEvent<{ id: string }>({ id: 'oathbone.countdownEnded' })
const running = defineComponent<Record<string, Running>>({ id: 'oathbone.countdowns', default: () => ({}) })

const ends = defineTimer<{ id: string }>({
	id: 'oathbone.countdown',
	run(world, { id }) {
		const { [id]: _, ...rest } = world.state(running)
		world.setState(running, rest)
		world.events.emit(countdownEnded, { id })
	}
})

/** Starts one, or starts it over */
export function countdown(world: World, { seconds, ...clock }: Countdown): void {
	stopCountdown(world, clock.id)
	const timer = world.timers.after(seconds, ends, { id: clock.id })
	if (clock.label) for (const player of clock.to ?? [PLAYER]) world.timers.show(player, timer, { label: clock.label })
	world.setState(running, { ...world.state(running), [clock.id]: { ...clock, timer } })
}

/** Seconds left on it; nothing where it does not run */
export function timeLeft(world: World, id: string): number | undefined {
	const clock = world.state(running)[id]
	return clock && world.timers.left(clock.timer)
}

/** So many seconds more, or fewer: never under one */
export function addTime(world: World, id: string, seconds: number): void {
	const clock = world.state(running)[id]
	if (!clock) return
	const { timer: _, ...rest } = clock
	countdown(world, { ...rest, seconds: Math.max(1, timeLeft(world, id)! + seconds) })
}

export function stopCountdown(world: World, id: string): void {
	const { [id]: clock, ...rest } = world.state(running)
	if (!clock) return
	world.timers.cancel(clock.timer)
	for (const player of clock.to ?? [PLAYER]) world.timers.hide(player, clock.timer)
	world.setState(running, rest)
}

export const countdownPack: GamePack = { id: 'oathbone.countdown', components: [running], events: [countdownEnded], timers: [ends] }
