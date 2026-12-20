/**
 * The game's look (`src/view.ts` draws it): its folder of files and categories, its units' looks, its detail by
 * distance and its environments. Data: the ground's tiles, the blight and the rain are laid in by the view
 */
import type { GameView } from '@v12-engine/client'
import { galleryCharacters } from './gallery'
import type { Unit } from './rules'

/**
 * The look: a unit type is drawn from `parts` (boxes, cylinders, cones, spheres, pyramids) until it has a model, a
 * `.glb` in `public/models/` named by `model` (`{ src: 'scout.glb', scale: 1 }`). `color: 'team'` is its side's colour
 *
 * The shared art has models to start with: `import { characters } from '@v12-engine/assets'` and
 * `model: { src: characters.models.knight, scale: 1 }`, played with KayKit's clips (the client's names by default)
 */
export const look: GameView<Unit> & Required<Pick<GameView<Unit>, 'world'>> = {
	files: {
		// the game's own folder of files (public/games/gallery), with its assets.json: where the map editor takes in files
		// dropped on it, and keeps the categories it makes
		assets: 'games/gallery',
		/**
		 * The game's own categories of files, which the map editor sorts Content, Assets and Place by. A group of the shared
		 * art is one already (Fantasy RTS, Forest…), and so is a folder (`models/props/crate.glb` is of Props); this one
		 * gathers what can be held from two groups. `assetCategory` would say any file's in code
		 */
		assetCategories: [
			{
				id: 'my-weapons',
				name: 'My weapons',
				files: [
					'models/weapons/*',
					'models/weapon-bits/*',
					'models/items/axe_*',
					'models/items/sword*',
					'models/items/claymore.glb',
					'models/items/dagger.glb',
					'models/items/knife.glb',
					'models/items/spear.glb',
					'models/items/scythe.glb',
					'models/items/wooden_bow.glb',
					'models/items/doublesided_hammer.glb'
				]
			}
		]
	},
	units: {
		looks: {
			// the characters of the shared art, as they were made, with the clips each has
			...Object.fromEntries(
				galleryCharacters().map((character) => [
					character.id,
					{
						height: character.height,
						model: { src: character.model, scale: 1, animations: character.clips },
						// while its model loads: a figure in its side's colour
						shapes: [{ shape: 'cylinder', size: [0.6, character.height * 0.7, 0.6], offset: [0, character.height * 0.35, 0], color: 'team' }]
					}
				])
			),
			scout: {
				height: 1.4,
				shapes: [
					{ shape: 'cylinder', size: [0.6, 1, 0.6], offset: [0, 0.5, 0], color: 'team' },
					{ shape: 'sphere', size: [0.45, 0.45, 0.45], offset: [0, 1.2, 0], color: [0.9, 0.8, 0.65] }
				]
			}
		},
		// a line around the character or the building the pointer is over
		hover: { color: [1, 0.85, 0.4], width: 2 }
	},
	world: {
		/**
		 * Detail by distance: what the shared art has made of each model (`npm run lod`) from 40 and 80 cells, a picture of it
		 * past 140, and shadows a level coarser: a generated forest of thirty thousand trees is drawn at the display's rate
		 */
		detail: {
			levels: [{}, { ratio: 0.4, from: 40 }, { ratio: 0.15, from: 80 }, { draw: 'impostor', from: 140 }],
			shadowBias: 1
		},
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
	}
}
