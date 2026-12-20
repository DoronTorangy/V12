import { createRegistry, generateMap, type GeneratorOptions, type MapGenerator, mapGeneratorWorker, type NavigationWorkerLike } from '@v12-engine/engine'
import { createSignal, type JSX } from 'solid-js'
import type { LoadedGame } from '#client/client/game'
import { mapPictureUrl } from '#client/client/mapPictureUrl'
import { GeneratorForm, type GeneratorFormState } from '#client/ui/GeneratorForm.tsx'
import { Button, render, ScrollArea } from '#client/ui/kit/index'
import { menuTitle } from '#client/ui/kit/classes'
import { type Scene, type SceneRef } from './types'
import { useWords } from '#client/ui/words'

/**
 * What a scene of a random map is made with (`randomMapScene`)
 *
 * @beta
 */
export interface RandomMapSceneOptions {
	/** The scene's id: `random-map` when left out */
	id?: string
	/** What the scene is called in the list of scenes */
	name?: string
	/** What is over the form: `A random map` when left out */
	title?: string
	/** The game whose rules, view and generator the random map is made and played with */
	game: LoadedGame
	/** The generator: the game's own (`Rules.generator`) when left out */
	generator?: MapGenerator
	/**
	 * What makes the worker the preview's maps are made in, so that the form does not stop the page while one is made: a
	 * worker whose file serves the game's generator (`serveMapGenerator(rules)`), made as the project's bundler wants it,
	 * `() => new Worker(new URL('./generate.worker.ts', import.meta.url), { type: 'module' })`. Made as the first map is
	 * asked for. This thread when left out, and where `generator` is given (a worker knows only the game's own)
	 */
	generatorWorker?: () => NavigationWorkerLike
	/** The scene of the game it plays the map in (a `gameScene`): handed the generator's options as `SceneArgs.generated` */
	play: SceneRef
	/** What the form starts at: 128 a side, two players, no symmetry, the parameters' defaults, when left out */
	initial?: Partial<GeneratorOptions>
	/** The button back out: what it says (`Back`), and the scene it goes to (the list of scenes when left out) */
	back?: { label?: string; scene?: SceneRef }
}

/**
 * A scene of a random map (world plan G3): the game's generator in its form (`GeneratorForm`: the size, players,
 * symmetry, seed and its parameters, with a preview of the map it makes), and Play, which opens the game's scene
 * (`play`) with the options (`SceneArgs.generated`): the game scene makes the same map of them, as a seed always
 * does. What a start menu's Random map goes to
 *
 *     randomMapScene({ game, play, back: { scene: home } })
 *
 * @beta
 */
export function randomMapScene(options: RandomMapSceneOptions): Scene {
	const id = options.id ?? 'random-map'
	const generator = options.generator ?? options.game.rules.generator
	if (!generator) throw new Error(`randomMapScene: ${options.game.rules.name} has no generator of maps (Rules.generator), and none was given`)
	const registry = createRegistry(options.game.rules)
	const inWorker = options.generatorWorker && !options.generator ? mapGeneratorWorker(options.generatorWorker) : undefined
	/** What the scene was set to last, for the next time it opens */
	let lastOptions: Omit<GeneratorOptions, 'seed'> | undefined
	return {
		id,
		name: options.name ?? 'A random map',
		names: options.back?.scene ? [options.play, options.back.scene] : [options.play],
		open(element, { goTo }) {
			// in a root of its own, under where it is opened for its words (the app's)
			return render(element, RandomMapScreen, {
				title: options.title ?? 'ui.random.title',
				form: {
					rules: options.game.rules,
					generator,
					generate: (asked: GeneratorOptions) => (inWorker ? inWorker(asked) : generateMap(generator, asked, registry)),
					picture: (map) => mapPictureUrl(map, registry, options.game.view, 256, { doodads: true }),
					initial: { ...options.initial, ...lastOptions }
				},
				play: (asked: GeneratorOptions) => {
					lastOptions = { width: asked.width, depth: asked.depth, players: asked.players, symmetry: asked.symmetry, params: { ...asked.params } }
					goTo(options.play, { generated: asked })
				},
				back: { label: options.back?.label ?? 'ui.back', run: () => goTo(options.back?.scene) }
			})
		}
	}
}

/**
 * The client's screen of a random map: a title, the generator's form, Play and the way back
 *
 * @beta
 */
export function RandomMapScreen(props: {
	title: string
	form: Omit<Parameters<typeof GeneratorForm>[0], 'onState'>
	play: (options: GeneratorOptions) => void
	back: { label: string; run: () => void }
}): JSX.Element {
	const words = useWords()
	const [state, setState] = createSignal<GeneratorFormState>()
	// the seed the map shown came out of: a seed with a problem goes on to the next, and Play plays what is shown
	const played = () => {
		const now = state()
		if (now) props.play(now.made && !now.making ? { ...now.options, seed: now.made.seed } : now.options)
	}
	return (
		<ScrollArea class='h-full bg-panel-deep font-text text-foreground'>
			<main class='grid min-h-full place-content-center justify-items-center gap-6 px-6 py-8' data-scene='random-map'>
				<h1 class={menuTitle}>{words.text(props.title)}</h1>
				<div class='panel w-[min(640px,calc(100vw-48px))] p-5'>
					<GeneratorForm {...props.form} onState={setState} />
				</div>
				<div class='flex gap-3'>
					<Button size='lg' onClick={() => props.back.run()}>
						{words.text(props.back.label)}
					</Button>
					<Button size='lg' variant='primary' disabled={!state()?.made} onClick={played} data-random-play>
						{words.text('ui.random.play')}
					</Button>
				</div>
			</main>
		</ScrollArea>
	)
}
