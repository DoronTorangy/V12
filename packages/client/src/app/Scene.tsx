import { For, getOwner, lazy, onMount, runWithOwner, Show, useContext } from 'solid-js'
import { render as solidRender } from 'solid-js/web'
import type { Scenes } from './scenes'
import type { GameScene, GoTo, MenuProps, MenuScene, Scene, SceneArgs, SceneOpenContext } from './types'
import { Button, hasOwn, Mounted, OwnPiece, Stagger, Text, useUiSound } from '#client/ui/kit/index'
import { menuTitle, motion } from '#client/ui/kit/classes'
import { buttonSounds } from '#client/ui/kit/motion.tsx'
import { AppContext } from './appContext'
import type { LoadingLook } from '#client/ui/GameMount.tsx'
import type { GameClient } from '#client/client/GameClient'
// a game scene's code, fetched with the first game opened: a list of scenes or a menu shows none of it (OF2, CL1)
const Game = lazy(() => import('./PlayedGame').then((module) => ({ default: module.Game })))
// what plays behind a menu, kept from menu to menu, fetched by a menu that has it (LD3)
const MenuBackdrop = lazy(() => import('./MenuBackdrop'))

/**
 * A scene the app shows, with what it was opened with: an element for it, which it draws itself into (`Scene.open`,
 * U2). What it draws with Solid is drawn under the app's own (`SceneOpenContext.render`)
 */
export function SceneView(props: {
	scene: Scene
	args: SceneArgs
	goTo: GoTo
	scenes: Scenes
	/** What it holds the scene before with (`SceneOpenContext.hold`) */
	hold: () => () => void
	/** Told as it has opened: what it did not hold for is ready */
	opened: () => void
}) {
	const app = useContext(AppContext)
	const owner = getOwner()
	const context: SceneOpenContext = {
		args: props.args,
		goTo: props.goTo,
		scenes: props.scenes,
		runtime: app.runtime,
		...(app.navigation && { navigation: app.navigation }),
		render: (element, component) => runWithOwner(owner, () => solidRender(component, element))!,
		hold: props.hold,
		warm: (to, args) => import('./warm').then((module) => module.warmNamed(props.scenes, to, args, app.runtime))
	}
	const open = (element: HTMLElement) => {
		const undo = props.scene.open(element, context)
		props.opened()
		return undo
	}
	return <Mounted class='relative h-full' data-scene={props.scene.id} mount={open} />
}

/**
 * Plays a game scene in an element, as the app shows one: run (`runGame`) and drawn with its HUD, its client made by
 * the scene's `load`. What a game scene's `open` is (`asGameScene`); the code that plays it is fetched with the first
 * game opened. The scene before is held until the game is on, or could not be; a scene with a loading screen of its own
 * (`GameScene.loading`) comes in at once and shows it. `options`: told once the game is on (`onLoaded`) or that it could
 * not be, or stopped (`onFailed`), the loading screen to show in place of the scene's (`loading`: a menu's `behind` shows
 * none), whether the music playing goes on with the game starting none (`keepsMusic`: behind a menu with music of its
 * own), and that it plays behind a menu (`behind`), so that the games kept behind menus are not taken away for it
 *
 * @beta
 */
export function playScene(
	scene: GameScene<any>,
	element: HTMLElement,
	context: SceneOpenContext<any>,
	options?: { onLoaded?: (client: GameClient) => void; onFailed?: () => void; loading?: LoadingLook; keepsMusic?: boolean; behind?: boolean }
): () => void {
	const ownLoading = options?.loading ?? (typeof scene.loading === 'function' ? scene.loading(context.args) : scene.loading)
	const settled = ownLoading ? undefined : context.hold()
	return context.render(element, () => (
		<Game
			scene={scene}
			{...(settled && { onSettled: settled })}
			{...(options?.onLoaded && { onLoaded: options.onLoaded })}
			{...(options?.onFailed && { onFailed: options.onFailed })}
			{...(options?.behind && { behind: true })}
			{...(options?.loading && { loading: options.loading })}
			{...(options?.keepsMusic && { keepsMusic: true })}
			args={context.args}
			goTo={context.goTo}
			scenes={context.scenes}
			runtime={context.runtime}
			{...(context.navigation && { navigation: context.navigation })}
		/>
	))
}

/** Opens a menu (`menuScene`): its own element or component, else the client's screen, over its game where it has one */
export function openMenu(scene: MenuScene, element: HTMLElement, context: SceneOpenContext): () => void {
	return context.render(element, () => <Menu scene={scene} goTo={context.goTo} scenes={context.scenes} context={context} />)
}

/**
 * A menu as its scene says: its own element, its own component, or the client's screen with its title and buttons;
 * over a game scene of its own where it has one (`behind`: a cinematic that loops)
 */
function Menu(props: MenuProps & { context: SceneOpenContext }) {
	const { music } = props.scene
	if (music !== undefined)
		void props.context.runtime
			.mixer()
			.then((mixer) => mixer.setMusic(music === null ? [] : ([music].flat() as string[]), { crossfade: mixer.crossfade }))
	// what it says it leads to fetched ahead, once it is drawn and the page has a moment (`MenuDef.warm`)
	onMount(() => props.scene.warm?.length && void import('./warm').then((module) => module.warmSoon(props.scene.warm!, props.context)))
	const menu = () =>
		hasOwn(props.scene) ? (
			<OwnPiece
				class={`relative h-full ${props.scene.pointerThrough ? 'pointer-events-none' : ''}`}
				data-scene={props.scene.id}
				own={props.scene}
				given={{ scene: props.scene, goTo: props.goTo, scenes: props.scenes }}
			/>
		) : (
			<MenuScreen scene={props.scene} goTo={props.goTo} scenes={props.scenes} />
		)
	return (
		<Show when={props.scene.behind} fallback={menu()}>
			{(behind) => (
				<div
					class='relative h-full'
					data-menu-behind={('scene' in behind() ? (behind() as { scene: GameScene<any> }).scene : (behind() as GameScene<any>)).id}
				>
					<MenuBackdrop behind={behind()} context={props.context} play={playScene} keepsMusic={!!music} />
					<div class={`absolute inset-0 ${props.scene.pointerThrough ? 'pointer-events-none' : ''}`}>{menu()}</div>
				</div>
			)}
		</Show>
	)
}

/**
 * The client's menu: a title, what the game is and its facts where the scene says, over buttons, each going where it says.
 * It comes in as it moves (UX1): the title faded in, the buttons one after another (`Stagger`), and all of it slides off
 * as the menu goes (`classes.motion.leaves`); the app's sounds as it opens, and as a button is pointed at and pressed
 *
 * @beta
 */
export function MenuScreen(props: MenuProps) {
	const sound = useUiSound()
	onMount(() => sound('open'))
	return (
		<main
			class={`grid h-full place-content-center justify-items-center gap-8 px-6 font-text text-foreground ${props.scene.behind ? 'pointer-events-none [&_button]:pointer-events-auto' : 'bg-panel-deep'}`}
			style={props.scene.background ? { background: props.scene.background } : undefined}
			data-scene={props.scene.id}
		>
			<div class={`grid max-w-[520px] animate-hud-in justify-items-center gap-3 text-center ${motion.leaves}`}>
				<h1 class={menuTitle}>{props.scene.title}</h1>
				<Show when={props.scene.description}>{(description) => <Text kind='body'>{description()}</Text>}</Show>
				<Show when={props.scene.details?.length}>
					<dl class='mt-1 grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-left text-[14px]' data-details>
						<For each={props.scene.details}>
							{(detail) => (
								<>
									<dt class='text-muted-foreground'>{detail.label}</dt>
									<dd class='text-foreground'>{detail.value}</dd>
								</>
							)}
						</For>
					</dl>
				</Show>
			</div>
			<Stagger class={`grid gap-3 ${motion.leaves}`} data-menu-buttons {...buttonSounds(sound)}>
				<For each={props.scene.buttons.filter((item) => item.shown?.() ?? true)}>
					{(item) => (
						<Button size='lg' onClick={() => (item.run ? item.run(props.goTo) : props.goTo(item.scene, item.args))}>
							{item.label}
						</Button>
					)}
				</For>
			</Stagger>
		</main>
	)
}
