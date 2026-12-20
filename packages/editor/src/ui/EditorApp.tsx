import { errorFields } from '@v12-engine/engine'
import type { ClientRuntime } from '@v12-engine/client'
import { pageRuntime } from '@v12-engine/client/common'
import { EDITOR_EXTENSION } from './extension'
import { clientLog } from '@v12-engine/client/common'
import { type Accessor, createEffect, createMemo, createSignal, onCleanup, onMount, Show, untrack } from 'solid-js'
import { Portal } from 'solid-js/web'
import { DRAG_TYPE } from './PlacePanel'
import type { EditorTool } from '#editor/editor/tools/types'
import { EditorDock } from './Dock'
import { createOverlays, NUMBER_DRAG_EVENT, OverlayPlaceContext, OverlayRoot, pickFiles } from '@v12-engine/client/kit'
import { type Replay, type WorldSave, createRegistry } from '@v12-engine/engine'
import type { Tokens } from '@v12-engine/client'
import { applyTokens, clearTokens, classicTheme } from '@v12-engine/client/common'
import { editGround, GroundEditor, groundEditing } from './GroundEditor'
import type { LoadedGame } from '@v12-engine/client'
import { EditorClient, type EditorOptions, type MapBeingEdited } from '#editor/editor/EditorClient'
import type { EditorSetup } from '#editor/editor/options'
import { type ConflictChoice, type EditorShell, ShellState } from '#editor/editor/shell'
import { Project } from '#editor/editor/project'
import { ASSET_FILE_TYPES } from '#editor/editor/assets/panelModel'
import { classes } from '@v12-engine/client/kit'
import { GameMount } from '@v12-engine/client/hud'
import type { GameClient, GameRunContext } from '@v12-engine/client'
import { REPLAY_CHECKPOINTS, runGame } from '@v12-engine/client/common'
import { CommandPalette } from './CommandPalette'
import { droppedFromContent } from './Content'
import { DraftsBanner, EditorTour, EmptyMapHint } from './Welcome'
import { Minimap } from './Minimap'
import { ViewCube } from './ViewCube'
import { Lingering } from './Lingering'
import { Shortcuts } from './Shortcuts'
import { EditorDialogs } from './Dialogs'
import { IconsContext } from './icons'
import { MenuBar } from './MenuBar'
import { BottomBar, Rail } from './Rails'
import { ToolOptions } from './ToolOptions'
import { ToolStrip } from './ToolStrip'
import { TuningPanel } from './TuningPanel'
import { moveOldMaps, prepareMap } from '@v12-engine/client/common'
import { follow, uiScaled } from './shared'

/**
 * The look of a game played in the editor: the engine's own, over whatever theme the editor is in. Not its motion,
 * so that what the stylesheet says of it (less, for whoever asked their system for it) still holds
 */
type EditorLook = ReturnType<EditorClient['themeLook']>

const gameLook = (): Partial<Tokens> => Object.fromEntries(Object.entries(classicTheme).filter(([name]) => name !== 'motion'))

/**
 * What a game played over the editor is made on (`EditorAppProps.playHere`)
 *
 * @beta
 */
export interface PlayHereContext extends GameRunContext {
	/** The map as it is in the editor, and how it is to be played */
	editing: MapBeingEdited
	/** A save to go on from, when the game is started again from one (a checkpoint) */
	from?: WorldSave
	/** Starts the game over, here over the editor: for a game that would otherwise open a scene of its own for it */
	restart: (from?: WorldSave) => void
}

/**
 * What the map editor is opened with
 *
 * @beta
 */
export interface EditorAppProps extends EditorSetup {
	/** Which editor it is, by a name of its own: its dock's layout is kept under it. `editor` when left out */
	id?: string
	/** The game whose maps it makes: its rules, and how it looks */
	game: LoadedGame
	/** What the app runs with (`ClientRuntime`): where the editor keeps maps, drafts and files in the browser. The page's when left out */
	runtime?: ClientRuntime
	/**
	 * The project the editor keeps its maps and the game's files in (`Project`): asked of the dev server as the editor
	 * opens, unless it was said (`set`). One of its own when left out
	 */
	project?: Project
	/** A map kept in the browser to open, by its id. A new map when left out */
	map?: string
	/** Plays the map as it is being edited, over the editor: makes the game's client on what it is handed. No Play here without */
	playHere?: (context: PlayHereContext) => Promise<GameClient>
	/**
	 * Plays a replay of the map back over the editor, in the game's place (Play › Replays): makes its client on what it
	 * is handed, with its bar (the client's `watchReplay`, as the app's editor scene hands it). No replays opened without
	 */
	watchReplay?: (replay: Replay, context: GameRunContext) => Promise<GameClient>
	/** The way out of the editor: what its button says, and does. No button without */
	leave?: { label: string; tip?: string; run: () => void }
	/** For an editor that is a scene of an app: how it opens the app's other scenes, and which (`EditorOptions`) */
	goTo?: EditorOptions['goTo']
	/** The app's other scenes, which the editor can open (`EditorOptions.scenes`), without the editor's own */
	scenes?: Omit<NonNullable<EditorOptions['scenes']>, 'editor'>
	/** What the editor asks of this page, in the place of its own: any of the members of `EditorShell` (a dialog of its own, another question before changes are lost) */
	shell?: Partial<EditorShell>
	/** Told the editor once it is there: to drive it from code */
	onLoaded?: (editor: EditorClient) => void
}

/**
 * Said on the editor's element (`data-v12`), and so in the code it is built into: the install test looks for it
 * in what a game's page loads at start, which must not hold the editor (it is loaded as an editor scene opens)
 */
export const EDITOR_MARK = 'v12-editor'

/**
 * The map editor of a game, on the page: its view, with the tools in it; the bar of menus over it, the rails of icons
 * its panels open from at its sides, and the drawer's bar under it; and the game played over it (Play here).
 * Everything of it is inside its element, what floats over it too
 */
export function EditorApp(props: EditorAppProps) {
	const [client, setClient] = createSignal<EditorClient>()
	let root: HTMLElement | undefined
	/**
	 * The theme the editor is in, as its settings say, read again whenever they change: one of its own, whose
	 * variables the stylesheet has, or a game's, its values written onto the page over the one it is made over
	 */
	const look = createMemo(
		() => {
			const loaded = client()
			loaded?.changes.of('prefs')
			return loaded?.themeLook() ?? ({ base: 'dark' } as EditorLook)
		},
		undefined,
		{ equals: (a: EditorLook, b: EditorLook) => a.base === b.base && JSON.stringify(a.tokens) === JSON.stringify(b.tokens) }
	)
	const editorTheme = () => look().base
	/** How big the bars, rails, panels and tool strip are drawn (`EditorPrefs.uiScale`): the variable they are drawn by */
	const uiScale = () => {
		const loaded = client()
		loaded?.changes.of('prefs')
		return loaded?.prefs.uiScale ?? 1
	}
	createEffect(() => {
		const tokens = look().tokens
		if (!root) return
		clearTokens(root)
		if (tokens) applyTokens(root, tokens)
	})
	const [error, setError] = createSignal<string>()
	let canvas!: HTMLCanvasElement
	let overlay!: HTMLCanvasElement
	const id = props.id ?? 'editor'
	// its own tooltips and menus, in its element
	const overlays = createOverlays()
	// what is open over the editor (dialogs, the palette, the tour...): the page's, handed to the editor to say what it asks
	const shellState = new ShellState()
	/**
	 * The game played over the editor, while it is: the map as it was handed over, a save to go on from, and a count that
	 * makes it start again; or a replay of the map's watched in its place (EQ11)
	 */
	const [playing, setPlaying] = createSignal<PlayedNow>()
	/** The game played over the editor, once it is on */
	const [gameClient, setGameClient] = createSignal<GameClient>()
	const playHere = (from?: WorldSave) => {
		const editor = client()
		if (!editor) return
		// from a test point while a game is played here: that game started again from it, on the map as it was handed over
		const now = playing()
		if (now?.editing && from) return setPlaying({ editing: now.editing, from, round: now.round + 1 })
		const editing = editor.plays.playHere({ player: editor.playAs, reveal: editor.playRevealed || undefined })
		if (!editing) return
		editor.plays.pause()
		editor.plays.watching = undefined
		setPlaying({ editing, from, round: (now?.round ?? -1) + 1 })
	}
	/** A replay of the map watched in the game's place, in the place of a game played here (EQ11) */
	const watchReplay = (replay: Replay, name: string) => {
		const editor = client()
		if (!editor) return
		const now = playing()
		if (!now) editor.plays.pause()
		editor.plays.watching = name
		editor.changes.mark('play')
		setPlaying({ replay: { replay, name }, round: (now?.round ?? -1) + 1 })
	}
	const stop = () => {
		const editor = client()
		setGameClient(undefined)
		setPlaying(undefined)
		if (!editor) return
		editor.played = undefined
		editor.plays.watching = undefined
		editor.inspecting = undefined
		editor.plays.resume()
		editor.changes.mark('play', 'inspected')
	}
	const played: PlayedHere = {
		playing,
		gameClient,
		stop,
		loaded: (game) => {
			const editor = client()!
			setGameClient(game)
			// the bar's pause, step and stop speak to it; the Hierarchy and the Inspector look at its world
			editor.played = game
			// what was changed of the game's data since the editor opened: the game was made of it as it was then (not
			// into a replay, which plays what was)
			if (!playing()?.replay) editor.data.played(game)
			editor.changes.mark('play', 'data')
		},
		restart: (from) => {
			const now = playing()
			if (now) setPlaying({ ...now, from, round: now.round + 1 })
		}
	}
	/** The page's file dialog, for a map to open */
	/** What the editor asks of this page: all of it done here, handed to the editor once */
	const shell: EditorShell = {
		// a right click's menu, drawn by the kit, over the editor
		openMenu: (at, items) => void overlays.openMenu(at, items),
		toast: (message, options) => void overlays.toast(message, options),
		openDialog: (id, ...args) => shellState.open(id, ...args),
		// the kit's question, not the browser's: that one stops the page, its frames and its sounds, while it waits (RV65)
		confirmDiscard: () =>
			overlays.confirm({
				title: 'Leave the changes?',
				message: 'The map has changes that are not saved',
				yes: 'Leave them',
				no: 'Keep editing',
				danger: true
			}),
		pickFile: () =>
			void pickFiles({ accept: '.json,.vgmap,application/json,application/zip' }).then(([picked]) => {
				const shown = client()
				if (picked && shown) void shown.mayDiscard().then((may) => (may ? shown.mapFiles.importFile(picked) : undefined))
			}),
		// models, pictures and sounds to take in: into the Assets panel, as if dropped on it
		pickAssets: () => void pickFiles({ accept: ASSET_FILE_TYPES, multiple: true }).then((files) => client()?.importFiles(files)),
		// the map's file changed on disk since it was opened: the person says what to keep
		resolveConflict: async (name) =>
			(await overlays.openDialog({
				title: `${name} changed on disk`,
				message: 'Since this map was opened, its file was changed by something else: a pull, another editor. What should be kept?',
				buttons: [
					{ label: 'Load theirs', value: 'theirs' },
					{ label: 'Save as another file', value: 'copy' },
					{ label: 'Keep mine', value: 'mine', variant: 'danger' }
				]
			})) as ConflictChoice | undefined,
		revealFold: (fold) => shellState.folds.reveal(fold),
		element: () => root,
		leave: props.leave,
		...(props.playHere && { playHere, stop }),
		...(props.playHere && props.watchReplay && { watchReplay }),
		...props.shell
	}
	const place = {
		overlays,
		get mount() {
			return root
		}
	}

	onMount(() => {
		// a number field dragged (its number told at each pixel): one step of the history
		const dragged = (event: Event) => {
			const editing = client()
			if (!editing) return
			if ((event as CustomEvent<string>).detail === 'start') editing.doc.begin('A number dragged')
			else editing.endEdit()
		}
		root?.addEventListener(NUMBER_DRAG_EVENT, dragged)
		onCleanup(() => root?.removeEventListener(NUMBER_DRAG_EVENT, dragged))
		// the editor's project: what it was given, or its own
		const project = props.project ?? new Project()
		let loaded: EditorClient | undefined
		let gone = false
		const open = async () => {
			// whether maps are kept in a project's files or in the browser: asked of the dev server, once
			await project.find()
			await project.findFolder(props.game.id)
			// maps kept the old way, in localStorage, moved where they take no room from the rest; the one opened read ahead
			const runtime = props.runtime ?? pageRuntime
			await moveOldMaps(runtime.storage).catch(() => 0)
			if (props.map) await prepareMap(props.map, runtime.storage)
			// the editor's stage on its canvas: the renderer, with the loop and the clock under an engine's names
			const stage = await (await import('#editor/lite/index')).createEditorStage({ canvas, runtime })
			if (gone) {
				stage.dispose()
				return
			}
			// how the game set its editor up, as it was given (`EditorSetup`), then what this page makes of it
			const {
				id: _id,
				game,
				map,
				playHere: _play,
				watchReplay: _watch,
				leave: _leave,
				goTo,
				scenes,
				shell: _shell,
				onLoaded: _loaded,
				...setup
			} = props
			loaded = new EditorClient({
				...setup,
				runtime,
				project,
				canvas,
				stage,
				overlay,
				rules: game.rules,
				registry: createRegistry(game.rules),
				view: game.view,
				mapId: map,
				goTo,
				scenes: { editor: id, play: scenes?.play, sandbox: scenes?.sandbox, list: scenes?.list },
				shellState,
				shell,
				editorExtension: EDITOR_EXTENSION
			})
			loaded.start()
			setClient(loaded)
			props.onLoaded?.(loaded)
		}
		open().catch((reason) => {
			clientLog.error('editor', 'the map editor could not be opened', { error: errorFields(reason) })
			setError(reason instanceof Error ? reason.message : String(reason))
		})
		onCleanup(() => {
			gone = true
			loaded?.dispose()
		})
	})

	// the scene: the view and what is drawn over it, put in the middle panel of the dock once there is one
	let scene!: HTMLDivElement
	return (
		<main
			class={classes.page()}
			data-vg
			data-theme='editor'
			data-v12={EDITOR_MARK}
			// its look as its settings say (`EditorPrefs.theme`): the stylesheet's variables for each (`tailwind.css`)
			data-editor-theme={editorTheme()}
			style={{ '--editor-ui-scale': String(uiScale()) }}
			ref={(element) => (root = element)}
			// files from the computer, dropped anywhere on the editor: taken in, into the Assets panel (where that panel or
			// another took them first, it said so: not taken twice)
			onDragOver={(event) => {
				if (!event.dataTransfer?.types.includes('Files') || event.defaultPrevented) return
				event.preventDefault()
				event.dataTransfer.dropEffect = 'copy'
			}}
			onDrop={(event) => {
				if (!event.dataTransfer?.types.includes('Files') || event.defaultPrevented) return
				event.preventDefault()
				// the files as they are now: what the drop carried is not kept past it
				client()?.importFiles([...event.dataTransfer.files])
			}}
		>
			<div
				ref={scene}
				class='@container absolute inset-0 overflow-hidden bg-black'
				onDragOver={(event) => {
					if (event.dataTransfer?.types.includes(DRAG_TYPE)) {
						event.preventDefault()
						event.dataTransfer.dropEffect = 'copy'
					}
				}}
				onDrop={(event) => {
					const carried = event.dataTransfer?.getData(DRAG_TYPE)
					if (!carried) return
					event.preventDefault()
					if (client()?.dropAt(JSON.parse(carried) as EditorTool, event.clientX, event.clientY)) droppedFromContent(client()!)
				}}
			>
				<canvas class={classes.pageView()} ref={canvas} tabindex='0' />
				<canvas class={classes.pageOverlay()} ref={overlay} />
			</div>
			<Show when={client()} fallback={<div class={classes.loading()}>{error() ?? 'Preparing the editor'}</div>}>
				{(loaded) => {
					// the editor's client is set once: given as it is, as the game's is (`GameMount`)
					const client = untrack(loaded)
					return (
						<OverlayPlaceContext.Provider value={place}>
							<EditorHud
								client={client}
								watchReplay={props.watchReplay}
								playHere={props.playHere}
								played={played}
								scene={scene}
								dockKey={`editor-layout:${id}`}
							/>
							<OverlayRoot overlays={overlays} mount={root} />
						</OverlayPlaceContext.Provider>
					)
				}}
			</Show>
		</main>
	)
}

/**
 * What is played over the editor: the map as it was handed over (Play here), a save to go on from, and a count that
 * makes it start again; or a replay of the map's, by its name (EQ11)
 */
interface PlayedNow {
	editing?: MapBeingEdited
	from?: WorldSave
	replay?: { replay: Replay; name: string }
	round: number
}

/** The game played over the editor (Play here), as the editor's page keeps it */
interface PlayedHere {
	/** While it is: the map as it was handed over, a save to go on from, and a count that makes it start again */
	playing: Accessor<PlayedNow | undefined>
	/** Once it is on */
	gameClient: Accessor<GameClient | undefined>
	stop: () => void
	/** Inside the game: starting it again stays here, over the editor, on the map as it was handed over */
	restart: (from?: WorldSave) => void
	loaded: (game: GameClient) => void
}

function EditorHud(props: {
	client: EditorClient
	watchReplay: EditorAppProps['watchReplay']
	playHere: EditorAppProps['playHere']
	played: PlayedHere
	scene: HTMLElement
	dockKey: string
}) {
	const { playing, gameClient, stop, restart, loaded } = props.played
	const client = follow(props.client, 'map', 'view', 'registries')
	// the map shown while it is played, to be edited (EQ10): the game plays on out of sight
	const mapShown = () => follow(props.client, 'play')().plays.mapShown
	// the page's title: the project's and the map's names, as long as the editor is open
	const pageTitle = document.title
	createEffect(() => (document.title = `${client().registry.module?.name ?? 'Map editor'} | ${client().map.name}`))
	onCleanup(() => (document.title = pageTitle))
	return (
		<IconsContext.Provider value={() => client().icons}>
			{/* the bar of menus, the rails at the sides with the dock (the scene, and what is docked) between them, the drawer's bar */}
			<div class='absolute inset-0 flex flex-col' data-editor-shell>
				<MenuBar client={props.client} />
				<div class='flex min-h-0 flex-1'>
					<Show when={!client().panelsHidden}>
						<Rail client={props.client} side='left' />
					</Show>
					<EditorDock client={props.client} scene={props.scene} key={props.dockKey} />
					<Show when={!client().panelsHidden}>
						<Rail client={props.client} side='right' />
					</Show>
				</div>
				<Show when={!client().panelsHidden}>
					<BottomBar client={props.client} />
				</Show>
			</div>
			<Portal mount={props.scene}>
				{/* in the scene, over the view: the tools and what the picked one is set to, the minimap, the drafts to take up */}
				<div class='pointer-events-none absolute inset-0'>
					<div class={`pointer-events-none absolute inset-0 ${uiScaled}`}>
						<ToolStrip client={props.client} />
						<ToolOptions client={props.client} />
					</div>
					<Minimap client={props.client} />
					<ViewCube client={props.client} />
					<EmptyMapHint client={props.client} />
					<DraftsBanner client={props.client} />
				</div>
			</Portal>
			<div class='pointer-events-none absolute inset-0 z-20'>
				<Lingering when={props.client.shellState.shortcutsShown}>
					{(open) => (
						<Shortcuts
							client={props.client}
							open={open()}
							close={() => ((props.client.shellState.shortcutsShown = false), props.client.changes.mark('dialog'))}
						/>
					)}
				</Lingering>
				<Lingering when={props.client.shellState.paletteOpen}>{(open) => <CommandPalette client={props.client} open={open()} />}</Lingering>
			</div>
			<EditorDialogs client={props.client} />
			<Lingering when={!!groundEditing()}>
				{(open) => <GroundEditor client={props.client} subject={groundEditing()!} open={open()} onClose={() => editGround(undefined)} />}
			</Lingering>
			<EditorTour client={props.client} />
			{/* the game played here, in the place of the scene: the bar with its pause, step and stop, and the panels, stay around it */}
			<Portal mount={props.scene}>
				<Show when={playing()} keyed>
					{(game) => (
						<div
							class={mapShown() ? 'pointer-events-none invisible absolute inset-0 z-30' : 'absolute inset-0 z-30 bg-black'}
							data-played-here
							data-map-shown={mapShown() || undefined}
							ref={(element) => applyTokens(element, gameLook())}
						>
							{/* the game in its own look, not the editor's */}
							<GameMount
								run={runGame({
									name: game.replay ? `${props.client.map.name}: the replay ${game.replay.name}` : props.client.map.name,
									load: async (context) => {
										// a replay of the map's: played back as a watcher saw it, with its bar (the client's, as its scene has it)
										if (!game.replay) return props.playHere!({ ...context, editing: game.editing!, from: game.from, restart })
										return props.watchReplay!(game.replay.replay, context)
									},
									// what is played here is recorded, and kept with the map as it is stopped (EQ11): not a replay watched
									...(!game.replay && {
										replays: { keep: (replay) => void props.client.plays.keepReplay(replay), checkpoints: REPLAY_CHECKPOINTS }
									}),
									leave: { label: 'Stop: back to the editor', run: stop },
									restart,
									back: { label: 'Back to the editor', run: stop },
									// a game played here, whose rules throw: it ends there and the player is told, as in a scene
									errorPolicy: 'end',
									onLoaded: loaded
								})}
							/>
							<Show
								when={
									props.client.shellState.tuningOpen && gameClient() && (gameClient()!.session.registry.tunables.length || props.client.project.has())
								}
							>
								<TuningPanel
									game={gameClient()!}
									editor={props.client}
									onClose={() => ((props.client.shellState.tuningOpen = false), props.client.changes.mark('dialog'))}
								/>
							</Show>
						</div>
					)}
				</Show>
			</Portal>
		</IconsContext.Provider>
	)
}
