import { type Accessor, batch, createComponent, createEffect, createSignal, For, type JSX, lazy, on, onCleanup, Show } from 'solid-js'
import { OverlayPlaceContext, OverlayRoot, type Overlays, Spinner, UiSoundContext } from '#client/ui/kit/index'
import type { UiSounds } from '#client/client/uiSounds'
import type { Scenes } from './scenes'
import type { GoTo, Scene, SceneArgs, SceneRef, SceneTransition, SceneTransitionProps } from './types'
import type { OverlayLooks } from '#client/client/overlays'
import { SceneView } from './Scene'
import { sceneKind } from './gameSceneShape'
import { AppContext } from './appContext'
import type { NavigationBuilds } from '@v12-engine/engine'
import { type ClientRuntime, pageRuntime } from '#client/client/runtime'
import { Words } from '#client/client/language'
import { browserSettings, useKeptLanguage, useKeptMotion } from '#client/client/settings'
import { WordsContext } from '#client/ui/words'
import type { FullscreenHost } from '#client/client/fullscreenHost'
import type { GameClient } from '#client/client/GameClient'

// the list of scenes, fetched by an app that shows it: one with a start screen of its own carries none of it
const SceneList = lazy(() => import('./SceneList'))

/**
 * The app: a list of scenes to pick from, and the scene picked. A scene goes to another one, or back to the list,
 * with `goTo`. Each time a new one is put together out of sight, the one before held until it is ready
 * (`SceneOpenContext.hold`); then it comes in over that (`SceneTransition`), and the one before is ended: its game disposed
 *
 * @internal
 */
export function App(props: {
	/** The scenes the app has, and the list it starts with (`createScenes`) */
	scenes: Scenes
	/** What is over the list: `Scenes` when left out */
	title?: string
	/** The scene the app starts with, in the place of the list: a game's own menu */
	start?: string
	/** What the scene it starts with is opened with */
	startArgs?: SceneArgs
	/** Told of the scene shown, by its id, each time another is: none for the list */
	onScene?: (id: string | undefined) => void
	/** What floats over the app's own screens: its toasts, dialogs and menu (`StartedApp.overlays`) */
	overlays: Overlays
	/** What floats over the app's own screens, as the app draws it (`OverlayLooks`) */
	looks?: OverlayLooks
	/** Who builds the navigations of the worlds its scenes make (`SceneContext.navigation`): this thread when left out */
	navigation?: NavigationBuilds
	/** What the app runs with, handed to its scenes (`SceneOpenContext.runtime`): the page's when left out */
	runtime?: ClientRuntime
	/** What its own screens say things in: the game's languages, the one the player chose (`startApp({ languages })`) */
	words?: Words
	/** Told of each game its scenes play, once it is on (`StartAppOptions.onGame`) */
	onGame?: (client: GameClient) => void | (() => void)
	/** How a scene comes in over the one before, unless it says (`StartAppOptions.transition`): a fade when left out */
	transition?: SceneTransition
	/** How many seconds a scene not ready yet is waited for (`StartAppOptions.patience`): 8 when left out */
	patience?: number
	/** Full screen for the app, which its menus offer a button for (`StartAppOptions.fullscreenButton`): none when left out */
	fullscreen?: () => void
	/** A shell's full screen, which the button shows the state of (`StartAppOptions.fullscreenHost`) */
	fullscreenHost?: FullscreenHost
	/** The sounds of its own screens as they move, by the addresses of their files (`StartAppOptions.sounds`) */
	sounds?: UiSounds
}) {
	const { scenes } = props
	const first = props.start === undefined ? undefined : scenes.find(props.start)
	const [open, setOpen] = createSignal<{ scene: Scene; args: SceneArgs } | undefined>(first && { scene: first, args: props.startArgs ?? {} })
	const goTo = ((to?: string | SceneRef<object>, args: SceneArgs<object> = {}) => {
		// no scene named: the one the app starts with (a game's start screen); the list where it starts with none, or
		// from that scene itself (one that could not be loaded)
		const id = typeof to === 'string' ? to : (to?.id ?? (open()?.scene.id === props.start ? undefined : props.start))
		const scene = id === undefined ? undefined : scenes.find(id)
		if (id !== undefined && !scene) throw new Error(`There is no scene "${id}"`)
		// a new object every time: the same scene opened again is a new one too
		const opened = scene && { scene, args }
		setOpen(opened)
		change(opened)
	}) as GoTo
	createEffect(() => props.onScene?.(layers()[0]!.opened?.scene.id))
	// what is on the page: the scene shown and, over it, the next one while it gets ready and comes in
	const [layers, setLayers] = createSignal<Layer[]>([layerOf(open(), 'shown')])
	const top = () => layers().at(-1)!
	const [ownTransition, setOwnTransition] = createSignal<() => JSX.Element>()
	// the app's full screen button (fetched apart from the first load), on the screens that are not a game or an editor
	const [fullscreenButton, setFullscreenButton] = createSignal<(props: { toggle: () => void; host?: FullscreenHost }) => JSX.Element>()
	if (props.fullscreen) void import('./FullscreenButton').then((module) => setFullscreenButton(() => module.default))
	const onScreens = () => {
		const scene = layers()[0]!.opened?.scene
		return !scene || ['menu', 'screen'].includes(sceneKind(scene))
	}
	// where the scenes are, moving as the player said (`useKeptMotion`)
	let stage!: HTMLDivElement
	/** It has come: the one before is ended */
	const come = (layer: Layer) => {
		if (layer !== top() || layer.state() === 'shown') return
		clearTimeout(layer.timer)
		batch(() => {
			setOwnTransition(undefined)
			layer.setState('shown')
			setLayers([layer])
		})
	}
	/** It is ready (or was waited for long enough): it comes in */
	const ready = (layer: Layer) => {
		if (layer !== top() || layer.state() !== 'held') return
		clearTimeout(layer.timer)
		const how = layer.opened?.scene.transition ?? props.transition ?? 'fade'
		// (a page without the client's stylesheet has no motion said, and no fade that would ever end)
		const motion = parseFloat(getComputedStyle(stage).getPropertyValue('--vg-motion'))
		if (how === 'cut' || !(motion > 0)) return come(layer)
		if (how === 'fade' || how === 'slide') {
			layer.element.addEventListener('animationend', (event) => event.target === layer.element && come(layer))
			// (and where no frames come, such as a page out of sight, it does not wait on them)
			layer.timer = setTimeout(() => come(layer), (how === 'slide' ? SLIDE_MS : FADE_MS) * motion + 200)
			return layer.setState(how)
		}
		const given: SceneTransitionProps = { from: layers()[0]!.element, to: layer.element, done: () => come(layer) }
		batch(() => {
			layer.setState('own')
			setOwnTransition(() => () => createComponent(how, given))
		})
	}
	/** Going elsewhere: one coming in has come, one still getting ready is dropped */
	function change(opened: Layer['opened']) {
		const next = layers()[1]
		if (next && next.state() !== 'held') come(next)
		else clearTimeout(next?.timer)
		const layer = layerOf(opened, 'held')
		layer.timer = setTimeout(() => ready(layer), (props.patience ?? 8) * 1000)
		setLayers([layers()[0]!, layer])
	}
	onCleanup(() => clearTimeout(top().timer))
	/** One thing less that a layer waits on: its opening, or what its scene held (`SceneOpenContext.hold`) */
	const release = (layer: Layer) => {
		if (!--layer.holds) ready(layer)
	}
	const hold = (layer: Layer) => () => {
		layer.holds++
		let held = true
		return () => {
			if (held) release(layer)
			held = false
		}
	}
	// (the app's overlays are fixed for as long as it stands)
	const place = { overlays: props.overlays }
	// (and so is what builds its worlds' navigations)
	const app = { navigation: props.navigation, runtime: props.runtime ?? pageRuntime, onGame: props.onGame }
	// its screens' sounds, through the app's mixer on the interface's bus: the mixer made as the first is heard
	const sounds = props.sounds
	const sound = (which: keyof UiSounds) => {
		const file = sounds?.[which]
		if (file) void app.runtime.mixer().then((mixer) => mixer.playFile(file, { bus: 'interface' }))
	}
	// (and so are its words, whose language changes as the player chooses another)
	const words = props.words ?? new Words()
	// a scene opened says things in the language kept, which a game's settings may have changed since
	createEffect(on(open, () => void useKeptLanguage(words, app.runtime.stores.settings ?? browserSettings(app.runtime.storage)), { defer: true }))
	// and moves as the player said, over what the system asks for (the setting `motion`)
	createEffect(on(open, () => void useKeptMotion(stage, app.runtime.stores.settings ?? browserSettings(app.runtime.storage))))
	return (
		<AppContext.Provider value={app}>
			<UiSoundContext.Provider value={sound}>
				<WordsContext.Provider value={words}>
					<OverlayPlaceContext.Provider value={place}>
						<div class='relative h-full' ref={stage} aria-busy={top().state() === 'held'}>
							<For each={layers()}>
								{(layer) => (
									<div
										ref={layer.element}
										class={layerLook(layer.state(), layers().length > 1)}
										inert={layer !== top() || layer.state() === 'held'}
										data-scene-layer={layer.state()}
										// the one shown, while the next comes in over it: what it has of `classes.motion.leaves` slides off
										data-scene-leaving={layer !== top() && layers().length > 1 && ['fade', 'slide', 'own'].includes(top().state()) ? '' : undefined}
									>
										{layer.opened ? (
											<SceneView
												scene={layer.opened.scene}
												args={layer.opened.args}
												goTo={goTo}
												scenes={scenes}
												hold={hold(layer)}
												opened={() => release(layer)}
											/>
										) : (
											<SceneList scenes={scenes} title={words.text(props.title ?? 'ui.scenes')} goTo={goTo} opened={() => release(layer)} />
										)}
									</div>
								)}
							</For>
							{/* the next scene on its way, the one before still shown: said, once it takes more than a moment */}
							<Show when={top().state() === 'held' && layers().length > 1}>
								<div class='pointer-events-none absolute inset-0 z-10 grid animate-wait-in place-content-center bg-black/50' data-scene-waiting>
									<Spinner class='size-10 border-[3px]' />
								</div>
							</Show>
							{/* a transition of the game's own, over both */}
							{ownTransition()?.()}
							<Show when={props.fullscreen && onScreens() && fullscreenButton()}>
								{(button) => button()({ toggle: props.fullscreen!, host: props.fullscreenHost })}
							</Show>
						</div>
						{/* tooltips, toasts, dialogs and menus, over every scene */}
						<OverlayRoot overlays={place.overlays} own={props.looks} />
					</OverlayPlaceContext.Provider>
				</WordsContext.Provider>
			</UiSoundContext.Provider>
		</AppContext.Provider>
	)
}

/** How long a scene's fade is, before `--vg-motion` (`--animate-scene-in`, in the stylesheet) */
const FADE_MS = 240
/** And its slide (`--animate-scene-slide`) */
const SLIDE_MS = 320

type LayerState = 'held' | 'fade' | 'slide' | 'own' | 'shown'

/** A scene on the page (or the list, with none): how far it is in coming, and how many things it still waits on */
interface Layer {
	readonly opened?: { scene: Scene; args: SceneArgs }
	readonly state: Accessor<LayerState>
	readonly setState: (state: LayerState) => void
	element: HTMLDivElement
	holds: number
	timer?: ReturnType<typeof setTimeout>
}

function layerOf(opened: Layer['opened'], from: LayerState): Layer {
	const [state, setState] = createSignal(from)
	return { ...(opened && { opened }), state, setState: (to) => void setState(to), element: undefined!, holds: 1 }
}

/**
 * The scene shown is where a scene always was; the next one over it, out of sight until it is ready. While there are two,
 * each keeps what it stacks to itself, so that the next is over all of the one before
 */
function layerLook(state: LayerState, two: boolean): string {
	if (state === 'shown') return two ? 'relative isolate h-full' : 'relative h-full'
	return `absolute inset-0 isolate ${state === 'held' ? 'opacity-0' : state === 'fade' ? 'animate-scene-in' : state === 'slide' ? 'animate-scene-slide' : ''}`
}
