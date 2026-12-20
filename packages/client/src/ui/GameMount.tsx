import { createComponent, type JSX, type ParentProps, onCleanup, onMount, Show, untrack } from 'solid-js'
import type { GameRun } from '#client/client/run'
import { type ErrorLook, ErrorView } from './ErrorScreen'
import { Hud } from './hud/Hud'
import { createOverlays, Meter, OverlayPlaceContext, OverlayRoot, Spinner } from './kit'
import { Mounted } from './kit/Own'
import { loading as loadingLook, page as pageLook, pageOverlay, pageView } from './kit/classes'
import type { PreloadProgress } from '#client/client/preloadFiles'
import { useWords } from './words'

/**
 * The screen while a game loads. Each way takes more of it over than the last:
 * - **declared**: its words (`text`) and its background (CSS), the client's screen around them
 * - **in code**: how far the files are, as they come (`progress`, given to the two below)
 * - **a component** in the place of the client's (`LoadingScreen`, which it can wrap, or compose from `LoadingText`,
 *   `LoadingPicture` and `LoadingMeter`)
 * - **an element** of the game's own (`mount`): any HTML, any framework
 *
 * @beta
 */
export interface LoadingLook {
	/** The words on the loading screen */
	text?: string
	/** The background of the loading screen, any CSS `background` */
	background?: string
	/** A picture over the background, above the words: the game's logo or a splash, by address */
	picture?: string
	/** A screen of the game's own, in place of the client's */
	component?: (props: LoadingProps) => JSX.Element
	/** Draws the whole loading screen into `element`, told how far the files are as they come. Returns what takes it away */
	mount?: (element: HTMLElement, progress: () => LoadProgress) => () => void
}

/**
 * How far a game's files are: in all, and by kind of file once the game is loading them (`PreloadProgress.parts`)
 *
 * @beta
 */
export interface LoadProgress {
	/** How many files are loaded so far */
	done: number
	/** How many files there are to load in all, as far as known */
	total: number
	/** The same by kind of file, once the game is loading them */
	parts?: PreloadProgress['parts']
}

/**
 * What a loading screen is given: the game's name, its look as declared, and how far its files are
 *
 * @beta
 */
export interface LoadingProps {
	/** The game's name, for the screen's words */
	name: string
	/** How the game declared its loading screen (`LoadingLook`) */
	look?: LoadingLook
	/** Files of the game there and to come: nothing to count until the world is made */
	progress: () => LoadProgress
}

/**
 * What a game is drawn with (see `GameMount`): the run it draws (`runGame`), and how its screens look
 *
 * @beta
 */
export interface GameMountProps {
	/** The game, from its load to its end (`runGame`): started as the mount is, disposed when it goes */
	run: GameRun
	/** How the game's loading screen looks; the client's own when left out */
	loading?: LoadingLook
	/** The screen that says the game could not be loaded, or stopped: words of its own, a component, an element (`ErrorLook`) */
	error?: ErrorLook
	/** Whether the HUD is shown. Yes when left out: without, the game is the view alone, for a page that draws its own */
	hud?: boolean
}

/**
 * A game on the page, as its run is (`runGame`): its element, the two canvases the client draws on, the screen while
 * it loads, then its HUD and what floats over it, or the screen that says why it could not be loaded or stopped.
 * Everything of the game is inside its element, and goes with it. How the game is loaded, started and ended is the
 * run's: this draws it
 *
 * @beta
 */
export function GameMount(props: GameMountProps) {
	// (read once by design: a mount draws one run, and another run is another mount)
	const { run } = props
	let canvas!: HTMLCanvasElement
	let overlay!: HTMLCanvasElement
	let page!: HTMLElement
	/**
	 * What floats over this game (its tooltips, toasts, dialogs and menus) goes in its element, in its theme, and goes
	 * with it: nothing it opened stays over what comes after
	 */
	const overlays = createOverlays()
	const place = {
		overlays,
		get mount() {
			return page
		}
	}

	onMount(() => {
		run.start({ canvas, overlay, root: page, toast: (text, options) => overlays.toast(text, options) })
		onCleanup(() => run.dispose())
	})

	return (
		<main class={pageLook()} ref={page} data-vg>
			<canvas class={pageView()} ref={canvas} tabindex='0' />
			<canvas class={pageOverlay()} ref={overlay} />
			<Show
				when={run.client()}
				fallback={
					<Show when={run.failed()} fallback={<LoadingView name={run.name} look={props.loading} progress={run.progress} />}>
						{(failed) => <ErrorView name={run.name} report={failed()} actions={run.actions()} look={props.error} />}
					</Show>
				}
			>
				{(loaded) => {
					// a game's client is set once and never changes: the HUD is given it as it is, not as a reactive read
					// of the condition, which every part of the HUD would otherwise make again where it is not tracked
					const client = untrack(loaded)
					return (
						<OverlayPlaceContext.Provider value={place}>
							<Show when={props.hud ?? true}>
								<Hud client={client.forHud()} />
							</Show>
							{/* a game that stopped says why, over its last picture and its HUD */}
							<Show when={client.ui.stopped()}>
								{(stop) => <ErrorView name={run.name} report={stop().report} actions={run.actions(stop().save)} look={props.error} />}
							</Show>
							<OverlayRoot overlays={overlays} mount={page} own={client.view.hud?.overlays} />
						</OverlayPlaceContext.Provider>
					)
				}}
			</Show>
		</main>
	)
}

/** The loading screen as the game says: its own element, its own component, or the client's with its words */
function LoadingView(props: LoadingProps) {
	// (the game's loading look is chosen once, as the game is: a screen for another look is another screen)
	const { mount, component } = props.look ?? {}
	if (mount) return <Mounted class='absolute inset-0' data-loading mount={(element) => mount(element, props.progress)} />
	return createComponent(component ?? LoadingScreen, props)
}

/**
 * The client's loading screen: a picture where the game says one, what is being prepared, and a bar of its files once
 * there are any to count. Children go between the words and the bar. A game composes its own from the three pieces
 * below (`LoadingPicture`, `LoadingText`, `LoadingMeter`), or wraps this one
 *
 * @beta
 */
export function LoadingScreen(props: ParentProps<LoadingProps>) {
	return (
		<div class={loadingLook()} style={{ background: props.look?.background ?? 'var(--vg-background)' }} data-loading>
			<LoadingPicture look={props.look} />
			<LoadingText name={props.name} look={props.look} />
			{/* turning from the first moment, and on after the last file: the world is still being put together */}
			<Spinner class='mx-auto mt-2' />
			{props.children}
			{/* the world first, then its files: the bar shows once there is something to count */}
			<LoadingMeter progress={props.progress} />
		</div>
	)
}

/**
 * The picture a loading screen says (`LoadingLook.picture`), none when it says none
 *
 * @beta
 */
export function LoadingPicture(props: { look?: LoadingLook; class?: string }) {
	return (
		<Show when={props.look?.picture}>
			{(src) => <img class={props.class ?? 'mx-auto mb-3 max-h-40 max-w-[60%] object-contain'} src={src()} alt='' draggable={false} data-loading-picture />}
		</Show>
	)
}

/**
 * The words of a loading screen: the look's `text`, or "Preparing" with the game's name
 *
 * @beta
 */
export function LoadingText(props: { name: string; look?: LoadingLook }) {
	const words = useWords()
	return (
		<p class='mb-1.5' data-loading-text>
			{props.look?.text !== undefined ? words.text(props.look.text) : words.text('ui.loading.preparing', { game: words.text(props.name) })}
		</p>
	)
}

/**
 * The bar of a loading screen and its count of files: nothing until there is something to count
 *
 * @beta
 */
export function LoadingMeter(props: { progress: () => LoadProgress }) {
	const words = useWords()
	return (
		<Show when={props.progress().total}>
			<div class='mx-auto mt-2 w-64' data-loading-meter>
				<Meter value={props.progress().done} max={props.progress().total} kind='accent' size='sm' />
			</div>
			<p class='mt-1.5 font-text text-[13px] text-muted-foreground tabular-nums'>
				{words.text('ui.loading.files', { done: props.progress().done, total: props.progress().total })}
			</p>
		</Show>
	)
}
