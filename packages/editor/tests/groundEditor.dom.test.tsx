/**
 * The Ground editor on a ground made in code: the patterns it offers are the game's own before the client's, with a
 * slider for each parameter of the one picked, kept in the map's ground where it is not at its default
 */
import { Project } from '#editor/editor/project'
import type { PanelClient } from '#editor/editor/panels'
import type { MapTile } from '@v12-engine/engine'
import { EditorChanges } from '#editor/editor/changes'
import { afterEach, describe, expect, it } from 'vitest'
import { definePattern } from '@v12-engine/client/common'
import { GroundEditor } from '#editor/ui/GroundEditor.tsx'
import { render } from '@v12-engine/client/kit'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

async function until<T>(what: () => T | null | undefined | false): Promise<T> {
	for (let i = 0; i < 100; i++) {
		const found = what()
		if (found) return found
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
	throw new Error('never')
}

const stripes = definePattern({
	name: 'Stripes',
	params: { width: { name: 'Width', description: 'How wide a stripe is', min: 1, max: 16, step: 1, default: 4 } },
	shade:
		({ width }) =>
		(_u, v) =>
			0.8 + (Math.floor(v * width) % 2) * 0.3
})

/** As much of an editor as the Ground editor asks of it: one ground of the map's own, made in code, and the game's patterns */
function editor(pattern: NonNullable<MapTile['pattern']>) {
	const said = new EditorChanges()
	const tile: MapTile = { id: 'map-1', name: 'Mud', color: [0.4, 0.3, 0.2], pattern }
	const changes: Partial<MapTile>[] = []
	const client = {
		changes: said,
		view: {
			units: { looks: {} },
			ground: {
				patterns: { stripes }
			}
		},
		doc: { look: { ownTiles: [tile] } },
		map: { environment: { tiles: [tile] }, tileset: ['map-1'] },
		tiles: [{ index: 1, id: 'map-1', name: 'Mud', color: tile.color, own: true }],
		assets: { textureUrl: (path: string) => path, manifest: { textures: ['mud.png', 'mud_h.png'] } },
		pack: {},
		setGround: (_id: string, change: Partial<MapTile>) => {
			changes.push(change)
			Object.assign(tile, change)
			for (const [key, value] of Object.entries(change)) if (value === undefined) delete (tile as unknown as Record<string, unknown>)[key]
			said.mark('map')
		},
		// no project: nothing is written to the game's files
		project: new Project()
	} as unknown as PanelClient
	return { client, changes, tile }
}

function open(client: PanelClient): HTMLElement {
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <GroundEditor client={client} subject={{ kind: 'ground', id: 'map-1' }} onClose={() => undefined} />, {}))
	return host
}

describe('the Ground editor on a ground made in code', () => {
	it('offers the game’s patterns before the client’s, and a slider for each parameter of the one it is made of', async () => {
		const { client } = editor({ kind: 'stripes', params: { width: 8 } })
		open(client)
		const dialog = await until(() => document.querySelector<HTMLElement>('[role="dialog"]'))
		const picker = dialog.querySelector('[data-ground-knob="pattern"]')!
		// the picker is the kit's select: its chosen value is the pattern's name
		expect(picker.textContent).toContain('Stripes')
		const width = await until(() => dialog.querySelector<HTMLElement>('[data-ground-knob="param:width"]'))
		expect(width.textContent).toContain('Width')
		expect(width.getAttribute('data-tip')).toBe('How wide a stripe is')
		expect(width.querySelector('[role="slider"]')!.getAttribute('aria-valuenow')).toBe('8')
		expect(width.querySelector('[role="slider"]')!.getAttribute('aria-valuemax')).toBe('16')
		// the client's grass has its own sliders, and no width
		expect(dialog.querySelector('[data-ground-knob="param:patch"]')).toBeNull()
	})

	it('shows the client’s pattern’s parameters at their defaults, within their bounds', async () => {
		const { client } = editor({ kind: 'gravel' })
		open(client)
		const dialog = await until(() => document.querySelector<HTMLElement>('[role="dialog"]'))
		const seams = await until(() => dialog.querySelector<HTMLElement>('[data-ground-knob="param:seams"]'))
		const slider = seams.querySelector<HTMLElement>('[role="slider"]')!
		expect(slider.getAttribute('aria-valuenow')).toBe('0.7')
		expect(slider.getAttribute('aria-valuemin')).toBe('0')
		expect(slider.getAttribute('aria-valuemax')).toBe('1.5')
		expect(dialog.querySelector('[data-ground-knob="param:stone"] [role="slider"]')!.getAttribute('aria-valuenow')).toBe('40')
		// a pattern's sliders are the editor's own after them: strength, specks, fineness
		expect(dialog.querySelector('[data-ground-knob="strength"]')).not.toBeNull()
	})

	it('has its edge with another ground, as deep as it says (the client’s where it says none), and a height picture for a picture', async () => {
		const { client, tile } = editor({ kind: 'gravel' })
		open(client)
		const dialog = await until(() => document.querySelector<HTMLElement>('[role="dialog"]'))
		const edge = await until(() => dialog.querySelector<HTMLElement>('[data-ground-knob="blendDepth"]'))
		expect(edge.querySelector('[role="slider"]')!.getAttribute('aria-valuenow')).toBe('0.2')
		// made in code: its height is its pattern's, no picture of it to pick
		expect(dialog.querySelector('[data-ground-knob="height"]')).toBeNull()
		document.body.replaceChildren()
		Object.assign(tile, { pattern: undefined, texture: 'mud.png', blendDepth: 0.5, height: 'mud_h.png' })
		open(client)
		const again = await until(() => document.querySelector<HTMLElement>('[role="dialog"]'))
		expect(again.querySelector('[data-ground-knob="blendDepth"] [role="slider"]')!.getAttribute('aria-valuenow')).toBe('0.5')
		// the kit's searchable select: what is chosen is in its field
		expect(again.querySelector<HTMLInputElement>('[data-ground-knob="height"] input')!.value).toBe('mud_h.png')
	})
})
