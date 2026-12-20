/**
 * The performance list's First seen (the 📊 window's, the editor's Metrics): each frame over the budget, the latest
 * first, with what was compiled and built in it, the longest first and the rest added up, and how much was made so
 * far and by a warm-up
 */
import { render } from 'solid-js/web'
import { describe, expect, it } from 'vitest'
import type { FirstSeenEvent, FirstSeenSample } from '#client/client/debug/FirstSeen'
import type { PerfSample } from '#client/client/debug/PerfStats'
import { PerfList } from '#client/ui/debug/PerfList.tsx'

const event = (kind: FirstSeenEvent['kind'], name: string, ms: number, more: Partial<FirstSeenEvent> = {}): FirstSeenEvent => ({
	kind,
	name,
	cause: 'frame',
	ms,
	first: true,
	frame: 10,
	at: performance.now(),
	...more
})

/** A sample with nothing in it but the first-seen report */
function sample(firstSeen?: FirstSeenSample): PerfSample {
	return {
		renderer: 'webgl',
		gpu: '',
		fps: 60,
		frameTime: 16.7,
		cpuTime: 5,
		simulationTime: 1,
		clientTime: 2,
		sceneTime: 2,
		slowFrames: 0,
		slowestFrame: 16,
		drawCalls: 10,
		activeMeshes: 1,
		meshes: 1,
		vertices: 1,
		activeTriangles: 1,
		textures: 1,
		materials: 1,
		particles: 0,
		clips: 0,
		animations: 0,
		entities: 0,
		phases: [],
		hitches: [],
		...(firstSeen && { firstSeen })
	}
}

describe('First seen in the performance list', () => {
	it('lists each frame over the budget with what was made in it, the longest first, the rest added up', () => {
		const element = document.createElement('div')
		const causes = [
			event('model', 'knight.glb', 12, { unit: 'footman', cause: 'close-up' }),
			event('shader', 'default', 6, { material: 'knight', unit: 'footman', cause: 'close-up', mesh: 'Knight_Body', readyMs: 30 }),
			event('shader', 'shadowMap', 1),
			event('shader', 'glowMapGeneration', 0.5),
			event('shader', 'depth', 0.25),
			event('shader', 'pass', 0.25)
		]
		const dispose = render(
			() => (
				<PerfList
					sample={sample({
						overMs: 25,
						hitches: [
							{ frame: 9, frameMs: 31, at: performance.now(), causes: [], causeMs: 0 },
							{ frame: 10, frameMs: 48, at: performance.now(), causes, causeMs: 20 }
						],
						shaders: { count: 12, ms: 60, warm: 9 },
						models: { count: 4, ms: 40, warm: 3 }
					})}
				/>
			),
			element
		)
		const list = element.querySelector('[data-perf-first-seen]')!
		expect(list.querySelector('dt')?.textContent).toBe('First seen')
		expect(list.querySelector('dd')?.textContent).toBe('2 over 25 ms')
		const frames = [...list.querySelectorAll('[data-first-seen-hitch]')]
		// the latest first
		expect(frames.map((each) => [each.textContent, each.nextElementSibling?.textContent?.split(',')[0]])).toEqual([
			['6 made', '48 ms'],
			['nothing made', '31 ms']
		])
		const shown = [...list.querySelectorAll('[data-first-seen-cause]')].map((each) => each.textContent)
		expect(shown).toEqual([
			'model knight.glb, footman: close-up',
			'shader default (knight), footman: close-up',
			'shader shadowMap: frame',
			'shader glowMapGeneration: frame'
		])
		expect(list.querySelector('[data-first-seen-cause="shader"]')?.getAttribute('data-tip')).toBe('mesh Knight_Body, compiled in 30 ms')
		expect(list.textContent).toContain('and 2 more')
		expect(list.textContent).toContain('12 shaders (9 warm), 4 models (3 warm)')
		dispose()
	})

	it('says none where no frame went over, and shows nothing where the sample has no report', () => {
		const element = document.createElement('div')
		const dispose = render(
			() => <PerfList sample={sample({ overMs: 25, hitches: [], shaders: { count: 0, ms: 0, warm: 0 }, models: { count: 0, ms: 0, warm: 0 } })} />,
			element
		)
		expect(element.querySelector('[data-perf-first-seen] dd')?.textContent).toBe('none')
		dispose()
		const other = document.createElement('div')
		const gone = render(() => <PerfList sample={sample()} />, other)
		expect(other.querySelector('[data-perf-first-seen]')).toBeNull()
		gone()
	})
})
