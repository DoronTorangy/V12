/**
 * How the game looks and sounds (`GameView`): the client's, fetched as the page first plays the game
 * (`game.view(() => import('./view'))` in `src/game.ts`): nothing of it is in what a server, a test or a worker reads
 */
import { type GameView, hotView, liteView, presetView, type UnitVisual } from '@v12-engine/client'
import { characters } from '@v12-engine/assets'
import type { Unit } from './rules'

/**
 * The look: a unit type is drawn from `parts` (boxes, cylinders, cones, spheres, pyramids) until it has a model, a
 * `.glb` in `public/models/` named by `model` (`{ src: 'scout.glb', scale: 1 }`). `color: 'team'` is its side's colour
 *
 * The shared art has models to start with: `import { characters } from '@v12-engine/assets'` and
 * `model: { src: characters.models.knight, scale: 0.6 }` (played with its own clips)
 *
 * `presetView` lays in the client's ready-made looks under what the view says of its own: the rain and snow (its map
 * has some), a building's rally flag, the glow over a unit with a buff and the looks of the engine's tiles
 */
const look: GameView<Unit> = presetView({
	world: {
		// trees and scenery in front of the player's own units faded out (`seeThrough`): who for, how, how much
		seeThrough: {},
		/**
		 * Looks by name to start a map from: the map editor's Look panel puts one on a map (Preset), a scene plays a map with
		 * one (`gameScene({ environment: 'dusk' })`), the rules change to one (`world.setEnvironment(view.world.environments.storm,
		 * { over: 20 })`). Each is a `MapEnvironment`: sky, light, mist, wind, clouds, weather, water
		 */
		environments: {
			dusk: {
				sky: [0.55, 0.42, 0.5],
				clouds: { cover: 0.4, color: [1, 0.8, 0.7] },
				light: { sunUp: 12, sunAround: 250, sunColor: [1, 0.62, 0.42], sun: 1, ambient: 0.45, ambientColor: [0.8, 0.7, 0.9] },
				fog: { start: 60, end: 200 },
				mist: { ground: { base: 0, top: 2, density: 0.25 } }
			},
			storm: {
				sky: [0.3, 0.33, 0.38],
				clouds: { cover: 0.9, color: [0.55, 0.57, 0.6] },
				cloudLayer: { height: 18, cover: 0.7, opacity: 0.55, shadows: 0.5 },
				light: { sun: 0.7, ambient: 0.5 },
				wind: { around: 70, strength: 0.8, gusts: 0.6 },
				weather: { kind: 'rain', amount: 0.9, splashes: 0.6 },
				fog: { start: 40, end: 140 }
			}
		}
	},
	/*
	 * How hits feel (`feel`): the struck flashes and flinches, a pause on a critical strike or a kill, a streak behind a
	 * melee swing, a shake for what is big. On as it comes; each piece takes its own values or `false`, and `feel: false`
	 * turns it all off: `feel: { hitStop: false, trails: { color: [1, 0.9, 0.6] } }`
	 */
	units: {
		looks: {
			scout: {
				// once it has a model with several attack clips, they take turns, never the same twice running:
				// `attacks: [{ clip: ['Attack_1', 'Attack_2'], order: 'random', crit: 'Attack_Big' }]` (`UnitLook.attacks`)
				height: 1.4,
				shapes: [
					{ shape: 'cylinder', size: [0.6, 1, 0.6], offset: [0, 0.5, 0], color: 'team' },
					{ shape: 'sphere', size: [0.45, 0.45, 0.45], offset: [0, 1.2, 0], color: [0.9, 0.8, 0.65] }
				]
			},
			// the shared art's knight: drawn as copies of one mesh, its clips baked, beyond 25 cells or off the screen, with a
			// skeleton of its own nearer while it is in view (`UnitLook.baked` says otherwise). The shapes are what shows
			// until the model has loaded
			footman: {
				height: 1.8,
				model: { src: characters.models.knight, scale: 0.7 },
				shapes: [
					{ shape: 'box', size: [0.62, 1, 0.42], offset: [0, 0.5, 0], color: 'team' },
					{ shape: 'sphere', size: [0.42, 0.42, 0.42], offset: [0, 1.22, 0], color: [0.75, 0.77, 0.8] }
				]
			}
		}
	},
	ground: {
		/**
		 * How each tile of the ground (`tiles` in src/rules.ts) looks: a colour (the minimap's, and the ground's until its picture comes)
		 * and a picture repeated over the ground. A picture is a file in `public/textures/` by its path there, or made in
		 * code with no file: `pattern: 'grass'` (grass, gravel, rock, cobbles, planks, ice, lava… fifteen), with a `recipe` (a second
		 * colour, specks, how strong, and the pattern's own parameters: `params: { seams: 1.2 }`), or a pattern of the
		 * game's own (`patterns: { cobbles: definePattern({ name, params, shade }) }` on the view, then `pattern: 'cobbles'`;
		 * the map editor offers it with a slider for each parameter)
		 */
		// the road as gravel of a colour of its own, over the client's looks of the engine's tiles (made in code, no files)
		tiles: { road: { color: [0.55, 0.52, 0.47], pattern: 'gravel' } }
	}
})

/** The view, and the units' looks as the renderer draws them (`liteView`'s `visuals`): the same objects, which are data */
export const view: GameView<Unit> = liteView(look, { visuals: look.units.looks as Record<string, UnitVisual> })

// saved while it runs (npm run dev): the game and the editor open take its new look, with no new page
if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'test-game', view, module?.view))
