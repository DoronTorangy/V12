/**
 * A game played from the editor takes its `pings.json` at once (indicators-plan P5, the game's half of the browser
 * spec `pingsFold`): the kinds as the file lays them over the code's, in the file's order, the next ping sent of the
 * kind written, the wheel's look the file's; a file that changes nothing leaves the kinds as they are
 */
import { describe, expect, it } from 'vitest'
import { PINGS_FILE, type PingsFile } from '#client/client/pingsFile'
import { layFiles } from '#client/client/files/viewFile'
import { PlayerPings } from '#client/client/game/playerPings'
import { PingWheel } from '#client/client/game/pingWheel'
import type { PingDef } from '#client/client/game/pingDefs'
import { testClient } from '#client/api/testing'

/** The game's code's kinds */
const CODE: PingDef[] = [
	{ id: 'look', label: 'Look', glyph: '◉' },
	{ id: 'danger', label: 'Danger', glyph: '!', color: '#ff4b3a', says: 'Careful!' }
]

/** A game played here: its pings and wheel as the client has them, sending what the rules let go */
function played() {
	const sent: { kind: string; to: string }[] = []
	const pings = new PlayerPings(
		{ send: (_point, kind, to) => sent.push({ kind, to }), allowed: () => ['look', 'danger'], warn: () => {}, now: () => 0 },
		CODE
	)
	const client = testClient({ pings, pingWheel: new PingWheel(pings, {}) })
	/** The file as its panel writes it, laid over the code's and taken by the game at once (`client.takeFile`) */
	const take = (file: PingsFile) =>
		PINGS_FILE.game!(
			client,
			layFiles(
				{
					units: { looks: {} },
					pings: {
						kinds: CODE
					}
				},
				[[PINGS_FILE, file]]
			),
			undefined
		)
	return { client, pings, sent, take }
}

describe('a game played from the editor, as its pings.json is written', () => {
	it('sends its next ping of the kind as written, in the file’s order', () => {
		const { pings, sent, take } = played()
		take({ kinds: { danger: { label: 'Danger', color: '#00ff00' } }, order: ['danger', 'look'] })
		expect(pings.def('danger')!.color).toBe('#00ff00')
		expect(pings.defs.map((def) => def.id)).toEqual(['danger', 'look'])
		take({ kinds: { danger: { label: 'Danger', color: '#00ff00', audience: 'all' } } })
		expect(pings.send('danger', { x: 4, z: 4 })).toBe(true)
		expect(sent).toEqual([{ kind: 'danger', to: 'all' }])
	})

	it('takes the file again as it changes, and its wheel', () => {
		const { client, pings, take } = played()
		take({ kinds: { danger: { label: 'Danger', color: '#00ff00' } } })
		take({ kinds: { danger: { label: 'Danger', color: '#ff00ff' } }, wheel: { radius: 90 } })
		expect(pings.def('danger')!.color).toBe('#ff00ff')
		expect(client.pingWheel.look).toEqual({ radius: 90 })
	})

	it('leaves the kinds as they are where the file changes none', () => {
		const { pings, take } = played()
		const before = pings.defs
		take({})
		expect(pings.defs).toEqual(before)
		expect(pings.def('danger')!.color).toBe('#ff4b3a')
	})
})
