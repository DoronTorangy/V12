/**
 * The tech tree's search: words typed light the things they find, by name or id, a typo's nearest too, with the
 * letters that matched; the rest are dimmed, and nothing typed lights everything again
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createRegistry, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import type { PanelClient } from '#editor/editor/panels'
import { TechTreeDialog } from '#editor/ui/TechTree.tsx'

afterEach(() => document.body.replaceChildren())

const building = (id: string, name: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef =>
	({ id, name, kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 500 }, sight: 4, ...more }) as UnitTypeDef
const unit = (id: string, name: string, more: Partial<UnitTypeDef> = {}): UnitTypeDef =>
	({ id, name, kind: 'unit', radius: 0.4, stats: { health: 100, moveSpeed: 3 }, sight: 8, ...more }) as UnitTypeDef

const game: Rules = {
	id: 'tech',
	name: 'Tech',
	units: [
		building('hall', 'Town Hall', { trains: ['worker'] }),
		unit('worker', 'Worker', { builds: ['hall', 'barracks'] }),
		building('barracks', 'Barracks', { trains: ['footman', 'knight'] }),
		unit('footman', 'Footman'),
		unit('knight', 'Knight', { requires: ['smith'] }),
		building('smith', 'Blacksmith', { researches: ['swords'] })
	],
	resources: [{ id: 'gold', name: 'Gold' }],
	upgrades: [{ id: 'swords', name: 'Sharper Swords', cost: { gold: 100 }, researchTime: 30, effects: [] }]
}

describe('the tech tree’s search', () => {
	it('lights what the words find, by name, id or nearly, with the letters that matched, and dims the rest', () => {
		const shown: string[] = []
		const client = {
			changes: new EditorChanges(),
			registry: createRegistry(game),
			data: { show: (kind: string, id: string) => shown.push(`${kind}:${id}`) }
		} as unknown as PanelClient
		const host = document.createElement('div')
		document.body.append(host)
		render(
			host,
			() => (
				<OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>
					<TechTreeDialog client={client} open close={() => {}} />
				</OverlayPlaceContext.Provider>
			),
			{}
		)
		const input = document.querySelector<HTMLInputElement>('input[data-tech-find]')!
		expect(input).not.toBeNull()
		const type = (text: string) => {
			input.value = text
			input.dispatchEvent(new Event('input', { bubbles: true }))
		}
		const found = () => [...document.querySelectorAll('[data-tech-node][data-tech-found]')].map((node) => node.getAttribute('data-tech-node'))
		const dimmed = () => [...document.querySelectorAll('[data-tech-node]')].filter((node) => node.getAttribute('opacity') === '0.35').length
		expect(document.querySelectorAll('[data-tech-node]')).toHaveLength(7)
		expect(found()).toEqual([])
		expect(dimmed()).toBe(0)
		type('knight')
		expect(found()).toEqual(['knight'])
		expect(dimmed()).toBe(6)
		expect(document.querySelector('[data-tech-node="knight"] [data-tech-lit]')?.textContent).toBe('Knight')
		expect(document.querySelector('span[data-tech-found]')?.textContent).toBe('1 found')
		// by id, where the name is another word
		type('smith')
		expect(found()).toEqual(['smith'])
		// a typo
		type('barraks')
		expect(found()).toEqual(['barracks'])
		expect(document.querySelector('[data-tech-node="barracks"] [data-tech-lit]')).not.toBeNull()
		// the words typed, several things
		type('sw')
		expect(found().sort()).toEqual(['swords'])
		type('')
		expect(found()).toEqual([])
		expect(dimmed()).toBe(0)
	})
})
