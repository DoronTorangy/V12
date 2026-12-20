/**
 * The Ground editor's Layers: a row for each layer of a ground of the map's own, with what it is made of, its blend,
 * where it is laid and its sliders; and its buttons, which are the editor's methods
 */
import { Project } from '#editor/editor/project'
import type { PanelClient } from '#editor/editor/panels'
import { EditorChanges } from '#editor/editor/changes'
import { type MapTile, Rng } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import { GroundLayers } from '#editor/ui/GroundLayers.tsx'
import { render } from '@v12-engine/client/kit'
import type { MapGroundLayer } from '@v12-engine/client'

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

function editor(layers: MapGroundLayer[]) {
	const changes = new EditorChanges()
	const tile: MapTile = { id: 'map-1', name: 'Rock', color: [0.5, 0.5, 0.5], pattern: { kind: 'rock' }, layers }
	const did: unknown[][] = []
	const touch = () => changes.mark('map')
	const client = {
		changes,
		view: {
			units: { looks: {} }
		},
		assets: { folder: undefined },
		doc: { look: { ownTiles: [tile] }, rng: new Rng(1) },
		addGroundLayer: (...args: unknown[]) => {
			did.push(['add', ...args])
			tile.layers = [...(tile.layers ?? []), { pattern: { kind: 'moss', color: [0.3, 0.45, 0.2] } }]
			touch()
		},
		setGroundLayer: (...args: unknown[]) => void did.push(['set', ...args]),
		removeGroundLayer: (...args: unknown[]) => void did.push(['remove', ...args]),
		moveGroundLayer: (...args: unknown[]) => void did.push(['move', ...args]),
		// no project: nothing is written to the game's files
		project: new Project()
	} as unknown as PanelClient
	return { client, did }
}

function open(client: PanelClient): HTMLElement {
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <GroundLayers client={client} id='map-1' />, {}))
	return host
}

describe('the Ground editor’s layers', () => {
	it('are a row each, with what it is made of, its blend and where it is laid, and the sliders of its mask', async () => {
		const { client } = editor([
			{ pattern: { kind: 'moss', color: [0.3, 0.45, 0.2] }, mask: { kind: 'patches', balance: 0.35 } },
			{ texture: 'ground/mud.png', blend: 'multiply', amount: 0.5, mask: { kind: 'shade', from: 0, to: 0.4 } }
		])
		const host = open(client)
		const rows = await until(() => (host.querySelectorAll('[data-ground-layer]').length === 2 ? host.querySelectorAll('[data-ground-layer]') : null))
		expect(rows[0].textContent).toContain('Moss')
		expect(rows[0].textContent).toContain('In patches')
		expect(rows[0].textContent).toContain('Of the ground')
		expect(rows[1].textContent).toContain('Multiply')
		expect(rows[1].textContent).toContain('By lightness')
		expect(rows[1].querySelector('[data-layer-knob="amount"] [role="slider"]')!.getAttribute('aria-valuenow')).toBe('0.5')
		// the first cannot go up, the last cannot go down
		const buttons = (row: Element) =>
			[...row.querySelectorAll('button')].filter((button) => ['Up', 'Down', 'Take it away'].includes(button.getAttribute('aria-label')!))
		expect(buttons(rows[0])[0].hasAttribute('disabled')).toBe(true)
		expect(buttons(rows[1])[1].hasAttribute('disabled')).toBe(true)
	})

	it('move, go and come as the editor’s methods do', async () => {
		const { client, did } = editor([{ pattern: { kind: 'moss', color: [0.3, 0.45, 0.2] } }, { pattern: { kind: 'gravel', color: [0.5, 0.5, 0.5] } }])
		const host = open(client)
		const rows = await until(() => (host.querySelectorAll('[data-ground-layer]').length === 2 ? host.querySelectorAll('[data-ground-layer]') : null))
		const press = (row: Element, label: string) =>
			[...row.querySelectorAll('button')].find((button) => (button.getAttribute('aria-label') ?? button.textContent!.trim()) === label)!.click()
		press(rows[1], 'Up')
		press(rows[0], 'Take it away')
		press(rows[0], 'Another')
		;(host.querySelector('[data-add-layer]') as HTMLButtonElement).click()
		expect(did.slice(0, 2)).toEqual([
			['move', 'map-1', 1, 0],
			['remove', 'map-1', 0]
		])
		expect(did[2]).toMatchObject(['set', 'map-1', 0, { pattern: { kind: 'moss', seed: expect.any(Number) } }])
		expect(did[3]).toEqual(['add', 'map-1'])
		await until(() => host.querySelectorAll('[data-ground-layer]').length === 3)
	})
})
