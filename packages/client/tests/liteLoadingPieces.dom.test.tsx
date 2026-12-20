/**
 * The rest of the lite twin of `loadingAhead.dom.test.tsx` (the rest: `liteLoadingAhead.dom.test.ts`): what the lite
 * client's `preload` tells and fetches with (the client's own `preloadCounter` and `preloadTextures`, which
 * `LiteGameClient.preload` counts and fetches pictures by): the kinds of file added up, each kind's count with the
 * whole; the pictures named fetched and decoded once each, one that fails counted. And the loading screen in pieces a
 * game composes (`LoadingScreen`, `LoadingPicture`, `LoadingText`, `LoadingMeter`), the page's, drawn over either
 * renderer.
 *
 * Obsolete on lite: the decoders' files warmed (`warmDecoders`, `useDecoders`: Draco, meshopt, KTX2, zstd), Babylon's
 * loader's; lite's readers need none, refusing a file that does by name.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { preloadCounter, preloadTextures } from '#client/client/preloadFiles'
import { LoadingMeter, LoadingPicture, LoadingScreen, LoadingText, type LoadProgress } from '#client/ui/GameMount.tsx'
import { render } from '#client/ui/kit/index'

afterEach(() => {
	document.body.replaceChildren()
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
})
const settled = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))

describe('what preload tells, on lite (loadingAhead.dom.test.tsx)', () => {
	it('adds the kinds of file up, and tells each kind’s count with the whole', () => {
		const told: unknown[] = []
		const count = preloadCounter((progress) => told.push([progress.done, progress.total, progress.parts.sounds.done]))
		count('models')(0, 2)
		count('sounds')(0, 3)
		count('sounds')(2, 3)
		count('models')(1, 2)
		expect(told).toEqual([
			[0, 2, 0],
			[0, 5, 0],
			[2, 5, 2],
			[3, 5, 2]
		])
	})

	it('fetches and decodes the pictures named, once each, counting one that fails', async () => {
		const made: string[] = []
		class FakeImage {
			decoding = ''
			url = ''
			set src(url: string) {
				made.push(url)
				this.url = url
			}
			decode() {
				return this.url.includes('broken') ? Promise.reject(new Error('bad picture')) : Promise.resolve()
			}
		}
		vi.stubGlobal('Image', FakeImage)
		const counts: [number, number][] = []
		const failed: string[] = []
		await preloadTextures(
			['a.png', 'broken.png', 'a.png', 'b.png'],
			(done, total) => counts.push([done, total]),
			(url) => failed.push(url)
		)
		expect(made.sort()).toEqual(['a.png', 'b.png', 'broken.png'])
		expect(counts[0]).toEqual([0, 3])
		expect(counts.at(-1)).toEqual([3, 3])
		expect(failed).toEqual(['broken.png'])
	})
})

describe('the loading screen, in pieces (loadingAhead.dom.test.tsx)', () => {
	const look = { text: 'Waking the Moot', picture: '/splash.png' }
	function mount(component: () => unknown) {
		const target = document.createElement('div')
		document.body.append(target)
		render(target, component as never, {})
		return target
	}

	it('draws the picture, the words and the meter of the look, the meter once there is something to count', async () => {
		const [progress, setProgress] = createSignal<LoadProgress>({ done: 0, total: 0 })
		const target = mount(() => <LoadingScreen name='Moot' look={look} progress={progress} />)
		expect(target.querySelector('[data-loading-picture]')!.getAttribute('src')).toBe('/splash.png')
		expect(target.querySelector('[data-loading-text]')!.textContent).toBe('Waking the Moot')
		expect(target.querySelector('[data-loading-meter]')).toBeNull()
		setProgress({ done: 2, total: 4 })
		await settled()
		expect(target.querySelector('[data-loading-meter]')).not.toBeNull()
		expect(target.textContent).toContain('2')
		expect(target.textContent).toContain('4')
	})

	it('is composed by a game from the pieces, with its own between, and shows no picture where the look says none', () => {
		const progress = () => ({ done: 1, total: 2 })
		const target = mount(() => (
			<div data-own>
				<LoadingPicture look={{}} />
				<LoadingText name='Moot' />
				<b data-tip>Tip: hold shift</b>
				<LoadingMeter progress={progress} />
			</div>
		))
		expect(target.querySelector('[data-loading-picture]')).toBeNull()
		expect(target.querySelector('[data-loading-text]')!.textContent).toContain('Moot')
		expect(target.querySelector('[data-tip]')).not.toBeNull()
		expect(target.querySelector('[data-loading-meter]')).not.toBeNull()
	})
})
