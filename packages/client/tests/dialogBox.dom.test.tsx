/**
 * The dialog box (cinematic plan C1), on a page: the client's own box drawn as the look says (the width, the side,
 * no portrait, no name), a typewriter revealing the words on the line's clock with the rest kept in place, Enter
 * showing the rest; subtitles; and the four ways in: the look's own component and element, a line's own box, and the
 * whole part replaced (`hud.replace`); and (C2) a unit's face as the portrait, on a canvas the client's portraits
 * draw on, live or still, let go of when the line goes
 */
import { testClient } from '#client/api/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { DialogQueue, type DialogLook, type DialogProps } from '#client/client/dialog'
import type { GameClient } from '#client/client/GameClient'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { DialogWidget, transmissionClear } from '#client/ui/hud/Dialog.tsx'
import { WidgetFrame } from '#client/ui/hud/widget.tsx'
import { render } from '#client/ui/kit/index'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** A client as far as the box goes: its HUD state, its dialog queue showing into it, its keys, the view's look */
function standIn(look: DialogLook = {}, view: Partial<GameView> = {}) {
	const ui = createUi()
	ui.setDialogLook(look)
	const dialog = new DialogQueue(
		{
			show: (line) => {
				ui.setLine(line)
				return () => ui.line()?.id === line.id && ui.setLine(null)
			}
		},
		{ speakers: () => ({ giant: { name: 'The Giant', color: 'rgb(200, 80, 40)' } }), look: () => ui.dialogLook() }
	)
	const moved: number[] = []
	const faces: { canvas: HTMLCanvasElement; spec: { unit?: string | number; mode?: string }; stopped: boolean }[] = []
	// the HUD's client, which reaches the minimap besides
	const client = testClient<Pick<GameClient, 'attachMinimap'>>({
		attachMinimap: () => () => {},
		ui,
		dialog,
		view: {
			units: { looks: {} },
			...view
		},
		// the HUD as laid out for 1600 by 900, at its size
		hud: { widgets: { list: () => view.hud?.widgets ?? [] }, scale: () => 1 },
		keys: { key: () => 'Enter' },
		session: { registry: { game: 'melee' } },
		skipLine: () => dialog.next(),
		portraits: {
			show: (canvas: HTMLCanvasElement, spec: { unit?: string | number; mode?: string }) => {
				faces.push({ canvas, spec, stopped: false })
				const face = faces[faces.length - 1]
				return { live: spec.mode !== 'still', stop: () => (face.stopped = true) }
			}
		}
	})
	return { client, dialog, ui, moved, faces }
}

function show(draw: () => unknown): HTMLElement {
	const element = document.createElement('div')
	document.body.append(element)
	undo.push(render(element, draw as never, {}))
	return element
}

describe('the dialog box', () => {
	it('is drawn as the look says: its width, the line’s side, the name, no portrait', () => {
		const { client, dialog } = standIn({ position: 'bottom', width: 400, portrait: false })
		const page = show(() => <DialogWidget client={client} />)
		dialog.say({ speaker: 'giant', text: 'Pay, or fight.', side: 'right', emotion: 'angry', waits: true })
		const box = page.querySelector<HTMLElement>('[data-dialog]')!
		expect(box.style.width).toBe('400px')
		expect(box.dataset.side).toBe('right')
		expect(box.dataset.emotion).toBe('angry')
		expect(box.dataset.speaker).toBe('giant')
		expect(box.style.right).not.toBe('')
		expect(box.querySelector('img')).toBeNull()
		expect(box.textContent).toContain('The Giant')
		expect(box.textContent).toContain('Enter ▸')
		// no portrait slot at all: the initial is the portrait's stand-in
		expect(box.querySelector('.size-14')).toBeNull()
	})

	it('is a compact transmission over the console’s left by default, scaled as the HUD is; at the right, or at the foot of the picture while a cinematic hides the HUD', () => {
		const { client, dialog, ui } = standIn()
		;(client.hud as { scale: () => number }).scale = () => 1.25
		const page = show(() => <DialogWidget client={client} />)
		dialog.say({ speaker: 'giant', text: 'Who crosses my bridge?', side: 'right', waits: true })
		const box = () => page.querySelector<HTMLElement>('[data-dialog]')!
		expect(box().dataset.position).toBe('left')
		expect(box().style.width).toBe('420px')
		// over the console's left edge, the side of the line not moving it: the portrait on the left
		expect(box().style.left).toBe('var(--vg-hud-console-start)')
		expect(box().style.right).toBe('')
		expect(box().className).not.toContain('flex-row-reverse')
		// in a layer scaled as the HUD is, with the console's places on it
		const layer = page.querySelector<HTMLElement>('[data-dialog-layer]')!
		expect(layer.style.zoom).toBe('1.25')
		expect(layer.style.getPropertyValue('--vg-hud-console-start')).toContain('50%')
		ui.setDialogLook({ position: 'right' })
		expect(box().dataset.position).toBe('right')
		expect(box().style.right).toBe('var(--vg-hud-console-end)')
		expect(box().className).toContain('flex-row-reverse')
		// a cinematic hides the HUD: at the foot of the picture, in its middle
		ui.setHudHidden(true)
		expect(box().style.left).toBe('50%')
		expect(box().style.bottom).toContain('%')
		expect(box().style.width).toBe('520px')
	})

	it('tells what floats over the console how tall a transmission is, for the messages to keep clear of it, and nothing once it goes', async () => {
		const { client, dialog, ui } = standIn()
		;(client.hud as { scale: () => number }).scale = () => 2
		const measured = HTMLElement.prototype.getBoundingClientRect
		HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
			return { ...measured.call(this), height: this.dataset.dialog !== undefined ? 200 : 0 } as DOMRect
		}
		undo.push(() => (HTMLElement.prototype.getBoundingClientRect = measured))
		show(() => <DialogWidget client={client} />)
		expect(transmissionClear(client)).toBeUndefined()
		dialog.say({ speaker: 'giant', text: 'Who crosses my bridge?', waits: true })
		await wait()
		// 200 on the screen at twice the HUD's size: 100 of the HUD's pixels, and a little room
		expect(transmissionClear(client)).toBe('calc(calc(var(--vg-hud-console-height) + 56px) + 108px)')
		ui.setLine(null)
		await wait()
		expect(transmissionClear(client)).toBeUndefined()
	})

	it('types the words on the line’s clock, the rest kept in place, and Enter shows the rest, then moves on', async () => {
		const { client, dialog } = standIn({ typewriter: 10 })
		let now = 0
		let moved = 0
		const page = show(() => <DialogWidget client={client} />)
		dialog.say({ speaker: 'giant', text: 'abcdefghijklmnopqrst' }, { clock: () => now, onNext: () => moved++ })
		const words = () => page.querySelector('[data-dialog-words]')!
		expect(words().textContent).toBe('abcdefghijklmnopqrst')
		expect(words().children[0].textContent).toBe('')
		now = 0.5
		await wait(40)
		expect(words().children[0].textContent).toBe('abcde')
		expect(words().children[1].textContent).toBe('fghijklmnopqrst')
		page.querySelector<HTMLButtonElement>('[data-dialog]')!.click()
		await wait()
		expect(words().children[0].textContent).toBe('abcdefghijklmnopqrst')
		expect(moved).toBe(0)
		page.querySelector<HTMLButtonElement>('[data-dialog]')!.click()
		expect(moved).toBe(1)
	})

	it('draws subtitles: the name and the words at the foot of the picture, no box', () => {
		const { client, dialog } = standIn({ subtitles: true })
		const page = show(() => <DialogWidget client={client} />)
		dialog.say({ speaker: 'giant', text: 'Who crosses my ring?' })
		const line = page.querySelector<HTMLElement>('[data-subtitle]')!
		expect(line.textContent).toBe('The Giant: Who crosses my ring?')
		expect(page.querySelector('img, .size-14')).toBeNull()
	})

	it('draws subtitles in a film alone where the look says so: the box in play', () => {
		const { client, dialog, ui } = standIn({ subtitles: 'films' })
		const page = show(() => <DialogWidget client={client} />)
		dialog.say({ speaker: 'giant', text: 'Who crosses my ring?' })
		expect(page.querySelector('[data-subtitle]')).toBeNull()
		ui.setHudHidden(true)
		expect(page.querySelector('[data-subtitle]')).not.toBeNull()
		ui.setHudHidden(false)
		expect(page.querySelector('[data-subtitle]')).toBeNull()
	})

	it('is the game’s own box, as a component or an element, given the line, how much of it shows and what moves it on', () => {
		const given: DialogProps[] = []
		const { client, dialog } = standIn({
			component: (props) => {
				given.push(props)
				return (
					<p data-mine='box' onClick={props.next}>
						{props.line.speaker} says {props.line.text.slice(0, props.shown())}
					</p>
				)
			}
		})
		let moved = 0
		const page = show(() => <DialogWidget client={client} />)
		dialog.say({ speaker: 'giant', text: 'Fight!' }, { onNext: () => moved++ })
		expect(page.querySelector('[data-mine=box]')!.textContent).toBe('The Giant says Fight!')
		expect(page.querySelector('[data-dialog]')).toBeNull()
		page.querySelector<HTMLElement>('[data-mine=box]')!.click()
		expect(moved).toBe(1)
		expect(given[0].look.component).toBeTypeOf('function')

		// an element of the game's own: drawn into, and what it gave back called as the line goes
		const taken: string[] = []
		const other = standIn({
			mount: (element, props) => {
				element.textContent = `${props.line.speaker}: ${props.line.text}`
				return () => taken.push(props.line.text)
			}
		})
		const into = show(() => <DialogWidget client={other.client} />)
		const line = other.dialog.say({ speaker: 'giant', text: 'Mine.' })
		expect(into.querySelector('[data-hud-part=dialog]')!.textContent).toBe('The Giant: Mine.')
		line.remove()
		expect(taken).toEqual(['Mine.'])
	})

	it('draws one line in a box of its own, the next in the look’s', () => {
		const { client, dialog } = standIn()
		const page = show(() => <DialogWidget client={client} />)
		const first = dialog.say({
			speaker: 'giant',
			text: 'Big words.',
			ui: { component: (props: DialogProps) => <em data-mine='one'>{props.line.text}</em> }
		})
		dialog.say({ speaker: 'giant', text: 'Plain words.' })
		expect(page.querySelector('[data-mine=one]')!.textContent).toBe('Big words.')
		first.remove()
		expect(page.querySelector('[data-mine=one]')).toBeNull()
		expect(page.querySelector('[data-dialog]')!.textContent).toContain('Plain words.')
	})

	it('is replaced whole as a part of the HUD, the client’s box given to wrap', () => {
		const { client, dialog } = standIn(
			{},
			{
				hud: {
					widgets: [{ id: 'dialog', component: (props) => <aside data-mine='frame'>{props.children}</aside> }]
				}
			}
		)
		const page = show(() => (
			<WidgetFrame client={client} name='dialog' section={false}>
				<DialogWidget client={client} />
			</WidgetFrame>
		))
		dialog.say({ speaker: 'giant', text: 'Wrapped.' })
		const frame = page.querySelector('[data-mine=frame]')!
		expect(frame.querySelector('[data-dialog]')!.textContent).toContain('Wrapped.')
	})

	it('shows a unit’s face on a canvas the portraits draw on, live or still, let go of when the line goes', async () => {
		const { client, dialog, faces } = standIn({}, {
			cinematics: { speakers: {} }
		} as never)
		const page = show(() => <DialogWidget client={client} />)
		const line = dialog.say({ speaker: 'giant', text: 'Who goes there?', portrait: { unit: 'giant' }, waits: true })
		await wait()
		const canvas = page.querySelector<HTMLCanvasElement>('[data-dialog] canvas')!
		expect(canvas).not.toBeNull()
		expect(faces).toHaveLength(1)
		expect(faces[0].spec).toEqual({ unit: 'giant' })
		expect(canvas.dataset.portrait).toBe('live')
		expect(page.querySelector('[data-dialog] img')).toBeNull()
		line.remove()
		await wait()
		expect(faces[0].stopped).toBe(true)
		const still = dialog.say({ speaker: 'giant', text: 'Stone.', portrait: { unit: 7, mode: 'still' }, waits: true })
		await wait()
		expect(page.querySelector<HTMLCanvasElement>('[data-dialog] canvas')!.dataset.portrait).toBe('still')
		// an image's address is a picture, as before
		still.remove()
		dialog.say({ speaker: 'giant', text: 'Hm.', portrait: '/giant.png', waits: true })
		await wait()
		expect(page.querySelector('[data-dialog] img')?.getAttribute('src')).toBe('/giant.png')
	})

	it('leaves the face to the HUD’s portrait box where one is up and the HUD’s faces are live, unless the look keeps it in the box (DL1)', async () => {
		const { client, dialog, faces, ui } = standIn({}, { cinematics: { speakers: {} } } as never)
		const page = show(() => <DialogWidget client={client} />)
		ui.setPortraits('live')
		ui.setPortraitBoxes(1)
		dialog.say({ speaker: 'giant', text: 'Who goes there?', portrait: { unit: 'giant' }, emotion: 'angry', waits: true })
		await wait()
		// the words and the name in the box, the face in the HUD's
		expect(page.querySelector('[data-dialog]')!.textContent).toContain('Who goes there?')
		expect(page.querySelector('[data-dialog] canvas')).toBeNull()
		expect(faces).toHaveLength(0)
		// no box of the HUD's up (nothing selected): the dialog box's own, in the line's mood
		ui.setPortraitBoxes(0)
		await wait()
		expect(page.querySelector('[data-dialog] canvas')).not.toBeNull()
		expect(faces).toHaveLength(1)
		// pictures in the HUD: the dialog box's, as before, unless the look says the HUD's
		ui.setPortraitBoxes(1)
		ui.setPortraits('picture')
		await wait()
		expect(page.querySelector('[data-dialog] canvas')).not.toBeNull()
		ui.setDialogLook({ portraitIn: 'hud' })
		await wait()
		expect(page.querySelector('[data-dialog] canvas')).toBeNull()
	})
})
