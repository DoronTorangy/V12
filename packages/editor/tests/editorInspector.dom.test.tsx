/**
 * A section of the Inspector of a game's own, drawn each of its ways (S33d): by the lines and the buttons it declares,
 * by a component (which follows what is selected), and into an element of its own
 */
import { EditorChanges } from '#editor/editor/changes'
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { Actions } from '@v12-engine/client'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { EditorSelected, InspectorSectionDef } from '#editor/editor/inspector'
import { GameSection } from '#editor/ui/Inspector.tsx'
import { render } from '@v12-engine/client/kit'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const road = (points: number): EditorSelected => ({
	objects: [],
	camps: [],
	regions: [],
	points: [],
	paths: [{ id: 1, name: 'road', width: 3, points: Array.from({ length: points }, (_, x) => ({ x, z: 0 })) }],
	doodads: [],
	lights: [],
	effects: [],
	decals: []
})

/** As much of an editor as a section asks of it: its actions, and something that says it changed */
function editor() {
	const did: string[] = []
	const changes = new EditorChanges()
	const keys = new Actions<EditorClient>([
		{
			id: 'td.road.look',
			label: 'Look at where the road starts',
			group: 'The tower defense',
			default: ['Shift+KeyR'],
			run: () => void did.push('look')
		}
	])
	const client = { changes, keys } as unknown as EditorClient
	keys.context = client
	return { client, did }
}

function draw(section: InspectorSectionDef, selected: () => EditorSelected, client: EditorClient): HTMLElement {
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <GameSection client={client} section={section} selected={selected()} />, {}))
	return host
}

describe('a section of the Inspector of a game’s own', () => {
	it('is the lines and the buttons it declares, under its heading: a button does an action of the editor’s, and says its key', () => {
		const { client, did } = editor()
		const host = draw(
			{
				id: 'td.road',
				title: (selected) => `The road, ${selected.paths[0].width} wide`,
				rows: (selected) => [{ label: 'Points', value: String(selected.paths[0].points.length), hint: 'Where it turns' }],
				actions: ['td.road.look']
			},
			() => road(4),
			client
		)
		const section = host.querySelector('[data-inspector-section="td.road"]')!
		expect(section.querySelector('h3')?.textContent).toBe('The road, 3 wide')
		expect(section.textContent).toContain('Points4')
		expect(section.querySelector('[data-tip="Where it turns"]')).not.toBeNull()
		const button = section.querySelector('button')!
		expect(button.textContent).toBe('Look at where the road starts')
		expect(button.dataset.tipKey).toBe('Shift + R')
		button.click()
		expect(did).toEqual(['look'])
	})

	it('is a component of the game’s, which follows what is selected', () => {
		const { client } = editor()
		const [points, setPoints] = createSignal(2)
		const host = draw(
			{ id: 'td.road', component: (props) => <p data-mine>{props.selected.paths[0].points.length} points</p> },
			() => road(points()),
			client
		)
		expect(host.querySelector('[data-inspector-section="td.road"] [data-mine]')?.textContent).toBe('2 points')
		setPoints(5)
		expect(host.querySelector('[data-mine]')?.textContent).toBe('5 points')
	})

	it('is an element the game draws into, taken away with the section; it wins over a component', () => {
		const { client } = editor()
		const gone: string[] = []
		const host = draw(
			{
				id: 'td.road',
				component: () => <p data-component />,
				mount: (element, { selected, client: given }) => {
					element.textContent = `${selected.paths[0].name}, ${given === client ? 'the editor' : 'another'}`
					return () => gone.push('gone')
				}
			},
			() => road(2),
			client
		)
		expect(host.querySelector('[data-inspector-section="td.road"]')?.textContent).toBe('road, the editor')
		expect(host.querySelector('[data-component]')).toBeNull()
		undo.pop()!()
		expect(gone).toEqual(['gone'])
	})
})
