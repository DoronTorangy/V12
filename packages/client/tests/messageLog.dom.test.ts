/**
 * The message log (HUD plan H10): every message said on the screen and every line of chat, with the tick it came at,
 * the newest kept, for the Log window and a game's own
 */
import { describe, expect, it } from 'vitest'
import { createUi } from '#client/client/ui'

describe('the message log', () => {
	it('keeps what was said and chatted, with the tick, in order, the newest two hundred', () => {
		const ui = createUi()
		ui.setStats({ fps: 60, tick: 40, entities: 0, speed: 1 })
		ui.pushMessage('Not enough gold')
		ui.pushChat({ name: 'Ally', color: '#0f0', text: 'gg', to: 'allies' })
		ui.pushMessage('Upkeep is low', 'info')
		expect(ui.log().map((entry) => [entry.kind, entry.text, entry.tick])).toEqual([
			['error', 'Not enough gold', 40],
			['chat', 'gg', 40],
			['info', 'Upkeep is low', 40]
		])
		expect(ui.log()[1]).toMatchObject({ name: 'Ally', color: '#0f0' })
		// a message the game silences is not in it either
		ui.filterMessage = (text) => (text === 'hush' ? null : undefined)
		ui.pushMessage('hush')
		expect(ui.log()).toHaveLength(3)
		for (let i = 0; i < 250; i++) ui.pushLog({ text: `line ${i}`, kind: 'info', tick: i })
		expect(ui.log()).toHaveLength(200)
		expect(ui.log().at(-1)?.text).toBe('line 249')
		ui.dispose()
	})
})
