/**
 * The editor's icons (S22): by name, behind a table a game adds to and replaces; every panel and every tool of the
 * strip has one of the editor's own
 */
import { afterEach, describe, expect, it } from 'vitest'
import { EDITOR_PANELS } from '#editor/editor/actions'
import type { EditorClient } from '#editor/editor/EditorClient'
import { EditorKinds } from '#editor/editor/kinds'
import { render } from '@v12-engine/client/kit'
import { EDITOR_ICONS, Icon, iconOf, IconsContext } from '#editor/ui/icons.tsx'
import { stripOf } from '#editor/ui/ToolStrip.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function draw(name: string, own: Record<string, string> = {}): HTMLElement {
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(
		render(
			host,
			(props: { name: string }) => (
				<IconsContext.Provider value={() => own}>
					<Icon name={props.name} size={20} />
				</IconsContext.Provider>
			),
			{ name }
		)
	)
	return host
}

import { BRUSH_GROUPS } from '#editor/editor/toolNames'

describe('the editor’s icons', () => {
	it('are there for every panel, and for every tool of the strip', () => {
		for (const panel of EDITOR_PANELS) expect(EDITOR_ICONS[panel.icon], panel.id).toBeDefined()
		// (with a tool of a game's own, and a kind of thing of its own, which has a tool too)
		const kinds = new EditorKinds()
		kinds.add({ id: 'td.clearings', name: 'Clearing' })
		const strip = stripOf({ gameTools: [{ id: 'lanes', name: 'Lanes', make: () => ({}) }], kinds } as unknown as EditorClient)
		expect(strip.some((item) => item !== 'gap' && item.id === 'thing.td.clearings')).toBe(true)
		const icons = strip.flatMap((item) =>
			item === 'gap' ? [] : 'members' in item ? [item.icon, ...item.members.map((member) => member.icon)] : [item.icon]
		)
		for (const icon of icons) expect(EDITOR_ICONS[icon], icon).toBeDefined()
	})

	it('are there for every brush of the Terrain panel (none is a question mark), and for the grounds it makes', () => {
		for (const group of BRUSH_GROUPS) for (const { brush } of group.brushes) expect(EDITOR_ICONS[`brush.${brush}`], brush).toBeDefined()
		for (const name of ['ground.picture', 'ground.pattern', 'ground.mix']) expect(EDITOR_ICONS[name], name).toBeDefined()
	})

	it('are drawn by name, as a line drawing in the colour of the words around it', () => {
		const svg = draw('save').querySelector('svg')!
		expect(svg.getAttribute('width')).toBe('20')
		expect(svg.getAttribute('stroke')).toBe('currentColor')
	})

	it('are the game’s where it gave one of that name: the markup of an SVG, or the address of a picture', () => {
		const own = { save: '<svg viewBox="0 0 24 24" data-mine=""><path d="M0 0h24"/></svg>', 'td.road': '/games/td/road.png' }
		expect(iconOf('save', own)).toBe(own.save)
		expect(draw('save', own).querySelector('svg[data-mine]')).not.toBeNull()
		expect(draw('td.road', own).querySelector('img')?.getAttribute('src')).toBe('/games/td/road.png')
	})

	it('are a question mark for a name nobody knows, not nothing', () => {
		expect(iconOf('no-such-icon')).toBe(EDITOR_ICONS.unknown)
		expect(draw('no-such-icon').querySelector('svg')).not.toBeNull()
	})
})
