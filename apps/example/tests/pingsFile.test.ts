/**
 * The pings as data (`pings.json`, written by the editor's Look panel's Pings fold, indicators-plan P5): checked when
 * read, made data from code (what is code said and left out), laid over the code's kind by kind (null takes one away,
 * a kind of the file's own added, the file's order), the wheel laid field by field, laid again as the editor writes it,
 * written in order; and melee's rules letting go the kinds its file adds
 */
import { describe, expect, it } from 'vitest'
import { PINGS_FILE, pingsText, plainPing, readPingsFile, layPings, layPingWheel } from '../../../packages/client/src/client/pingsFile'
import { laidFile, layFiles, relayFile } from '../../../packages/client/src/client/files/viewFile'
import type { GameView } from '../../../packages/client/src/client/view'
import { type PingDef, PRESET_PINGS, presetPings } from '../../../packages/client/src/client/game/pingDefs'
import { PlayerPings } from '../../../packages/client/src/client/game/playerPings'
import { createRegistry, pingKinds } from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import { PINGS, pingsFile } from '#example/games/melee/pings'

describe('a pings file', () => {
	it('is read with only what a ping may be as data, and refused where it is code or wrong', () => {
		const file = readPingsFile({
			kinds: {
				danger: { label: 'Danger', glyph: '!', color: '#ff0000', says: false, sound: 'warn', fx: 'flare', seconds: 4, audience: 'all' },
				gold: { label: 'Gold here', wheel: { slot: 3, hidden: false }, cooldown: 2, focus: false, render: 'overlay' },
				look: null
			},
			order: ['gold', 'danger', 'gold'],
			wheel: { radius: 120, deadZone: 30, itemSize: 50, labels: 'always', slots: 6, release: 'default', render: 'canvas' }
		})
		expect(file.kinds?.danger).toEqual({
			label: 'Danger',
			glyph: '!',
			color: '#ff0000',
			says: false,
			sound: 'warn',
			fx: 'flare',
			seconds: 4,
			audience: 'all'
		})
		expect(file.kinds?.look).toBeNull()
		expect(file.order).toEqual(['gold', 'danger'])
		expect(file.wheel?.render).toBe('canvas')
		const wrong: [unknown, RegExp][] = [
			[[], /kinds, an order and the wheel/],
			[{ kinds: { x: { glyph: '!' } } }, /x\.label/],
			[{ kinds: { x: { label: 'X', render: () => 0 } } }, /code/],
			[{ kinds: { x: { label: 'X', fx: { parts: [] } } } }, /a def made in code/],
			[{ kinds: { x: { label: 'X', audience: 'enemies' } } }, /allies, all/],
			[{ kinds: { x: { label: 'X', wheel: { slot: -1 } } } }, /whole number/],
			[{ kinds: { x: { label: 'X', colour: 'red' } } }, /no such field/],
			[{ kinds: { 'two words': { label: 'X' } } }, /not an id/],
			[{ wheel: { render: 'gui' } }, /dom, canvas/],
			[{ wheel: { slots: 0 } }, /1 or more/],
			[{ order: [1] }, /ids of kinds/],
			[{ ping: {} }, /has kinds, order and wheel/]
		]
		for (const [data, message] of wrong) expect(() => readPingsFile(data)).toThrow(message)
	})

	it('makes a def data, saying what is code: the ready-made ones lose nothing', () => {
		for (const def of Object.values(PRESET_PINGS)) {
			const { entry, dropped } = plainPing(def)
			expect(dropped).toEqual([])
			expect({ ...entry, id: def.id }).toEqual(def)
		}
		const own: PingDef = { id: 'x', label: 'X', fx: { parts: [] } as never, render: () => ({ update: () => false, dispose: () => {} }) }
		expect(plainPing(own)).toEqual({ entry: { label: 'X' }, dropped: ['fx', 'render'] })
	})

	it('lays itself over the code kind by kind: changed whole, taken away, added, in its order', () => {
		const code = presetPings(['look', 'danger', 'assist'])
		const laid = layPings(
			code,
			readPingsFile({
				kinds: { danger: { label: 'Run', color: '#00ff00' }, assist: null, gold: { label: 'Gold', glyph: '$' } },
				order: ['gold']
			})
		)
		expect(laid.map((def) => def.id)).toEqual(['gold', 'look', 'danger'])
		// the file's def in place of the code's, whole: its glyph is not the code's
		expect(laid[2]).toEqual({ id: 'danger', label: 'Run', color: '#00ff00' })
		expect(laid[1]).toBe(code[0])
		expect(
			laidFile(
				layFiles(
					{
						units: { looks: {} },
						pings: {
							kinds: code
						}
					},
					[[PINGS_FILE, {}]]
				),
				PINGS_FILE
			)
		).toMatchObject({
			code: { pings: { kinds: code } },
			read: true
		})
		// an empty file leaves the code's as it is
		expect(layPings(code, {})).toEqual(code)
	})

	it('lays the wheel field by field, keeping a mount of the game’s own where the file says none', () => {
		const mount = () => () => {}
		const code = { radius: 80, render: mount }
		const look = layPingWheel(code, { wheel: { deadZone: 10 } })
		expect(look).toEqual({ radius: 80, deadZone: 10, render: mount })
		expect(
			laidFile(
				layFiles(
					{
						units: { looks: {} },
						pings: {
							wheel: code
						}
					},
					[[PINGS_FILE, { wheel: { deadZone: 10 } }]]
				),
				PINGS_FILE
			)?.code.pings?.wheel
		).toBe(code)
		expect(layPingWheel(code, { wheel: { radius: 140, render: 'canvas' } })).toEqual({ radius: 140, render: 'canvas' })
	})

	it('is laid again over the code as the editor writes it, and a client running takes the new kinds', () => {
		const view: GameView = layFiles(
			{
				units: { looks: {} },
				pings: {
					kinds: presetPings(['look', 'danger'])
				}
			},
			[[PINGS_FILE, {}]]
		)
		relayFile(view, PINGS_FILE, { kinds: { danger: { label: 'Danger!', color: '#123456' } }, order: ['danger'], wheel: { radius: 50 } })
		expect(view.pings?.kinds!.map((def) => [def.id, def.color])).toEqual([
			['danger', '#123456'],
			['look', undefined]
		])
		expect(view.pings?.wheel).toEqual({ radius: 50 })
		// once more: over the code, not over what was laid before
		relayFile(view, PINGS_FILE, {})
		expect(view.pings?.kinds!.map((def) => def.id)).toEqual(['look', 'danger'])
		expect(view.pings?.kinds![1].color).toBe(PRESET_PINGS.danger.color)
		expect(laidFile(view, PINGS_FILE)?.read).toBe(true)

		// a view that did not read the file: laid by the editor alone
		const plain: GameView = {
			units: { looks: {} },
			pings: {
				kinds: presetPings(['look'])
			}
		}
		relayFile(plain, PINGS_FILE, { kinds: { gold: { label: 'Gold' } } })
		expect(laidFile(plain, PINGS_FILE)).toMatchObject({ read: false })
		expect(plain.pings?.kinds!.map((def) => def.id)).toEqual(['look', 'gold'])

		// a client's pings: a kind the rules do not let go is said once and refused
		const sent: string[] = []
		const warned: string[] = []
		const pings = new PlayerPings(
			{ send: (_point, kind) => sent.push(kind), allowed: () => ['look'], warn: (message) => warned.push(message), now: () => 0 },
			plain.pings?.kinds
		)
		expect(pings.send('gold', { x: 1, z: 1 })).toBe(false)
		expect(pings.send('look', { x: 1, z: 1 })).toBe(true)
		expect(sent).toEqual(['look'])
		expect(warned).toHaveLength(1)
	})

	it('is written with its kinds in order, empty parts left out', () => {
		expect(pingsText({ kinds: { b: { label: 'B' }, a: null }, order: [], wheel: {} })).toBe(
			'{\n\t"kinds": {\n\t\t"a": null,\n\t\t"b": {\n\t\t\t"label": "B"\n\t\t}\n\t}\n}\n'
		)
		expect(readPingsFile(JSON.parse(pingsText({ kinds: { a: { label: 'A', says: false } }, order: ['a'], wheel: { slots: 4 } })))).toEqual({
			kinds: { a: { label: 'A', says: false } },
			order: ['a'],
			wheel: { slots: 4 }
		})
	})

	it('melee lets go the kinds of its view and of its file, a kind added to the file at once (ED6)', () => {
		const registry = createRegistry(melee)
		const kinds = pingKinds(registry)
		expect(kinds).toEqual(expect.arrayContaining([...PINGS]))
		// its file is read for its kinds as its view reads it for its defs
		expect(new Set(kinds).size).toBe(kinds.length)
		expect(kinds).not.toContain('td.wave')
		// the editor's Pings fold writes the file: the registry reads it again, the kind let go with no reload
		registry.setFile(pingsFile, pingsFile.read({ kinds: { 'td.wave': { label: 'Wave' } } }))
		expect(pingKinds(registry)).toContain('td.wave')
	})
})
