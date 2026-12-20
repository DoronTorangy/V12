import type { FloatInput, GameView, UnitLooks } from '@v12-engine/client'
import {
	captureMinimapLayer,
	capturePanel,
	CELL_LAYERS_FILE,
	DAYLIGHT_COLORS,
	defineAchievements,
	FLOATS_FILE,
	foliage,
	FX_FILE,
	groundPaint,
	heroesViewPack,
	hotView,
	HUD_FILE,
	layFiles,
	linkFx,
	LITE_PRESET_DECALS,
	LITE_SHARP_GROUND,
	litePresetView,
	liteView,
	type Placement,
	PINGS_FILE,
	presetFloats,
	presetFx,
	presetPings,
	QUALITY_FILE,
	registerTheme,
	SOUNDS_FILE,
	stanceButtons,
	type UnitVisual,
	veterancyRank
} from '@v12-engine/client/lite'
import { LOOKS_FILE } from '@v12-engine/client/looks-file'
import { VETERANCY_RANKS } from '@v12-engine/engine'
import looksFile from '../looks.json'
import fxFile from '../fx.json'
import hudFile from '../hud.json'
import floatsFile from '../floats.json'
import pingsFile from '../pings.json'
import qualityFile from '../quality.json'
import cellLayersFile from '../cellLayers.json'
import soundsFile from '../sounds.json'
import { effects, looks } from './looks'
// what draws the Restless' tower's beam on this renderer (`beam.ts`)
import './beamLite'
import { blightMinimapLayer, cardButtons, gateButtons } from './walls'
import { OFF_WHEEL_PINGS, PINGS } from '../pings'
import { meleeLanguages } from './languages'
import { cheerLane } from './cheerLane'
import { introEntry } from './intro'

/**
 * How melee looks: the looks of its units (`looks.ts`: their models, clips, holds, shots, how they die and go up),
 * HUD, words, floats, pings, effects, tiles, skies and files of the editor's, and beside them what the view says for
 * the renderer (`liteView`): the units' looks as it draws them (the same objects: they are data but for how the
 * Restless' buildings rise, written on a placement) and the layers of cells (the bushes, the blight's ground).
 *
 * What it does not draw: the abilities' styles but the client's eleven (`lite/spells`), the photo mode, the debug
 * panel's AI overlay, the blight's rising gases, the hover's line, the torch's glow.
 */

/** A buff's name floats in the colour its effect has (`effects`), a light one where it has none */
const buffColor = ({ params }: FloatInput): string => {
	const color = effects[String(params?.buff)]?.color
	return color ? `rgb(${color.map((part) => Math.round(160 + part * 95)).join(', ')})` : '#e8e2c8'
}

// the Restless' HUD (`GameView.races.undead`): as `index.ts` registers it
registerTheme(
	'restless',
	{
		accent: '#9ccf6a',
		'accent-dim': '#5d7f3c',
		ring: '#b7e38a',
		selected: '#b7e38a',
		border: '#2f3d2a',
		'border-strong': '#4b6340',
		edge: '#4b6340',
		panel: '#12161a',
		'panel-deep': '#0b0e11',
		'panel-raised': '#1b2126',
		foreground: '#e3e6d6',
		'muted-foreground': '#a8b29a'
	},
	'bone'
)

/**
 * The units' looks as the renderer draws them: each as it is (its parts, its model, its clips, its shots and how it
 * dies are data), but for a building's going up written in code (the Restless' rise out of the ground): on a
 * placement
 */
function visualsOf(all: UnitLooks): Record<string, UnitVisual> {
	const visuals: Record<string, UnitVisual> = {}
	for (const [id, look] of Object.entries(all)) {
		const { pose: _pose, motion, ...data } = look
		const rises = typeof motion?.construction === 'function'
		visuals[id] = {
			...data,
			motion: { ...motion, construction: rises ? (progress: number, place: Placement) => void (place.y -= (1 - progress) * look.height) : undefined }
		} as UnitVisual
	}
	return visuals
}

const view: GameView = layFiles(
	litePresetView({
		achievements: defineAchievements([
			{ id: 'firstBlood', name: 'First blood', description: 'Kill an enemy unit', when: { stat: 'unitsKilled', atLeast: 1 } },
			{ id: 'warlord', name: 'Warlord', description: 'Kill 100 units in a game', when: { stat: 'unitsKilled', atLeast: 100 } },
			{ id: 'victor', name: 'Victor', description: 'Win a game', when: { won: true } },
			{
				id: 'untouched',
				name: 'Untouched',
				description: 'Win a game losing no building',
				when: { all: [{ won: true }, { stat: 'buildingsLost', atMost: 0 }] }
			}
		]),
		languages: meleeLanguages,
		races: {
			undead: { theme: 'restless', messages: { supplyBlocked: 'Not enough food, build more bone spires' } }
		},
		hud: {
			widgets: [capturePanel()],
			cardButtons: cardButtons(stanceButtons(), gateButtons),
			// the capture points' dots, and the Restless' blight under them as it spreads (the layers' own cells: `client.cellLayers.terrain`)
			minimap: { layers: [blightMinimapLayer(), captureMinimapLayer()] },
			stats: (entity, lines) => {
				const rank = veterancyRank(entity)
				if (!rank) return lines
				return [
					...lines,
					{
						id: 'rank',
						label: 'Rank',
						value: `${VETERANCY_RANKS[rank - 1].name} ${'✦'.repeat(rank)}`,
						hint: 'Earned by its kills: each rank more damage and health'
					}
				]
			},
			resources: {
				gold: {
					chip: 'background: radial-gradient(circle at 35% 30%, #fff3b8, var(--vg-gold) 45%, #9c6f12)',
					color: '#ffd23c'
				},
				lumber: {
					chip: 'width: 14px; height: 10px; border-radius: 5px; background: linear-gradient(180deg, #c8935a, #7a4a22); box-shadow: inset -4px 0 0 #e2c08c',
					color: '#1f4d25'
				}
			},
			messages: {
				supplyBlocked: 'Not enough food, build more farms',
				gatherHint: 'Gather: click a gold mine or a tree',
				gatherTarget: 'Must target a gold mine or a tree',
				night: 'Night: units see less far, and creeps sleep until attacked',
				needsBlight: 'Must be built on blight',
				needsHauntedMine: 'Acolytes gather gold at a cursed mine of yours'
			},
			floats: {
				...presetFloats(undefined, { buff: { style: { color: buffColor } } }),
				'core.rankedUp': {
					text: '{name}!',
					style: { color: '#e7b94a', size: 18, background: { color: 'rgba(20, 14, 4, 0.7)', padding: 3, radius: 5 } },
					motion: [{ pop: { from: 0.4, seconds: 0.3, ease: 'outBack' } }, { rise: 0.6, ease: 'outQuad' }],
					offset: { y: -30 },
					seconds: 2
				}
			}
		},
		packs: [heroesViewPack()],
		// its cinematics and its own lane for them, as `index.ts` gives them: the lite client plays both
		cinematics: {
			lanes: [cheerLane],
			defs: { intro: introEntry }
		},
		units: {
			looks,
			items: {
				looks: {
					healingDraught: { color: [0.85, 0.15, 0.15], size: 0.6 },
					manaDraught: { color: [0.2, 0.35, 0.95], size: 0.6 },
					ironSword: { model: { src: 'items/sword.glb', scale: 1 } },
					quickDagger: { model: { src: 'gear/dagger.glb', scale: 1 } },
					squiresBlade: { model: { src: 'items/sword_2.glb', scale: 1 } },
					squiresShield: { model: { src: 'items/shield_round.glb', scale: 1 } }
				}
			}
		},
		world: {
			quality: {},
			weather: { ash: { rate: 700, speed: 1.6, lifetime: 12, size: [0.1, 0.18], color: [0.32, 0.3, 0.3, 0.85] } },
			daylight: DAYLIGHT_COLORS,
			detail: { levels: [{}, { ratio: 0.4, from: 60 }, { ratio: 0.15, from: 100 }], shadowBias: 1 },
			sceneryBatching: { fade: 0.4 },
			seeThrough: {},
			picture: { night: { tint: [0.55, 0.65, 1], tintAmount: 0.18, saturation: 0.85, bloom: 0.35, bloomThreshold: 0.75 } },
			environments: {
				winter: {
					sky: [0.7, 0.76, 0.84],
					clouds: { cover: 0.7, color: [0.95, 0.96, 1] },
					light: { sunUp: 28, sunColor: [0.92, 0.95, 1], ambientColor: [0.85, 0.9, 1] },
					wind: { around: 200, strength: 0.4 },
					weather: { kind: 'snow', amount: 0.6, settle: 0.6 },
					fog: { start: 70, end: 220, color: [0.82, 0.86, 0.92] },
					picture: { tone: 'neutral', exposure: 1.05, tint: [0.85, 0.92, 1], tintAmount: 0.12, bloom: 0.25, bloomThreshold: 0.85 }
				},
				swamp: {
					sky: [0.5, 0.56, 0.5],
					clouds: { cover: 0.6, color: [0.85, 0.88, 0.82] },
					light: { sun: 1, ambientColor: [0.85, 0.95, 0.8] },
					mist: { ground: { base: 0, top: 2.5, density: 0.5, color: [0.6, 0.68, 0.58] } },
					water: { shallow: [0.3, 0.42, 0.28], deep: [0.15, 0.22, 0.14], opacity: 0.9 },
					fog: { start: 40, end: 150, color: [0.55, 0.62, 0.52] },
					picture: { saturation: 0.75, tint: [0.75, 0.9, 0.6], tintAmount: 0.15, contrast: 1.05, vignette: 0.3, vignetteColor: [0.05, 0.1, 0.04] }
				},
				dusk: {
					sky: [0.55, 0.42, 0.5],
					clouds: { cover: 0.4, color: [1, 0.8, 0.7] },
					light: { sunUp: 12, sunAround: 250, sunColor: [1, 0.62, 0.42], sun: 1, ambient: 0.45, ambientColor: [0.8, 0.7, 0.9] },
					fog: { start: 60, end: 200 },
					picture: { tone: 'aces', exposure: 1.15, tint: [1, 0.75, 0.55], tintAmount: 0.15, bloom: 0.4, vignette: 0.25, occlusion: 1 }
				}
			}
		},
		pings: {
			kinds: presetPings([...PINGS], Object.fromEntries(OFF_WHEEL_PINGS.map((kind) => [kind, { wheel: { hidden: true } }]))),
			wheel: {}
		},
		fx: {
			defs: {
				...presetFx([
					'smoke',
					'fire',
					'dust',
					'spark-burst',
					'explosion',
					'shockwave',
					'ground-crack',
					'burning-ground',
					'rubble-fall',
					'lightning',
					'heal',
					'impact-ring',
					'fire-trail',
					'essence',
					'sunburst',
					'gas-cloud',
					'fireball',
					'blood-burst',
					'blood-splatter',
					'leaves'
				]),
				...linkFx()
			},
			abilities: {
				looks: effects
			}
		},
		ground: {
			scenery: {
				'dungeon/torch.glb': {
					lights: [{ name: 'flame', offset: [0, 0.85, 0], color: [1, 0.72, 0.42], intensity: 1.4, range: 9, flicker: 0.08 }]
				},
				'weapons/devils_sword.glb': { glow: { day: 0.1, night: 1 } }
			},
			...LITE_SHARP_GROUND,
			decals: { ...LITE_PRESET_DECALS }
		},
		input: {
			keys: { abilities: ['Q', 'W', 'E', 'R'], spells: ['D', 'F'], shop: 'P' }
		}
	}),
	[
		[LOOKS_FILE, looksFile],
		[HUD_FILE, hudFile],
		[QUALITY_FILE, qualityFile],
		[FLOATS_FILE, floatsFile],
		[PINGS_FILE, pingsFile],
		[FX_FILE, fxFile],
		[CELL_LAYERS_FILE, cellLayersFile],
		[SOUNDS_FILE, soundsFile]
	]
)

/** How melee looks: the view, and what it says for the renderer */
export const meleeView: GameView = liteView(view, {
	// (after the files: what `looks.json` laid over the looks is in them)
	visuals: visualsOf(view.units.looks),
	layers: {
		// the bushes: the client's tall grass, shaken as units go in (the leaves' effect as the world's effects play it)
		bush: foliage({ color: [0.16, 0.36, 0.1], tip: [0.5, 0.68, 0.24], height: 1.4, leaves: 'leaves' }),
		// the Restless' blight: the shared art's spoiled ground (`blightLook`'s paint)
		blight: groundPaint({ texture: 'textures/ground/blight.jpg', size: 512, scale: 14, opacity: 0.94, rough: 0.7, soft: 1.5, fade: 1.6 })
	}
})

// saved while it runs in the dev server: the games of the page take its new looks (hot reload)
if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'melee', meleeView, module?.meleeView))
