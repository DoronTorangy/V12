import { inFullScreen, type KeepPointer, PointerLock } from '#client/client/locks'
import { readSettings, type SettingsStore } from '#client/client/settings'
import type { SceneKind } from './types'

/**
 * What keeps the page from behaving like a page while an app is played (FS1): the browser's gestures held off
 * (page zoom by Ctrl and the wheel, Ctrl with + - 0, a pinch, the pull and swipe at the page's edges, the back swipe,
 * the context menu), and, on the app's own screens (its menus, not a game, which has its own), the keys and the
 * pointer kept as a game keeps them. Fetched after the app starts: none of it is in the page's first load
 *
 * @internal
 */
export interface AppGuards {
	/** The kind of scene shown now: a game keeps its own keys and pointer, so these let go of theirs */
	scene(kind: SceneKind | undefined): void
	dispose(): void
}

/** The Keyboard Lock API, where the browser has it (Chromium's) */
type Keyboard = { lock?(codes?: string[]): Promise<void>; unlock?(): void }

const typing = (target: EventTarget | null): boolean =>
	target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/**
 * @param root the app's element, the one that goes full screen
 * @param settings where the player's settings are kept (`keepPointer`)
 * @param keepPointer what that is until the player chose
 * @internal
 */
export function guardApp(root: HTMLElement, settings: SettingsStore, keepPointer: KeepPointer = 'fullscreen'): AppGuards {
	const disposers: (() => void)[] = []
	const listen = (target: EventTarget, type: string, handler: (event: any) => void, options?: AddEventListenerOptions) => {
		target.addEventListener(type, handler, options)
		disposers.push(() => target.removeEventListener(type, handler, options))
	}
	// no zoom of the page: Ctrl and the wheel (a pinch on a trackpad is that too), Ctrl or Cmd with + - 0, a pinch in Safari
	listen(window, 'wheel', (event: WheelEvent) => event.ctrlKey && event.preventDefault(), { passive: false })
	listen(window, 'keydown', (event: KeyboardEvent) => {
		if ((event.ctrlKey || event.metaKey) && ['+', '-', '=', '_', '0'].includes(event.key)) event.preventDefault()
	})
	for (const type of ['gesturestart', 'gesturechange']) listen(document, type, (event: Event) => event.preventDefault(), { passive: false })
	// no menu of the browser over the game: text keeps its own (copy, paste)
	listen(document, 'contextmenu', (event: Event) => typing(event.target) || event.preventDefault())
	// no pull, no bounce, no swipe back at the page's edges, and no panning by touch on a game's canvas
	const style = document.createElement('style')
	style.textContent = 'html,body{overscroll-behavior:none}[data-vg-app] canvas{touch-action:none}'
	document.head.append(style)
	disposers.push(() => style.remove())
	// the back swipe (and the back button) leave the page: one step of history is kept ahead of them
	const sentinel = () => history.pushState(history.state, '', location.href)
	sentinel()
	listen(window, 'popstate', sentinel)

	// the app's own screens: Esc is the app's and not the browser's way out of full screen, as in a game
	const keyboard = () => (navigator as Navigator & { keyboard?: Keyboard }).keyboard
	let screens = false
	let locked = false
	const keys = () => {
		const api = keyboard()
		if (!api?.lock) return
		if (screens && inFullScreen(root)) {
			locked = true
			api.lock(['Escape']).catch(() => (locked = false))
		} else if (locked && screens) {
			locked = false
			api.unlock?.()
		}
	}
	listen(document, 'fullscreenchange', keys)
	// the pointer on the app's own screens, as the setting says; a game keeps its own
	let pointer: PointerLock | undefined
	const keep = async () => {
		const mode = (await readSettings(settings))?.keepPointer
		if (!screens) return
		pointer ??= new PointerLock({
			root,
			stopped: false,
			menu: { open: () => false, show: () => {} },
			view: { hud: undefined },
			log: { debug: () => {}, error: () => {} }
		} as unknown as ConstructorParameters<typeof PointerLock>[0])
		pointer.keep = (mode === 'never' || mode === 'always' || mode === 'fullscreen' ? mode : keepPointer) as KeepPointer
	}
	let timer: ReturnType<typeof setTimeout> | undefined
	return {
		scene(kind) {
			// (after the scene before has let go of what it had)
			clearTimeout(timer)
			timer = setTimeout(() => {
				screens = kind !== 'game' && kind !== 'editor'
				if (screens) {
					keys()
					void keep()
				} else {
					pointer?.dispose()
					pointer = undefined
					locked = false
				}
			})
		},
		dispose() {
			clearTimeout(timer)
			for (const dispose of disposers.splice(0)) dispose()
			pointer?.dispose()
			if (locked) keyboard()?.unlock?.()
		}
	}
}
