/**
 * The Look panel's Sky and mist as settings (S1, X6): each control a `SettingDef` drawn by its kind, read from the
 * map's look and written as a step; shown only while it applies; and the rows of mist in places, with the area tool
 * and a region to lay mist over
 */
import type { PanelClient } from '#editor/editor/panels'
import type { MapEnvironment, MapRegion } from '@v12-engine/engine'
import { EditorChanges } from '#editor/editor/changes'
import { afterEach, describe, expect, it } from 'vitest'
import { areaSettings, LOOK_SETTINGS, LookStore, lookSettingWords } from '#editor/editor/lookSettings'
import { MapEditor } from '#editor/editor/MapEditor'
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { SkyAndMistSection } from '#editor/ui/SkyAndMist.tsx'
import { WeatherSection } from '#editor/ui/WeatherSection.tsx'
import { render } from '@v12-engine/client/kit'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const game: Rules = { id: 'misty', name: 'Misty', units: [], abilities: [] }

/** As much of an editor as the section asks of it: a map's editor, what tool is picked, and that it changed */
function editor(environment?: MapEnvironment, regions: MapRegion[] = []) {
	const map = createMap({ width: 32, depth: 32 })
	if (environment) map.environment = environment
	map.regions = regions
	const mapEditor = new MapEditor(map, createRegistry(game))
	const changes = new EditorChanges()
	const did: string[] = []
	const client = {
		changes,
		map,
		doc: mapEditor,
		tool: { picked: { kind: 'select' } as { kind: string }, area: null as number | null },
		options: { view: {} },
		assets: { ready: Promise.resolve(), soundNames: () => ['rain'] },
		edit: (change: (editor: MapEditor) => void) => {
			change(mapEditor)
			changes.mark('map')
		},
		setTool: (tool: unknown) => {
			client.tool.picked = tool as { kind: string }
			did.push(`tool ${JSON.stringify(tool)}`)
			changes.mark('map')
		},
		selection: {
			pick: (target: Record<string, number> | null) => {
				client.tool.area = target && Object.values(target)[0]
				did.push(`pick ${JSON.stringify(target)}`)
			}
		},
		framing: { focusOn: (point: { x: number; z: number }) => did.push(`look ${point.x},${point.z}`) }
	}
	return { client: client as unknown as PanelClient, map, did }
}

function open(client: PanelClient): HTMLElement {
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <SkyAndMistSection client={client} />, {}))
	return host
}

const setting = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`[data-setting="${id}"]`)
const slider = (host: HTMLElement, id: string) => setting(host, id)?.querySelector('[role="slider"]')?.getAttribute('aria-valuenow')

describe('the Look panel’s Sky and mist', () => {
	it('is settings, each with its name, hint and bounds in one place, listed for the search by their words', () => {
		const ground = LOOK_SETTINGS.find((setting) => setting.def.id === 'groundMist')!
		expect(ground.def.kind).toBe('toggle')
		expect(ground.fold).toBe('Sky and mist')
		const density = LOOK_SETTINGS.find((setting) => setting.def.id === 'groundMistDensity')!.def
		expect(density.kind === 'number' && [density.min, density.max, density.step]).toEqual([0.05, 1, 0.05])
		expect(lookSettingWords('Sky and mist')).toContain('ground mist')
		expect(lookSettingWords('Sky and mist')).toContain('thickness')
		// an area's settings are the same shape, by its kind and id
		expect(areaSettings('mistAreas', 2).map((setting) => setting.def.id)).toContain('mistAreas.2.density')
	})

	it('shows what applies: the ground mist’s sliders once there is one, read from the map, written as a step', async () => {
		const { client, map } = editor({ sky: [0.1, 0.2, 0.3] })
		const host = open(client)
		expect(setting(host, 'sky')).not.toBeNull()
		expect(setting(host, 'groundMist')).not.toBeNull()
		expect(setting(host, 'groundMistDensity')).toBeNull()
		expect(setting(host, 'cloudCover')).toBeNull()
		// the store is what the rows read and write
		const store = new LookStore(client, () => map.environment ?? {})
		expect(store.get('sky')).toBe('#1a334d')
		expect(store.get('groundMist')).toBe(false)
		store.set('groundMist', true)
		expect(map.environment?.mist?.ground).toEqual({ base: 0, top: 3, density: 0.5 })
		await Promise.resolve()
		expect(slider(host, 'groundMistDensity')).toBe('0.5')
		expect(slider(host, 'groundMistTop')).toBe('3')
		store.set('groundMistDensity', 0.8)
		store.set('groundMistColor', '#ff0000')
		expect(map.environment?.mist?.ground).toEqual({ base: 0, top: 3, density: 0.8, color: [1, 0, 0] })
		// a value is made to fit: the thickness stays within its bounds
		store.set('groundMistDensity', 7)
		expect(map.environment?.mist?.ground?.density).toBe(1)
		expect(client.doc.canUndo).toBe(true)
		client.doc.undo()
		expect(map.environment?.mist?.ground?.density).toBe(0.8)
		store.set('groundMist', false)
		expect(map.environment?.mist).toBeUndefined()
		// the mist by distance is still its own: a toggle with sliders of its own
		store.set('fog', true)
		expect(map.environment?.fog).toEqual({ start: 60, end: 160 })
		store.set('fogStart', 20)
		expect(map.environment?.fog).toEqual({ start: 20, end: 160 })
	})

	it('has a row for each area of mist with its settings, picks the area tool to draw one, and lays one over a region', async () => {
		const swamp: MapRegion = { id: 1, name: 'swamp', shape: { kind: 'circle', x: 10, z: 10, radius: 4 } }
		const { client, map, did } = editor(
			{ mist: { areas: [{ id: 1, shape: { kind: 'rect', x: 8, z: 8, width: 6, depth: 4 }, density: 0.5, drift: { x: 1, z: 0 } }] } },
			[swamp]
		)
		const host = open(client)
		const rows = host.querySelectorAll('[data-mist-area]')
		expect(rows).toHaveLength(1)
		expect(rows[0].textContent).toContain('A rectangle 6 by 4 at 8, 8')
		expect(slider(host, 'mistAreas.1.density')).toBe('0.5')
		expect(slider(host, 'mistAreas.1.driftX')).toBe('1')
		// drawing picks the area tool for mist, in the shape asked
		host.querySelector<HTMLButtonElement>('[data-mist-draw="circle"]')!.click()
		expect(did.at(-1)).toBe('tool {"kind":"area","shape":"circle","for":"mist"}')
		// a look at an area picks it with the tool
		rows[0].querySelector<HTMLButtonElement>('button[data-tip^="Look at it"]')!.click()
		expect(did.slice(-3)).toEqual(['look 8,8', 'tool {"kind":"area","shape":"rect","for":"mist"}', 'pick {"mistArea":1}'])
		// a change to an area keeps its row and its sliders in the page (the panel would lose its scroll otherwise)
		const rowBefore = host.querySelector('[data-mist-area="0"]')
		const sliderBefore = setting(host, 'mistAreas.1.density')
		new LookStore(client, () => map.environment ?? {}).set('mistAreas.1.density', 0.7)
		await Promise.resolve()
		expect(host.querySelector('[data-mist-area="0"]')).toBe(rowBefore)
		expect(setting(host, 'mistAreas.1.density')).toBe(sliderBefore)
		expect(slider(host, 'mistAreas.1.density')).toBe('0.7')
		// over a region: by its name
		client.edit((editor) => editor.look.add('mistAreas', { shape: { region: 'swamp' }, density: 0.5 }))
		await Promise.resolve()
		const added = host.querySelectorAll('[data-mist-area]')
		expect(added).toHaveLength(2)
		expect(added[1].textContent).toContain('Over the region swamp')
		expect(slider(host, 'mistAreas.2.density')).toBe('0.5')
		// a drift turned on gets its sliders
		expect(setting(host, 'mistAreas.2.driftX')).toBeNull()
		new LookStore(client, () => map.environment ?? {}).set('mistAreas.2.drift', true)
		await Promise.resolve()
		expect(setting(host, 'mistAreas.2.driftX')).not.toBeNull()
		expect(map.environment?.mist?.areas?.[1].drift).toEqual({ x: 0.5, z: 0.2 })
		// taken away
		// (the rows are made anew as the map's look changes: the editor keeps a copy of what it is given)
		host.querySelector<HTMLButtonElement>('[data-mist-area="0"] button[data-tip="Take it away"]')!.click()
		expect(map.environment?.mist?.areas?.map((area) => area.shape)).toEqual([{ region: 'swamp' }])
		await Promise.resolve()
		expect(host.querySelectorAll('[data-mist-area]')).toHaveLength(1)
	})

	it('has the weather’s places as mist has its areas: a row each, the area tool for weather', async () => {
		const swamp: MapRegion = { id: 1, name: 'swamp', shape: { kind: 'circle', x: 10, z: 10, radius: 4 } }
		const { client, map, did } = editor({ weather: { kind: 'rain', amount: 1, areas: [{ id: 1, shape: { region: 'swamp' }, amount: 0.5 }] } }, [
			swamp
		])
		const host = document.createElement('div')
		document.body.append(host)
		undo.push(render(host, () => <WeatherSection client={client} />, {}))
		await Promise.resolve()
		const rows = host.querySelectorAll('[data-weather-area]')
		expect(rows).toHaveLength(1)
		expect(rows[0].textContent).toContain('Over the region swamp')
		expect(slider(host, 'weatherAreas.1.amount')).toBe('0.5')
		host.querySelector<HTMLButtonElement>('[data-weather-draw="rect"]')!.click()
		expect(did.at(-1)).toBe('tool {"kind":"area","shape":"rect","for":"weather"}')
		// another kind falls where this one did
		host.querySelector<HTMLButtonElement>('[data-weather="snow"]')!.click()
		expect(map.environment?.weather).toEqual({ kind: 'snow', amount: 1, areas: [{ id: 1, shape: { region: 'swamp' }, amount: 0.5 }] })
	})
})
