/**
 * What the score (`RuleSettings.score`) costs to keep and to tell: ten minutes of the sandbox's fight with melee's score
 * and without it, the save's size, the score's own, and what an observer's snapshot carries of it (the numbers and the
 * timeline). What it costs a tick is `tick.bench.ts`'s `TICK, NO SCORE`. Run with `npm run bench`.
 */
import { it } from 'vitest'
import { LocalSession, saveWorld, scoreData } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { fight } from './fight'
import { melee } from 'example/src/games/melee'

it('what the score keeps and tells', async () => {
	setDebugChecks(false)
	for (const game of [melee, { ...melee, settings: { ...melee.settings, score: undefined } }]) {
		const world = await fight({ game })
		for (let i = 0; i < 30 * 600; i++) world.step()
		const save = JSON.stringify(saveWorld(world)).length
		const data = world.states.has(scoreData) ? JSON.stringify(world.state(scoreData)).length : 0
		const snapshot = new LocalSession(world, 1, { observer: true }).snapshot()
		const told = (part: unknown) => (part ? JSON.stringify(part).length : 0)
		process.stdout.write(
			`SCORE ${game.settings?.score ? 'on' : 'off'}: save ${save} B, of it the score ${data} B; a snapshot's score ${told(snapshot.score)} B, timeline ${told(snapshot.scoreLine)} B\n`
		)
		world.dispose()
	}
}, 600000)
