/**
 * The score on a screen (`client.score`): what a snapshot tells is read by player, team and type and written as the
 * stat or the game says; the score screen's tabs (a table per category, a team's total under its players, the graph);
 * the pause menu's Score line where the game counts one
 */
import { gameOver } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { defineStat, type Rules, LocalSession, type PlayerState, presetScore, type UnitTypeDef, type World } from '@v12-engine/engine'
import { order, run, TEST_PLAYERS, testWorld } from '@v12-engine/engine/testing'
import { ClientScore, formatScore } from '#client/client/score'
import { createPauseMenu } from '#client/client/screens/menu'
import { Words } from '#client/client/language'
import type { GameClientApi } from '#client/client/clientApi'
import { testHudClient } from '#client/api/testing'
import type { HudSession } from '#client/client/hudClient'
import { ScoreBoard } from '#client/ui/hud/Score.tsx'
import { render } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const knight: UnitTypeDef = {
	id: 'knight',
	name: 'Knight',
	kind: 'unit',
	radius: 0.5,
	supply: 2,
	stats: { health: 200, attackDamage: 25, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }]
}
const game: Rules = {
	id: 'scoreview',
	name: 'Score view',
	units: [knight],
	victory: null,
	settings: { score: presetScore({ every: 1, stats: [defineStat({ id: 'time', label: 'Time held', category: 'glory', format: 'time' })] }) }
}

/** Two knights of a side and an ally's against two, fought a while; what the first player is told, taken by a ClientScore */
async function told(): Promise<{ world: World; score: ClientScore }> {
	const world = await testWorld(game, { players: [...TEST_PLAYERS, { id: 3, name: 'Ally', team: 1, color: [0, 1, 0] }] })
	const red = [world.spawn('knight', 1, { x: 10, z: 12 }), world.spawn('knight', 3, { x: 10, z: 14 })]
	const blue = [world.spawn('knight', 2, { x: 22, z: 12 }), world.spawn('knight', 2, { x: 22, z: 14 })]
	order(world, [red[0]], { type: 'attackMove', point: { x: 22, z: 13 } })
	order(world, [red[1]], { type: 'attackMove', point: { x: 22, z: 13 } })
	order(world, blue, { type: 'attackMove', point: { x: 10, z: 13 } })
	run(world, 8)
	world.score.add(1, 'time', 125)
	world.winner = 1
	world.events.emit(gameOver, { winner: 1 })
	const players = new Map<number, PlayerState>(
		[...world.players.values()].map((player) => [
			player.id,
			{ id: player.id, name: player.name, team: player.team, color: player.color, neutral: player.neutral, defeated: false, relation: 'ally' }
		])
	)
	const score = new ClientScore(world.registry, () => players)
	const snapshot = new LocalSession(world, 1).snapshot()
	score.take(snapshot.score, snapshot.scoreLine)
	return { world, score }
}

describe('the score as a screen has it', () => {
	it('reads each player told of, a team added up, by type, and writes each number as its stat says', async () => {
		const { world, score } = await told()
		expect(score.counted).toBe(true)
		expect(score.players().map((player) => player.id)).toEqual([1, 3, 2])
		expect(score.get(1, 'damageDealt')).toBeGreaterThan(0)
		expect(score.team(1, 'damageDealt')).toBeCloseTo((score.get(1, 'damageDealt') ?? 0) + (score.get(3, 'damageDealt') ?? 0), 1)
		expect(score.byType(1, 'damageDealt')).toHaveProperty('knight')
		expect(score.format('time', 125)).toBe('2:05')
		expect(formatScore('percent', 0.256)).toBe('26%')
		expect(formatScore(undefined, 12345.6)).toBe('12,346')
		score.look = { labels: { time: 'Held' }, format: (stat, value) => (stat.id === 'time' ? `${value} s` : undefined) }
		expect(score.label('time')).toBe('Held')
		expect(score.format('time', 125)).toBe('125 s')
		expect(score.tabs().map((tab) => tab.id)).toEqual(['units', 'heroes', 'combat', 'glory', 'graph'])
		score.look = { hide: ['graph', 'heroes'] }
		expect(score.tabs().map((tab) => tab.id)).toEqual(['units', 'combat', 'glory'])
		world.dispose()
	})

	it('hears each new telling, and is shown and put away', async () => {
		const { world, score } = await told()
		const heard: unknown[] = []
		score.on((state) => heard.push(state))
		const same = score.state()
		score.take(same, score.line())
		expect(heard).toHaveLength(0)
		score.take(undefined, undefined)
		expect(heard).toEqual([undefined])
		score.show('combat')
		expect(score.shown()).toBe('combat')
		score.hide()
		expect(score.shown()).toBe(false)
		world.dispose()
	})

	it('draws a table of a category, a team’s total under its players, and the graph of a stat', async () => {
		const { world, score } = await told()
		const client = testHudClient({ score, session: { tickRate: 30, can: {} } as HudSession })
		const page = document.createElement('div')
		document.body.append(page)
		undo.push(render(page, ScoreBoard, { client, tab: 'combat' }))
		const table = page.querySelector('[data-score-table="combat"]')!
		expect(table).not.toBeNull()
		expect([...table.querySelectorAll('[data-score-player]')].map((row) => row.getAttribute('data-score-player'))).toEqual(['1', '3', '2'])
		expect(table.querySelector('[data-score-team="1"]')).not.toBeNull()
		expect(table.querySelector('[data-score-team="2"]')).toBeNull()
		undo.pop()!()
		undo.push(render(page, ScoreBoard, { client, tab: 'graph' }))
		expect(page.querySelectorAll('[data-score-line]')).toHaveLength(3)
		world.dispose()
	})

	it('is a line of the pause menu where the game counts one, and not where it does not', async () => {
		const { world, score } = await told()
		const menu = createPauseMenu({ view: {}, session: { can: {} }, score, words: new Words() } as GameClientApi)
		const line = menu.entries().find((entry) => entry.id === 'score')!
		line.run({} as GameClientApi)
		expect(menu.page()).toBe('score')
		score.look = { menu: false }
		expect(menu.entries().some((entry) => entry.id === 'score')).toBe(false)
		const none = createPauseMenu({
			view: {},
			session: { can: {} },
			words: new Words(),
			score: new ClientScore((await testWorld({ ...game, settings: {} })).registry, () => new Map())
		} as GameClientApi)
		expect(none.entries().some((entry) => entry.id === 'score')).toBe(false)
		world.dispose()
	})
})
