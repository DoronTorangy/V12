/**
 * The Bay played by four computers (master plan FG2): is a corner better than another? Each seed a game of the melee
 * brain from every corner, twenty minutes at most; the wins by start and how long the games take. `SEEDS=8 npm run
 * bench -- bay`
 */
import { it } from 'vitest'
import { simulate } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'
import { bayMap } from 'example/src/games/melee/bay'

const SEEDS = Number(process.env.SEEDS ?? 4)

it('the Bay from every corner', { timeout: 60 * 60 * 1000 }, async () => {
	const map = bayMap()
	const games = await simulate({ rules: melee, map, seconds: 1200 }, { seeds: Array.from({ length: SEEDS }, (_, i) => i + 1), workers: 4 })
	const wins: Record<number, number> = {}
	let draws = 0
	for (const game of games) {
		if (game.winner === null) draws++
		for (const [player, measures] of Object.entries(game.computers)) if (measures.won) wins[Number(player)] = (wins[Number(player)] ?? 0) + 1
	}
	const seconds = games.map((game) => game.seconds)
	process.stdout.write(
		`BAY: ${games.length} games, ${draws} draws; wins by start ${JSON.stringify(wins)}; ${Math.round(seconds.reduce((a, b) => a + b, 0) / seconds.length)} s a game on average, ${games.map((game) => Math.round(game.took / 1000)).join('/')} s each to play\n`
	)
})
