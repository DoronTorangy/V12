/** How the preview looks: the client's ready-made looks, the folk and a knight to walk about, and the grass of the ground */
import { characters, props } from '@v12-engine/assets'
import { foliage, type GameView, hotView, liteView, presetFoliage, presetView, type UnitVisual } from '@v12-engine/client'
import { effects, hallLooks, input, looks as folk, PICTURES, risen, setDownLooks, spells, wildsSpell } from 'folk/view'
import { cardButtons, messages, panel } from './panel'
import { GRASS, STYLE } from './rules'

const grass = foliage({
	styles: { [STYLE.meadow]: presetFoliage.meadow, [STYLE.dryGrass]: presetFoliage.dryGrass, [STYLE.snowGrass]: presetFoliage.snowGrass }
})

const look: GameView = presetView({
	world: {
		seeThrough: {},
		// the models' lighter levels, made beside them (`<model>.lod1.glb`, `.lod2.glb`)
		detail: { levels: [{}, { ratio: 0.4, from: 60 }, { ratio: 0.15, from: 100 }], shadowBias: 1 }
	},
	fx: { pictures: PICTURES, defs: { ...effects }, abilities: { looks: spells, styles: { wilds: wildsSpell } }, marks: { aim: 'ability' } },
	input,
	on: [risen],
	// (each has a way of its own to take a blow, `packages/folk/art/flinch.py`: at every hit, but no more often than this)
	feel: { reaction: { heavy: 0, whole: true, every: 0.7 } },
	hud: { cardButtons, messages, widgets: [panel] },
	units: {
		// (each bleeds its race's own, `packages/folk/src/looks.ts`: what is struck by magic draws none)
		blood: {},
		// (what the field is cleared of for a mass fight does not fall: it is gone)
		deathFor: (_unit, death) => (death.reason === 'removed' ? 'none' : undefined),
		looks: {
			...folk,
			...setDownLooks,
			...hallLooks,
			// (the shared art's: straw on a post, no blood in it)
			dummy: {
				blood: false,
				height: 2.3,
				model: { src: props.models.dummy, scale: 1.24 },
				shapes: [
					{ shape: 'cylinder', size: [0.17, 2.3, 0.17], offset: [0, 1.15, 0], color: [0.45, 0.31, 0.18] },
					{ shape: 'cylinder', size: [1.4, 0.17, 1.4], offset: [0, 1.85, 0], tilt: Math.PI / 2, color: 'team' }
				]
			},
			walker: {
				height: 1.8,
				model: { src: characters.models.knight, scale: 0.7 },
				shapes: [
					{ shape: 'box', size: [0.62, 1, 0.42], offset: [0, 0.5, 0], color: 'team' },
					{ shape: 'sphere', size: [0.42, 0.42, 0.42], offset: [0, 1.22, 0], color: [0.75, 0.77, 0.8] }
				]
			}
		}
	}
})

export const view: GameView = liteView(look, {
	visuals: look.units.looks as Record<string, UnitVisual>,
	layers: { [GRASS]: grass }
})

if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'wilds', view, module?.view))
