/** The Terrain panel's Rules fold (MF6): bands, Apply and Keep live are the editor's methods */
import type { PanelClient } from '#editor/editor/panels'
import { EditorChanges } from '#editor/editor/changes'
import type { TerrainRules } from '#editor/editor/map/terrainRules'
import { afterEach, describe, expect, it } from 'vitest'
import { TerrainRulesFold } from '#editor/ui/TerrainRulesFold.tsx'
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

function editor(start: TerrainRules) {
	const changes = new EditorChanges()
	let rules = start
	const did: string[] = []
	const client = {
		changes,
		tiles: [
			{ index: 1, id: 'grass', name: 'Grass' },
			{ index: 2, id: 'rock', name: 'Rock' }
		],
		terrainRules: () => rules,
		setTerrainRules: (next: TerrainRules) => {
			rules = next
			did.push(`set ${JSON.stringify(next)}`)
			changes.mark('map')
		},
		applyTerrainRules: () => {
			did.push('apply')
			return 0
		}
	} as unknown as PanelClient
	return { client, did }
}

function open(client: PanelClient): HTMLElement {
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <TerrainRulesFold client={client} />, {}))
	return host
}

describe('the Terrain panel’s Rules fold', () => {
	it('lists the bands, adds one, applies, and keeps live', async () => {
		const { client, did } = editor({ bands: [{ tile: 'rock', slopeFrom: 30 }] })
		const host = open(client)
		host.querySelector<HTMLElement>('[data-fold=Rules] button')!.click()
		await until(() => host.querySelector('[data-terrain-band="0"]'))
		expect(host.querySelectorAll('[data-terrain-band]').length).toBe(1)

		host.querySelector<HTMLElement>('[data-terrain-add-band]')!.click()
		await until(() => host.querySelector('[data-terrain-band="1"]'))
		expect(did.at(-1)).toBe('set {"bands":[{"tile":"rock","slopeFrom":30},{"tile":"grass"}]}')

		host.querySelector<HTMLElement>('[data-terrain-apply]')!.click()
		expect(did.at(-1)).toBe('apply')

		const live = await until(() =>
			host.querySelector<HTMLElement>('[data-fold=Rules] [role=checkbox], [data-fold=Rules] input[type=checkbox], [data-fold=Rules] [role=switch]')
		)
		live.click()
		await until(() => did.at(-1)?.includes('"live":true'))
	})
})
