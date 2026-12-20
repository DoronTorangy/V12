/**
 * How the game looks (`GameView`): the client's, fetched as the page first plays the game. The shared units' looks,
 * environments and each category's looks (`examples/looks.ts`); the client's ready-made looks under them
 * (`presetView`); and, once an example's own look is laid over it, the units drawn as the renderer draws them and the
 * layers of cells where it reads them (`shell/liteLook.ts`, `registry.finish`). What a look takes from the renderer
 * (grass, the links, the marks on the ground, a hook on every frame) is said first (`examples/common/drawnLite.ts`)
 */
// the renderer's parts of the looks, said before any category's looks are read (`examples/common/drawn.ts`)
import './examples/common/drawnLite'
import { type GameView, hotView, presetView } from '@v12-engine/client'
import { sharedLooks } from './examples/common/looks'
import { categoryLooks } from './examples/looks'
import { liteLook } from './shell/liteLook'
import { registry } from './shell/registry'

const shared: GameView = presetView({
	world: {
		// trees and scenery in front of the player's own units faded out
		seeThrough: {},
		// looks by name an example can play its map with (`ExampleDef.environment`)
		environments: {
			dusk: {
				sky: [0.55, 0.42, 0.5],
				clouds: { cover: 0.4, color: [1, 0.8, 0.7] },
				light: { sunUp: 12, sunAround: 250, sunColor: [1, 0.62, 0.42], sun: 1, ambient: 0.45, ambientColor: [0.8, 0.7, 0.9] },
				fog: { start: 60, end: 200 },
				mist: { ground: { base: 0, top: 2, density: 0.25 } }
			},
			night: {
				sky: [0.05, 0.07, 0.14],
				light: { sunUp: 35, sunAround: 200, sunColor: [0.55, 0.65, 1], sun: 0.35, ambient: 0.25, ambientColor: [0.35, 0.4, 0.7] },
				fog: { start: 40, end: 160 }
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
	units: { looks: sharedLooks }
})

/** The look every example starts from: the shared one, with each category's laid over it in the list's order */
export const view: GameView = liteLook(categoryLooks.reduce((made, each) => each.view?.(made) ?? made, shared))

// each example's own look and controls, by its id, where its scene finds them as it opens; and the last word on it
registry.looks = Object.assign({}, ...categoryLooks.map((each) => each.looks ?? {}))
registry.finish = liteLook

// saved while it runs (npm run dev): the game and the editor open take its new look, with no new page
if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'examples', view, module?.view))
