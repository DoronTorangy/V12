/**
 * A game's files laid over what its view's code says (`ViewFile`): laid in order (`layFiles`), each remembering what it
 * was laid over in the view itself, so a copy of the view knows it too; laid again as the editor writes one
 * (`relayFile`), the files after it over the same fields laid again over that
 */
import { describe, expect, it } from 'vitest'
import { laidFile, layFiles, relayFile } from '#client/client/files/viewFile'
import { HUD_FILE } from '#client/client/hudFile'
import { QUALITY_FILE } from '#client/client/qualityFile'
import { LOOKS_FILE } from '#client/client/looksFile'
import { ownLooks } from '#client/client/copyLooks'
import type { GameView } from '#client/client/view'

const bar = { plates: { items: [{ bar: 'health' }] } } as never
const ring = { plates: { items: [{ ring: 'mana' }] } } as never
const code = (): GameView => ({
	units: {
		looks: { footman: { height: 1.4, shapes: [] }, archer: { height: 1.2, shapes: [], unitHud: bar } }
	},
	world: {
		quality: { pixels: 8_000_000 }
	}
})

describe("a game's files laid over its view", () => {
	it('are laid in order, each over what those before it made, and remembered by the view', () => {
		const view = layFiles(code(), [
			[LOOKS_FILE, { footman: { height: 2 } }],
			[HUD_FILE, { types: { footman: ring } }],
			[QUALITY_FILE, { pixels: 3_000_000 }]
		])
		expect(view.units.looks.footman).toMatchObject({ height: 2, unitHud: ring })
		expect(view.units.looks.archer.unitHud).toBe(bar)
		expect(view.world?.quality?.pixels).toBe(3_000_000)
		// the hud.json was laid over the looks looks.json made
		expect(laidFile(view, HUD_FILE)?.code.units?.looks?.footman.height).toBe(2)
		expect(laidFile(view, LOOKS_FILE)?.code.units?.looks?.footman.height).toBe(1.4)
		expect(laidFile(view, QUALITY_FILE)).toMatchObject({ read: true, file: { pixels: 3_000_000 } })
		// a file that is no file of its kind throws, saying where
		expect(() => layFiles(code(), [[QUALITY_FILE, { pixels: 'many' }]])).toThrow(/pixels/)
	})

	it('are laid again as the editor writes one: the files after it over the same fields again over that, in place', () => {
		const view = layFiles(code(), [
			[LOOKS_FILE, { footman: { height: 2 } }],
			[HUD_FILE, { types: { footman: ring } }]
		])
		const before = relayFile(view, LOOKS_FILE, { footman: { height: 3 }, archer: { height: 1 } })
		expect(before.units?.looks?.footman.height).toBe(2)
		// the new heights, and the HUD's file still laid over them
		expect(view.units.looks.footman).toMatchObject({ height: 3, unitHud: ring })
		expect(view.units.looks.archer).toMatchObject({ height: 1, unitHud: bar })
		expect(laidFile(view, LOOKS_FILE)?.file).toEqual({ footman: { height: 3 }, archer: { height: 1 } })
		// the HUD's file laid again: what it no longer says is the code's again
		relayFile(view, HUD_FILE, {})
		expect(view.units.looks.footman.unitHud).toBeUndefined()
		expect(view.units.looks.footman.height).toBe(3)
		expect(view.units.looks.archer.unitHud).toBe(bar)
	})

	it('take a file the view never laid over what its fields are now, laid by the editor alone', () => {
		const view = code()
		relayFile(view, QUALITY_FILE, { pixels: 1_000_000 })
		expect(view.world?.quality?.pixels).toBe(1_000_000)
		expect(laidFile(view, QUALITY_FILE)).toMatchObject({ read: false, code: { world: { quality: { pixels: 8_000_000 } } } })
		relayFile(view, QUALITY_FILE, {})
		expect(view.world?.quality?.pixels).toBe(8_000_000)
	})

	it('are known to a copy of the view, which lays them again on its own', () => {
		const view = layFiles(code(), [[HUD_FILE, { types: { footman: ring } }]])
		const copy = ownLooks(view)
		expect(laidFile(copy, HUD_FILE)?.file).toEqual({ types: { footman: ring } })
		relayFile(copy, HUD_FILE, { default: bar })
		expect(copy.units.hud?.def).toBe(bar)
		expect(copy.units.looks.footman.unitHud).toBeUndefined()
		// the view it was copied from is as it was
		expect(view.units.hud?.def).toBeUndefined()
		expect(view.units.looks.footman.unitHud).toEqual(ring)
		expect(laidFile(view, HUD_FILE)?.file).toEqual({ types: { footman: ring } })
	})
})
