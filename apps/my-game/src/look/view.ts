import { type AbilityLook, cinematicsFrom, foliage, type GameView, groundPaint, hotView, liteView, presetFx, presetWeather } from '@v12-engine/client'
import { speakers } from '../cast'
import type { WardenMessage, WardenResource } from '../ids'
import { en } from '../words/en'
import { alarmBar, patrolCones } from './alarm'
import { beaconFires } from './beacon'
import { EFFECT_COLOURS, EFFECT_NAMES } from './effectNames'
import { environments } from './environments'
import { buildingFires } from './fire'
import { tileLooks } from './ground'
import fx from './fx.json'
import { hearthRing } from './hearth'
import icons from './icons.json'
import { ledgerPage } from './ledgerPage'
import { ironSilence } from './iron'
import { compactLine } from './line'
import { titleCard } from './titleCard'
import { THEME } from './ui/theme'
import { consoleParts, dialogLook, overlays, screenLook } from './hud/parts'
import { returnActions } from './returnPanel'
import { status } from './status'
import { tidePreviews } from './tide'
import { trialFx, trialLooks } from './trial'
import { shellFullscreen } from '../shell'
import { aldarenLooks, corvaneLooks, creepLooks, critterLooks, heroLooks, otherLooks, reachLooks, varrekLooks, withRuin } from './units'
import * as lite from './unitsLite'

/**
 * How the game looks: its HUD, words, icons, theme, tiles, skies, speakers and units' looks (the HUD reads a type's
 * plate, picture and sounds off them), and the units as the renderer draws them (`unitsLite.ts`, under
 * `lite.visuals`): drawn from parts until models come (`parts.ts`, from the palette of `palette.ts`).
 *
 * The effects it plays by name are `effects.ts`'s (the same names and colours, `effectNames.ts`), the weather the
 * renderer's own rain and snow with the game's sleet, and what the game draws by itself is drawn with the renderer's
 * kit (`hearth.ts`, `tide.ts`, `beacon.ts`, `fire.ts`, `alarm.ts`, `line.ts`, `iron.ts`, under `lite.renderers`), and
 * the reeds and the tracks of the hunt are the renderer's foliage and ground paint (`lite.layers`).
 *
 * The painted scenery is merged with what is near it, though a map has hundreds of each (`SceneryDef.batch`): the grass
 * is eight triangles a clump, a patch a few hundred, a boulder a thousand. The firs and the big rocks stay copies
 */
const natureScenery: NonNullable<GameView['ground']>['scenery'] = Object.fromEntries(
	[
		...[1, 2, 3, 4, 5, 6, 7].map((n) => `nature/dry_grass_${n}.glb`),
		...[1, 2, 3, 4].map((n) => `nature/grass_patch_${n}.glb`),
		'nature/boulder.glb'
	].map((model) => [model, { batch: true }])
)

export const view: GameView<string, WardenResource, WardenMessage> = liteView(
	{
		world: {
			seeThrough: {},
			quality: { pixels: 0 },
			sceneryBatching: { fade: 0.25, copyChunk: 0 },
			detail: { preload: 8 },
			environments,
			// the renderer's own rain and snow, and I.6's sleet beside them: wet snow, falling fast
			weather: {
				...presetWeather(),
				sleet: { rate: 1600, speed: 12, lifetime: 2.2, size: [0.08, 0.14], color: [0.88, 0.9, 0.95, 0.7], streaks: true, splashes: 0.3 }
			}
		},
		ground: { tiles: tileLooks, textureSize: 512, relief: 0.6, scenery: natureScenery },
		fx: { defs: presetFx([...EFFECT_NAMES], EFFECT_COLOURS), abilities: { looks: { ...(fx as unknown as Record<string, AbilityLook>), ...trialFx } } },
		units: {
			looks: withRuin({
				...aldarenLooks,
				...heroLooks,
				...varrekLooks,
				...corvaneLooks,
				...creepLooks,
				...critterLooks,
				...reachLooks,
				...otherLooks,
				...trialLooks
			})
		},
		// the cinematics, a file each of `src/cinematics/`, with the Ledger's page and the title card for their `ui` lane
		cinematics: {
			defs: Object.fromEntries(
				Object.entries(cinematicsFrom(import.meta.glob('../cinematics/*.json', { eager: true }))).map(([id, def]) => [
					id,
					{ def, ui: { ledgerPage, titleCard } }
				])
			),
			speakers,
			dialog: dialogLook,
			screen: { look: screenLook }
		},
		feel: {
			trails: false,
			flash: { color: [1, 0.92, 0.78], crit: { color: [1, 0.72, 0.4] } },
			crit: { shake: 0.08 },
			kill: { shake: 0.12, who: 'heroes' }
		},
		hud: {
			messages: en,
			settings: { change: { keepPointer: { default: shellFullscreen ? 'always' : 'fullscreen' } } },
			icons: {
				units: Object.fromEntries(icons.units.map((id) => [id, `images/icons/${id}.svg`])),
				abilities: Object.fromEntries(icons.abilities.map((id) => [id, `images/icons/ability-${id}.svg`]))
			},
			resources: Object.fromEntries(
				icons.resources.map((id) => [id, { chip: `center / contain no-repeat url("images/icons/resource-${id}.svg")` }])
			) as Record<WardenResource, { chip: string }>,
			theme: THEME,
			overlays,
			widgets: consoleParts,
			cardSize: { columns: 4, rows: 3 },
			status,
			actions: returnActions
		},
		languages: { en: { name: 'English', messages: en } }
	},
	{
		// the units as the renderer draws them: the same recipes of parts, with no Babylon node in them
		visuals: lite.withRuin({
			...lite.aldarenLooks,
			...lite.heroLooks,
			...lite.varrekLooks,
			...lite.corvaneLooks,
			...lite.creepLooks,
			...lite.critterLooks,
			...lite.reachLooks,
			...lite.otherLooks
		}),
		// what the client does not draw by itself, in `view.ts`'s order: the Hearth's light on the ground, where the tide will stand…
		renderers: [hearthRing, tidePreviews, beaconFires, buildingFires, patrolCones, alarmBar, compactLine, ironSilence],
		// the looks of the hunt's layers (`alarm.ts`: `huntLayers`): the reeds standing, the tracks dark in the frost
		layers: {
			reeds: foliage({ color: [0.42, 0.4, 0.24], tip: [0.78, 0.72, 0.46], height: 2.1, density: 1.2 }),
			tracks: groundPaint({ color: [0.16, 0.14, 0.12], opacity: 0.55, fade: 2 })
		}
	}
)

// saved while it runs (npm run dev): the game and the editor open take its new look, with no new page
if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'warden', view, module?.view))
