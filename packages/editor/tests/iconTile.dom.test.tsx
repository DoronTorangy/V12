import { describe, expect, it } from 'vitest'
import { render } from 'solid-js/web'
import { IconTile } from '#editor/ui/IconTile.tsx'
import { Thumb } from '#editor/ui/Thumb.tsx'
import type { PanelClient } from '#editor/editor/panels'

/** EDF13: what a button is named in words, not on a tooltip alone; a thing with no picture shows a glyph, not initials */
describe('the Terrain panel’s tiles', () => {
	it('say their name under the icon', () => {
		const host = document.createElement('div')
		render(() => <IconTile icon='brush.flood' label='Flood' hint='Fills' />, host)
		expect(host.querySelector('[data-tile-label]')?.textContent).toBe('Flood')
		expect(host.querySelector('button')?.getAttribute('aria-label')).toBe('Flood')
		expect(host.querySelector('svg')).not.toBeNull()
	})

	it('show a glyph in the place of initials for what has no picture', () => {
		const host = document.createElement('div')
		render(() => <Thumb client={{} as PanelClient} name='Grunt Rider' glyph='unit' size={24} />, host)
		expect(host.textContent).toBe('')
		expect(host.querySelector('svg')).not.toBeNull()
	})
})
