import { errorFields } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import { createSignal, onCleanup, Show } from 'solid-js'
import { Button, Mounted, Spinner, Text } from '#client/ui/kit/index'
import type { LazyScene, Scene, SceneKind, SceneOpenContext, SceneRef, SceneShows, SceneTransition } from './types'
import { useWords } from '#client/ui/words'

/** The scenes fetched, by the lazy scene that fetches each: fetched once */
const loaded = new WeakMap<LazyScene, Promise<Scene>>()

/**
 * A scene whose code is fetched when it is first opened (`LazyScene`): `fetch` is an `import()` of the module that
 * makes it, and what it gives must have the same id. What the scene fetched names (its way out, its buttons) is said
 * here (`names`), so the app checks it is there as it starts, before anything is fetched
 *
 *     lazyScene('dev', 'Dev sandbox', () => import('./dev').then((module) => module.devScene), { names: [home] })
 *
 * @beta
 */
export function lazyScene<A extends object = {}>(
	id: string,
	name: string,
	fetch: () => Promise<Scene<A>>,
	options: { names?: readonly SceneRef<any>[]; kind?: SceneKind; shows?: SceneShows; transition?: SceneTransition } = {}
): LazyScene<A> {
	const scene: LazyScene<A> = {
		id,
		name,
		fetch,
		names: options.names ?? [],
		kind: options.kind,
		shows: options.shows,
		...(options.transition && { transition: options.transition }),
		open: (element, context) => openLazy(scene, element, context)
	}
	return scene
}

/**
 * Whether a scene is fetched as it opens (`lazyScene`)
 *
 * @beta
 */
export const isLazyScene = (scene: Scene): scene is LazyScene => typeof (scene as Partial<LazyScene>).fetch === 'function'

/**
 * The scene itself: a lazy one fetched (once, kept for the next time), any other as it is. A fetch that fails is tried
 * again the next time it is asked for
 *
 * @beta
 */
export function sceneLoaded<A extends object = any>(scene: Scene<A>): Promise<Scene<A>> {
	if (!isLazyScene(scene)) return Promise.resolve(scene)
	let found = loaded.get(scene)
	if (!found) {
		found = scene.fetch().then((made) => {
			if (made.id !== scene.id) throw new Error(`The lazy scene "${scene.id}" loaded a scene of another id, "${made.id}"`)
			return sceneLoaded(made)
		})
		found.catch(() => loaded.delete(scene))
		loaded.set(scene, found)
	}
	return found as Promise<Scene<A>>
}

/**
 * Opens a scene fetched as it opens (`lazyScene`): its name while it comes, then the scene itself in the same place. The
 * scene before is held meanwhile, and on for what the scene itself holds; a fetch that fails says so at once
 */
export function openLazy(scene: LazyScene, element: HTMLElement, context: SceneOpenContext): () => void {
	return context.render(element, () => <Lazy scene={scene} context={context} />)
}

/** A scene fetched as it is opened (`LazyScene`), then shown as itself; said, with a way to try again, when it cannot be */
function Lazy(props: { scene: LazyScene; context: SceneOpenContext }) {
	const words = useWords()
	const [state, setState] = createSignal<{ scene?: Scene; error?: unknown }>({})
	let gone = false
	onCleanup(() => {
		gone = true
	})
	const fetched = props.context.hold()
	const load = () => {
		setState({})
		sceneLoaded(props.scene).then(
			(scene) => !gone && setState({ scene }),
			(error: unknown) => {
				clientLog.error('client', `the scene "${props.scene.id}" did not load`, { scene: props.scene.id, error: errorFields(error) })
				if (!gone) setState({ error })
				fetched()
			}
		)
	}
	load()
	return (
		<Show
			when={state().scene}
			keyed
			fallback={
				<main class='grid h-full place-content-center justify-items-center gap-4 bg-panel-deep font-text text-foreground' data-scene={props.scene.id}>
					{/* its name while its code comes (`LazyScene.name`), not a blank page */}
					<Show when={state().error === undefined}>
						<Text kind='body' data-scene-loading>
							{words.text('ui.scene.loading', { scene: words.text(props.scene.name) })}
						</Text>
						<Spinner />
					</Show>
					<Show when={state().error !== undefined}>
						<Text kind='body'>{words.text('ui.scene.failed', { scene: words.text(props.scene.name) })}</Text>
						<div class='flex gap-3'>
							<Button onClick={load}>{words.text('ui.scene.again')}</Button>
							<Button variant='ghost' onClick={() => props.context.goTo()}>
								{words.text('ui.back')}
							</Button>
						</div>
					</Show>
				</main>
			}
		>
			{(scene) => (
				<Mounted
					class='relative h-full'
					mount={(element) => {
						const undo = scene.open(element, props.context)
						fetched()
						return undo
					}}
				/>
			)}
		</Show>
	)
}
