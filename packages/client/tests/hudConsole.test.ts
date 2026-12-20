/**
 * The HUD's console as CSS variables (items-and-spells plan, Phase 7): centred, its edges half its width from the
 * middle, the minimap with its buttons at its left, the card at its right and the room between them; in the corners,
 * its edges the screen's. A card framed thicker (`HudPlaces.cardFrame`) or a wider minimap moves what is beside them
 */
import { describe, expect, it } from 'vitest'
import { HUD_PLACES } from '#client/client/view'
import { cardHeight, cardWidth, consoleVars } from '#client/ui/hud/console'

const card = { columns: 4, rows: 3 }

describe('the console’s places', () => {
	it('centred: as wide as `consoleWidth` in the middle, the minimap with its buttons in its frame, the middle and the card along it', () => {
		const vars = consoleVars('centered', HUD_PLACES, card)
		const edge = 'max(12px, calc(50% - 665px))'
		expect(vars['--vg-hud-console-start']).toBe(edge)
		expect(vars['--vg-hud-console-end']).toBe(edge)
		expect(vars['--vg-hud-minimap-start']).toBe(edge)
		// the minimap's buttons in its frame: past the frame's inset (12.5) and the map with its line (214), a gap of 7
		expect(vars['--vg-hud-minimap-buttons-start']).toBe(`calc(${edge} + 233.5px)`)
		// the minimap's frame (the map, its buttons' column of 33, its inset both sides: 279), then a gap of 5
		expect(vars['--vg-hud-minimap-frame']).toBe('279px')
		expect(vars['--vg-hud-middle-start']).toBe(`calc(${edge} + 284px)`)
		// the card (four keys of 52, three gaps of 5, its frame of 25), a gap
		expect(cardWidth(card)).toBe(248)
		expect(vars['--vg-hud-middle-end']).toBe(`calc(${edge} + 253px)`)
		// as tall as the taller of the minimap's frame (239) and the card (191), and its inset from the bottom
		expect(cardHeight(card)).toBe(191)
		expect(vars['--vg-hud-console-height']).toBe('251px')
		expect(vars['--vg-hud-above-console']).toBe('291px')
	})

	it('centred: a thicker card and a wider minimap make the middle narrower, a wider console wider; no buttons, a narrower minimap', () => {
		const vars = consoleVars('centered', { ...HUD_PLACES, cardFrame: 44, minimapWidth: 228, consoleWidth: 1100 }, card)
		expect(vars['--vg-hud-card-width']).toBe('267px')
		expect(vars['--vg-hud-card-height']).toBe('210px')
		expect(vars['--vg-hud-console-start']).toBe('max(12px, calc(50% - 550px))')
		expect(vars['--vg-hud-middle-start']).toBe('calc(max(12px, calc(50% - 550px)) + 294px)')
		expect(vars['--vg-hud-middle-end']).toBe('calc(max(12px, calc(50% - 550px)) + 272px)')
		expect(vars['--vg-hud-console-height']).toBe('261px')
		expect(consoleVars('centered', HUD_PLACES, card, false)['--vg-hud-minimap-frame']).toBe('239px')
	})

	it('in the corners: in from the screen’s edges, at least the bottom bar’s height, the minimap in its corner', () => {
		const vars = consoleVars('corners', HUD_PLACES, card)
		expect(vars['--vg-hud-console-start']).toBe('12px')
		expect(vars['--vg-hud-console-end']).toBe('12px')
		expect(vars['--vg-hud-console-height']).toBe('251px')
		expect(vars['--vg-hud-above-console']).toBe('291px')
		expect(vars['--vg-hud-minimap-start']).toBe('12px')
		expect(vars['--vg-hud-minimap-buttons-start']).toBe('245.5px')
	})
})
