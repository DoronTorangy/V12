/**
 * The world a menu's stage is in: the place's small map (`scripts/maps/menu-*.ts`) played as a scene that is only a cinematic,
 * with the game's look and the stage's renderer over it, at the hour and in the weather the map says. The game's code is
 * fetched as the scene first plays, so that the page shows at once
 */
import type { GameView, LiteRendererFactory, SoundDef } from '@v12-engine/client'
import { asGameScene, cinematicScene, type GameScene } from '@v12-engine/client/app'
import type { GameMap } from '@v12-engine/engine'
import { type Place, Stage } from './stage'

/** The menus' own sounds: heard as they are wherever the camera stands */
const pressed: SoundDef = { bus: 'interface', reach: 4000, pitch: [0.94, 1.06] }
const SOUNDS: Record<string, SoundDef> = Object.fromEntries(
	['press-wood', 'press-stone', 'press-iron', 'page', 'hover', 'back', 'bell', 'lamp-lit'].map((name) => [name, pressed])
)

/**
 * The game's look for a stage: its own, the stage's things drawn in it, the menus' sounds beside the game's. A place has no
 * units of the game on it (its figures bring their own models), so no unit's model or sound is waited for: only its own sounds
 */
function withStage(view: GameView, renderer: LiteRendererFactory, fights: boolean): GameView {
	const lite = (view as { lite?: { renderers?: LiteRendererFactory[] } }).lite ?? {}
	return {
		...view,
		// (nothing paints a menu's land: the pictures of the few tiles it has, and no more)
		ground: { ...view.ground, load: [] },
		files: { ...view.files, later: Object.keys(view.units?.looks ?? {}) },
		// (where somebody shows how they fight, the game's own sounds are there too, each fetched when it is first heard)
		sounds: {
			music: view.sounds?.music ?? [],
			defs: fights ? { ...view.sounds?.defs, ...SOUNDS } : SOUNDS,
			...(fights && { preload: (name: string) => name in SOUNDS })
		},
		lite: { ...lite, renderers: [...(lite.renderers ?? []), renderer] }
	} as GameView
}

/** A place's stage, and the scene of the world it is in. Its map by its id, or by what says which one each time the world is put up */
export function stageOf(place: Place, map: string | (() => string)): { stage: Stage; world: GameScene } {
	let loaded: GameMap | undefined
	const stage = new Stage(place, () => {
		if (!loaded) throw new Error(`The map of "${place.id}" is read as its world loads`)
		return loaded
	})
	const id = `menu-${place.id}-world`
	const world = asGameScene({
		id,
		name: place.id,
		replays: false,
		async load(context) {
			const [{ game: made }, { maps }, { loadGame }] = await Promise.all([import('../../game'), import('../../maps'), import('@v12-engine/client')])
			const game = await loadGame(made)
			const land = await maps[typeof map === 'string' ? map : map()]()
			loaded = land
			const scene = cinematicScene({
				id,
				game,
				map: () => structuredClone(land),
				view: (view) => withStage(view, stage.renderer, !!place.fights),
				cinematic: stage.cinematic,
				skippable: false,
				play: { letterbox: false },
				// it never ends by itself; leaving the menu takes it away
				then: () => {}
			})
			return scene.load(context)
		}
	})
	return { stage, world }
}
