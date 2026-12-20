/**
 * A cinematic's own interface (cinematic plan C4): an element or a component put up on the screen or pinned in the
 * world to a unit by its name, handed the cut and its props, taken away by itself, at a skip, or by the ui lane's clip
 * ending or a seek past it; Babylon GUI controls added through the cut disposed when it is over; keys heard by
 * `cut.input.on` until it is over
 */
import { fake } from '#client/api/testing'
import { describe, expect, it, vi } from 'vitest'
import { Cut, type Stage, nullCinematicStage, TITLE_CARD } from '#client/client/cinematic'
import { registerTitleLook, titleLooks } from '#client/client/cinematics/titleCard'
import { uiLane } from '#client/client/cinematics/lanes/ui'
import type { CutUiProps } from '#client/client/cinematics/cutUi'
import { readCinematic } from '#client/client/cinematics/def'
import type { CutInput } from '#client/client/cinematics/waits'

/** A stage whose interface is written down: what is mounted where, what is pinned to what */
function staged() {
	const mounted: { element: HTMLElement; layer: string }[] = []
	const pinned: { element: HTMLElement; at: unknown }[] = []
	const inputs = new Set<(input: CutInput) => void>()
	const added: { dispose: () => void; disposed: boolean }[] = []
	const stage = fake<Stage>({
		...nullCinematicStage(),
		camera: { pose: () => ({ x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }), setPose: () => {}, shake: () => {} },
		where: () => ({ x: 1, z: 1 }),
		named: (name: string) => (name === 'hero' ? 7 : undefined),
		playClip: () => false,
		onInput: (listener: (input: CutInput) => void) => (inputs.add(listener), () => inputs.delete(listener)),
		ui: {
			mount: (element: HTMLElement, layer: string) => {
				const entry = { element, layer }
				mounted.push(entry)
				document.body.append(element)
				return () => mounted.splice(mounted.indexOf(entry), 1)
			},
			pin: (element: HTMLElement, at: unknown) => {
				const entry = { element, at }
				pinned.push(entry)
				return () => pinned.splice(pinned.indexOf(entry), 1)
			}
		}
	})
	const cut = new Cut(stage)
	const frames = (seconds: number) => {
		for (let t = 0; t < seconds - 1e-9; t += 1 / 60) cut.frame(1 / 60)
	}
	return { cut, mounted, pinned, inputs, added, frames }
}

describe('cut.ui', () => {
	it('puts up an element and a component, pins one to a unit by its name, and takes everything away at a skip', () => {
		const { cut, mounted, pinned } = staged()
		const card = document.createElement('h1')
		card.textContent = 'Chapter One'
		cut.ui.mount(card)
		cut.ui.mount({ component: (props: CutUiProps) => <p data-title>{String(props.props.title)}</p> }, { layer: 'hud' }, { title: 'The Giant' })
		cut.ui.pin(document.createElement('span'), 'hero', { height: 2 })
		expect(mounted.map((each) => each.layer)).toEqual(['screen', 'hud'])
		expect(mounted[1].element.querySelector('[data-title]')?.textContent).toBe('The Giant')
		expect(pinned[0].at).toEqual({ entity: 7, height: 2 })
		expect(cut.ui.count).toBe(3)
		cut.skip()
		expect(mounted).toEqual([])
		expect(pinned).toEqual([])
		expect(document.querySelector('[data-title]')).toBeNull()
	})

	it('a component takes itself away; a mount of the game’s is taken apart', () => {
		const { cut, mounted } = staged()
		let given: CutUiProps | undefined
		cut.ui.mount({ component: (props: CutUiProps) => ((given = props), (<b>hi</b>)) })
		given!.remove()
		expect(mounted).toEqual([])
		const apart = vi.fn()
		cut.ui.mount({ mount: (element) => ((element.textContent = 'drawn'), apart) })
		expect(mounted[0].element.textContent).toBe('drawn')
		cut.skip()
		expect(apart).toHaveBeenCalled()
	})

	it('the ui lane puts up a part of the entry’s for its stretch, and a seek past it takes it away', () => {
		const { cut, mounted, pinned, frames } = staged()
		cut.uiParts.set('title', { component: (props: CutUiProps) => <em>{String(props.props.text)}</em> })
		cut.uiParts.set('marker', document.createElement('i'))
		const def = readCinematic({
			id: 'ui',
			lanes: [
				{
					id: 'ui',
					kind: 'ui',
					items: [
						{ at: 0.5, for: 1, ui: 'title', props: { text: 'Chapter One' } },
						{ at: 0.5, for: 3, ui: 'marker', on: 'hero' }
					]
				}
			],
			length: 4
		})
		void cut.play(def).catch(() => {})
		frames(0.6)
		expect(mounted[0].element.textContent).toBe('Chapter One')
		expect(pinned[0].at).toEqual({ entity: 7 })
		frames(1)
		expect(mounted).toEqual([])
		cut.seek(3.8)
		expect(pinned).toEqual([])
	})
})

describe('cut.input', () => {
	it('hears keys until the cinematic is over, and waits for one', async () => {
		const { cut, inputs } = staged()
		const heard: string[] = []
		cut.input.on((input) => input.kind === 'key' && heard.push(input.code))
		const waited = cut.input.key('KeyE')
		for (const listener of [...inputs]) listener({ kind: 'key', code: 'KeyE', key: 'e' })
		await waited
		expect(heard).toEqual(['KeyE'])
		cut.skip()
		expect(inputs.size).toBe(0)
	})
})

describe('the client’s title card (campaign plan CI3)', () => {
	it('is the ui lane’s part title in every cut: its title, words and look, faded in and out on the cut’s clock', () => {
		const { cut, mounted, frames } = staged()
		const def = readCinematic({
			id: 'card',
			lanes: [
				{ id: 'ui', kind: 'ui', items: [{ at: 0, for: 3, ui: 'title', title: 'The Long Road', subtitle: 'Chapter one', style: 'chapter', out: 1 }] }
			],
			length: 4
		})
		void cut.play(def).catch(() => {})
		frames(0.05)
		const card = mounted[0].element.querySelector<HTMLElement>('[data-title-card]')!
		expect(card.dataset.titleCard).toBe('chapter')
		expect(card.querySelector('[data-title-card-title]')?.textContent).toBe('The Long Road')
		expect(card.querySelector('[data-title-card-subtitle]')?.textContent).toBe('Chapter one')
		// in over half a second, whole until a second before its three are up, then out
		expect(Number(card.style.opacity)).toBeLessThan(0.2)
		frames(0.6)
		expect(card.style.opacity).toBe('1')
		// at 1.85, whole; at 2.45, half way out
		frames(1.2)
		expect(card.style.opacity).toBe('1')
		frames(0.6)
		expect(Number(card.style.opacity)).toBeLessThan(0.9)
		expect(Number(card.style.opacity)).toBeGreaterThan(0.1)
		// paused, it holds where it is
		const now = card.style.opacity
		cut.clock.pause()
		frames(0.3)
		expect(card.style.opacity).toBe(now)
	})

	it('has looks of its own and a game’s, and the entry’s part of the name takes its place', () => {
		registerTitleLook('scroll', { place: 'place-content-start', title: 'text-[20px]', subtitle: 'text-[12px]' })
		expect(titleLooks()).toEqual(expect.arrayContaining(['title', 'chapter', 'lower-third', 'scroll']))
		const { cut } = staged()
		expect(cut.uiParts.get('title')).toBe(TITLE_CARD)
		const own = document.createElement('div')
		cut.uiParts.set('title', own)
		expect(cut.uiParts.get('title')).toBe(own)
		// the lane offers its fields where the part is the title
		const fields = uiLane.editor!.fields!.filter((field) => field.when?.({ at: 0, ui: 'title' }) ?? true).map((field) => field.key)
		expect(fields).toEqual(expect.arrayContaining(['title', 'subtitle', 'style', 'in', 'out']))
		expect(uiLane.editor!.fields!.filter((field) => field.when?.({ at: 0, ui: 'marker' }) ?? true).map((field) => field.key)).not.toContain('title')
	})
})
