import type { LoadedGame } from '@v12-engine/client'
import { assembleClient, loadGame, registerGame } from '@v12-engine/client/common'
import { type Game, isGame, startOf } from '@v12-engine/engine'
import type { GameSource } from '@v12-engine/client'
import { prepareGame } from '@v12-engine/client/common'
import type { RuntimeOptions } from '@v12-engine/client'
import { ClientRuntime } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import { Project } from '#editor/editor/project'
import { render } from '@v12-engine/client/kit'
import type { EditorAppProps } from './EditorApp'
import type { EditorSetup } from '#editor/editor/options'
import { EditorApp } from './lazyEditor'

/**
 * What a game's map editor is opened with, on a page
 *
 * @public
 */
export interface OpenEditorOptions extends EditorSetup, Pick<EditorAppProps, 'map' | 'leave' | 'id'>, RuntimeOptions {
	/**
	 * The game whose maps it makes (`createGame`): its rules, its view (fetched as the editor opens) and its start, which
	 * Play here runs where `onStart` is left out. Or one loaded already (`LoadedGame`)
	 */
	game: Game<unknown> | LoadedGame
	/** Where on the page the editor goes: an element, or a selector of one. The editor fills it, so it has a size of its own */
	target: HTMLElement | string
	/**
	 * What the game does once the world of a map being tried is made (Play here), before anyone plays: computer
	 * players, a mission given, the first wave sent. As `launch`'s `onStart`; the game's (`Game.onStart`) when left out
	 */
	onStart?: GameSource['onStart']
	/**
	 * Plays the map being edited another way than `launch` would: makes the game's client itself. `false` for an
	 * editor that only makes maps
	 */
	playHere?: EditorAppProps['playHere'] | false
	/**
	 * Whether maps are kept in the files of a project (a dev server with the `editorFiles` plugin) or in the browser.
	 * Asked of the dev server when left out
	 */
	project?: boolean
	/** Told the editor once it is there, to drive it from code (`editor.dock`, `editor.dropAt`, ...) */
	onLoaded?: (editor: PanelClient) => void
}

/**
 * A map editor opened: what the page holds of it
 *
 * @public
 */
export interface OpenedEditor {
	/** The editor's own element, inside the target */
	readonly element: HTMLElement
	/** The editor, once it is there */
	readonly editor: EditorClient | undefined
	/** Takes the editor off the page */
	dispose(): void
}

/**
 * Opens the map editor of a game on the page: its view, tools and panels, with the map being edited played over it
 * (Play here) as `launch` plays a map.
 *
 *     openEditor({ target: '#editor', game })
 *
 * The game's view is fetched before the editor is drawn (`loadGame`).
 * Maps are kept in the project's files where the page's dev server has the editor's plugin (`editorFiles`), in the
 * browser otherwise. The editor's code is loaded as it opens, not with the page: its element fills a moment after,
 * and `onLoaded` says when the editor is there
 *
 * @public
 */
export function openEditor(options: OpenEditorOptions): OpenedEditor {
	const target = typeof options.target === 'string' ? document.querySelector<HTMLElement>(options.target) : options.target
	if (!target) throw new Error(`openEditor: there is no element "${String(options.target)}" on the page`)
	// what this editor runs with, its own: where it keeps maps, drafts and files in the browser
	const runtime = new ClientRuntime(options)
	const readyGame = (game: Game<unknown> | LoadedGame): Promise<LoadedGame> => {
		if (isGame(game)) return loadGame(game)
		registerGame(game)
		return Promise.resolve(game)
	}
	// the editor's project: said, or asked of the dev server as it opens
	const project = new Project()
	if (options.project !== undefined) project.set(options.project)
	const { game } = options
	const onStart = options.onStart ?? (isGame(game) ? startOf(game) : undefined)
	const element = document.createElement('div')
	element.dataset.vgEditor = game.id
	Object.assign(element.style, { position: 'relative', width: '100%', height: '100%' })
	target.append(element)

	/** The map as it is in the editor, played as `launch` plays a map: the world made from it, the player seated, the game started */
	const playHere: NonNullable<EditorAppProps['playHere']> = async ({ canvas, overlay, root, client, editing, from }) => {
		const loaded = await readyGame(game)
		// the map as the editor has it, its seat, its Data panel's changes, where the editor's view was, its files
		const prepared = await prepareGame({ game: loaded, editing, from, onStart, debug: true })
		return assembleClient(prepared, { ...client, canvas, overlay, root, view: loaded.view, runtime })
	}

	let editor: EditorClient | undefined
	// how the game set its editor up (`EditorSetup`) and which editor it is, handed on as they are
	const {
		target: _target,
		onStart: _onStart,
		playHere: own,
		project: _project,
		storagePrefix: _prefix,
		groundWorker: _ground,
		onLoaded,
		...given
	} = options
	const props: Omit<EditorAppProps, 'game'> = {
		...given,
		runtime,
		project,
		playHere: own === false ? undefined : (own ?? playHere),
		onLoaded(loaded) {
			editor = loaded
			onLoaded?.(loaded)
		}
	}
	let disposed = false
	let unmount = () => {}
	// the game got ready (its view fetched) before the editor is drawn
	void readyGame(game).then((loaded) => {
		if (!disposed) unmount = render(element, EditorApp, { ...props, game: loaded })
	})
	return {
		element,
		get editor() {
			return editor
		},
		dispose() {
			if (disposed) return
			disposed = true
			unmount()
			editor = undefined
			element.remove()
			runtime.dispose()
		}
	}
}
