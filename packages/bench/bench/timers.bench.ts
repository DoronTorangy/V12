/**
 * What the world's timers cost a tick (architecture plan E5): so many timers waiting, each repeating every few seconds,
 * in a world with nothing else in it. Two numbers each: a whole tick of that world, and the look for what is due alone
 * on a tick where nothing is (most ticks of a game). Run with `npm run bench -w bench -- timers`.
 */
import { it } from 'vitest'
import { createWorld, defineTimer, type Rules } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { fixtureGame, flatTerrain } from '@v12-engine/engine/testing'
import { record } from './record'

const TICKS = 6000
const LOOKS = 200000

let rang = 0
const ring = defineTimer({ id: 'bench.ring', run: () => void rang++ })
/** Sets one that goes off once and cancels another set before, as a spell wearing off and one dispelled do */
const churn = defineTimer<{ last: number }>({
	id: 'bench.churn',
	run: (world, data) => {
		world.timers.cancel(data.last)
		data.last = world.timers.after(3, ring)
		world.timers.after(1.5, ring)
	}
})
const game: Rules = { ...fixtureGame(), id: 'bench-timers', timers: [ring, churn] }

async function world(timers: number) {
	const made = await createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 1,
		players: [
			{ id: 1, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: 2, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
	// each every 1 to 10.9 seconds, the first times spread out; one in ten sets and cancels others as it goes off
	for (let i = 0; i < timers; i++) {
		const seconds = 1 + (i % 100) / 10
		if (i % 10 === 9) made.timers.every(seconds, churn, { first: 0.05 + (i % 37) / 10, data: { last: 0 } })
		else made.timers.every(seconds, ring, { first: 0.05 + (i % 37) / 10 })
	}
	return made
}

const middle = (rounds: number[]) => rounds.sort((a, b) => a - b)[rounds.length >> 1]

const measure = (timers: number) => async () => {
	setDebugChecks(false)
	const ticks: number[] = []
	const looks: number[] = []
	let waiting = 0
	for (let round = 0; round < 7; round++) {
		const made = await world(timers)
		for (let i = 0; i < 300; i++) made.step()
		rang = 0
		let start = performance.now()
		for (let i = 0; i < TICKS; i++) made.step()
		ticks.push(((performance.now() - start) / TICKS) * 1000)
		waiting = made.timers.list().length
		// the tick's own were set off by the step: nothing is due
		const looksNow = timers >= 10000 ? LOOKS / 20 : LOOKS
		start = performance.now()
		for (let i = 0; i < looksNow; i++) made.timers.update()
		looks.push(((performance.now() - start) / looksNow) * 1e6)
		made.dispose()
	}
	record(`timers, ${timers} waiting: a tick`, middle(ticks) / 1000, 'ms')
	process.stdout.write(
		`${timers} timers (${waiting} waiting at the end, ${rang} went off): ${middle(ticks).toFixed(2)} µs a tick of an empty world, ` +
			`${middle(looks).toFixed(1)} ns a look with nothing due (ticks: ${ticks.map((us) => us.toFixed(2)).join(', ')})\n`
	)
}

for (const timers of [0, 10, 100, 1000, 10000]) it(`timers: ${timers} waiting`, measure(timers), 600000)
