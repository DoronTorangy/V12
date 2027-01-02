/** A page of the client: one of its places, whole, and a screen of plain buttons and words laid over it */
import type { GameScene, SceneOpenContext } from '@v12-engine/client/app'
import type { JSX } from 'solid-js'
import { type MenuPage, openPage } from '../../menu/stage/page'
import type { Stage } from '../../menu/stage/stage'
import './client.css'

export interface Laid extends Omit<MenuPage, 'controls'> {
	stage: Stage
	world: GameScene
	screen: () => JSX.Element
}

export function laid(element: HTMLElement, context: SceneOpenContext, { stage, world, screen, ...page }: Laid): () => void {
	const close = openPage(stage, world, element, context, {
		...page,
		controls: [],
		onClient(client) {
			// (a menu is as good at 60 frames a second, and cooler: what the player asked for, where they did)
			if (!client.maxFps) client.maxFps = 60
			page.onClient?.(client)
		}
	})
	const over = Object.assign(document.createElement('div'), { className: 'rcc' })
	over.dataset.theme = 'oak'
	element.append(over)
	const away = context.render(over, screen)
	return () => {
		away()
		over.remove()
		close()
	}
}

/** Keys of a screen, heard before the world behind it has them, for as long as it shows. Typing in a field is left alone, but for Escape */
export function keys(hear: (event: KeyboardEvent) => boolean | void): () => void {
	const heard = (event: KeyboardEvent) => {
		const typing = event.target instanceof HTMLInputElement && event.target.type !== 'range'
		if ((typing && event.key !== 'Escape') || event.metaKey || event.ctrlKey || event.altKey) return
		if (!hear(event)) return
		event.preventDefault()
		event.stopImmediatePropagation()
	}
	addEventListener('keydown', heard, true)
	return () => removeEventListener('keydown', heard, true)
}

/** Up and down go from one button of a list to the next */
export function walks(list: HTMLElement | undefined, event: KeyboardEvent): boolean {
	const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
	const all = [...(list?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])]
	if (!by || !all.length) return false
	const at = all.indexOf(document.activeElement as HTMLElement)
	all[at < 0 ? (by > 0 ? 0 : all.length - 1) : (at + by + all.length) % all.length].focus()
	return true
}
