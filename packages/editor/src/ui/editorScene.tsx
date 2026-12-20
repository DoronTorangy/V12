import { render } from 'solid-js/web'
import { runWithOwner } from 'solid-js'
import type { LoadedGame } from '@v12-engine/client'
import type { WorldSave } from '@v12-engine/engine'
import { showForTests } from '@v12-engine/client/common'
import type { AppEditorScene, GoTo, Scene, SceneOpenContext, SceneRef } from '@v12-engine/client/app'
import { isGameScene, isLazyScene, sceneKind, sceneLoaded, watchReplay } from '@v12-engine/client/app'
import type { EditorSceneInfo, EditorSetup } from '#editor/editor/options'
import { EditorApp } from './lazyEditor'
import { editorTestHandle } from '#editor/editor/testHandles'

/**
 * The map editor as a scene of the app (`editorScene`): a page of its own, not a game
 *
 * @beta
 */
export interface EditorSceneDef extends EditorSetup, Pick<AppEditorScene, 'id' | 'name' | 'game'>, Partial<Pick<AppEditorScene, 'exit' | 'play'>> {
	/** The game whose maps it makes: its rules, and how it looks */
	game: LoadedGame
	/** The scene its Sandbox button opens the map in, given `{ map }`, as `play` (from `AppEditorScene`) its Play. No button when left out */
	sandbox?: SceneRef
}

/**
 * The map editor as a scene of an app (`startApp`): it plays its maps in the scene it names (`play`, Play here over the
 * editor), and leaves where `exit` says, to the list of scenes otherwise. Its code is fetched as it is first opened. A
 * scene of the app like any of a game's own (`Scene`); `appScenes` makes one with it
 *
 *     startApp({ target: '#game', scenes: [menu, play, editorScene({ id: 'editor', name: 'Map editor', game, play })] })
 *     appScenes({ game, maps, editor: editorScene })
 *     appScenes({ game, maps, editor: (scene) => editorScene({ ...scene, extensions: [waves] }) })
 *
 * @public
 */
export function editorScene(def: EditorSceneDef): Scene {
	return {
		id: def.id,
		name: def.name,
		kind: 'editor',
		names: [def.exit?.scene, def.play, def.sandbox].filter((named) => named !== undefined),
		// a root of its own, owned by nothing, that lives until the scene is left; the scene before held until it is on
		open: (element, context) => {
			const ready = context.hold()
			return runWithOwner(null, () => render(() => <EditorSceneView def={def} ready={ready} {...context} />, element))!
		}
	}
}

/**
 * What the Project panel says of a scene: one fetched as it opens that does not say what it is is fetched to tell (the
 * panel is open to read the whole app), and is told as a screen where that fails
 */
async function sceneInfo(scene: Scene): Promise<EditorSceneInfo> {
	const known = scene.kind === undefined && isLazyScene(scene) ? await sceneLoaded(scene).catch(() => scene) : scene
	return { id: scene.id, name: scene.name, kind: sceneKind(known), ...scene.shows, ...known.shows }
}

/** The map editor as a scene of the app: it plays its maps in the scenes the app has for that, and leaves to the list of scenes */
function EditorSceneView(props: { def: EditorSceneDef; ready: () => void } & SceneOpenContext) {
	const { def, goTo } = props
	// how the game set its editor up (`EditorSetup`), handed on as it is
	const { id, name: _name, game, exit: _exit, play: _play, sandbox: _sandbox, ...setup } = def
	// a game scene, or a lazy one fetched as Play here first plays (a game scene then, else no Play here)
	const found = def.play === undefined ? undefined : props.scenes.find(def.play.id)
	const play = found && (isGameScene(found) || isLazyScene(found)) ? found : undefined
	return (
		<EditorApp
			{...setup}
			id={id}
			game={game}
			runtime={props.runtime}
			map={props.args.map}
			goTo={goTo}
			scenes={{
				play: def.play?.id,
				sandbox: def.sandbox?.id,
				list: () => Promise.all(props.scenes.all().map(sceneInfo))
			}}
			sandboxCheck={def.sandboxCheck}
			leave={
				def.exit
					? { label: def.exit.label, run: () => goTo(def.exit!.scene) }
					: { label: 'Scenes', tip: 'Back to the list of scenes', run: () => goTo() }
			}
			// the scene that plays the editor's maps, on the map as it is being edited: starting it again stays over the
			// editor, anything else it opens leaves the editor
			playHere={
				play &&
				(async ({ canvas, overlay, root, client, editing, from, restart }) => {
					const loaded = await sceneLoaded(play)
					if (!isGameScene(loaded)) throw new Error(`The scene "${play.id}" that plays the editor's maps is not a game`)
					return loaded.load({
						canvas,
						overlay,
						root,
						client,
						args: { editing, from },
						scenes: props.scenes,
						runtime: props.runtime,
						goTo: ((scene?: string | SceneRef<object>, args?: { from?: WorldSave }) =>
							(typeof scene === 'string' ? scene : scene?.id) === play.id ? restart(args?.from) : goTo(scene as string, args)) as GoTo
					})
				})
			}
			// a replay of a map, played back over the editor as the app's replay scene plays one (EQ11)
			watchReplay={(replay, { canvas, overlay, client }) => watchReplay(replay, { game, canvas, overlay, client })}
			onLoaded={(editor) => {
				if (editor.runtime.dev) (window as any).editor = editor
				showForTests('editor', editorTestHandle(editor))
				props.ready()
			}}
		/>
	)
}
