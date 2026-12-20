import {
	foliage,
	FX_FILE,
	type GameView,
	heroesViewPack,
	hotView,
	layFiles,
	liteView,
	presetFoliage,
	presetFx,
	presetView,
	type UnitVisual,
	viewListener
} from '@v12-engine/client'
import { LOOKS_FILE } from '@v12-engine/client/looks-file'
import looksFile from '../looks.json'
import fxFile from '../fx.json'
import type { CampaignMessage, CampaignResource, CampaignUnit } from '../ids'
import { waveComing } from '../waves'
import { actions, cinematics, effects, keys, looks, messages, nextWavePanel, status } from './looks'

/**
 * How the campaign looks: its own view, next to its rules in `..`. Its units' and abilities' looks, its cinematics,
 * its HUD's words and buttons and its keys are in `looks.ts`; here they are put together with the client's ready-made
 * looks under them (`presetView`: the rain and snow, a building's rally flag, the glow over a unit with a buff, the
 * engine's tiles), and what the view says for the renderer (`liteView`): the units drawn with the same looks (they are
 * data), the grass on its layer
 */
const view: GameView<CampaignUnit, CampaignResource, CampaignMessage> = layFiles(
	presetView({
		files: { assets: 'games/campaign' },
		cinematics,
		// what the screen does as a wave sets out: the camera feels it
		on: [viewListener(waveComing, ({ x, z }, client) => client.camera.shake(x, z, 0.3))],
		packs: [heroesViewPack()],
		hud: {
			widgets: [nextWavePanel],
			resources: { gold: { chip: 'background: radial-gradient(circle at 35% 30%, #fff3b8, var(--vg-gold) 45%, #9c6f12)' } },
			status,
			messages,
			outcome: { victory: 'The mission is accomplished.', defeat: 'The mission has failed.' },
			actions
		},
		fx: {
			abilities: { looks: effects },
			defs: presetFx(['campfire', 'torch', 'dust', 'puff', 'spark-burst', 'explosion', 'glow'])
		},
		world: { seeThrough: {} },
		units: { looks },
		input: { keys }
	}),
	[
		[LOOKS_FILE, looksFile],
		[FX_FILE, fxFile]
	]
)

/** How the campaign looks: the view, and what it says for the renderer */
export const campaignView = liteView(view, {
	// (after the files: what `looks.json` laid over the looks is in them)
	visuals: view.units.looks as Record<string, UnitVisual>,
	layers: {
		// the maps' grass (the rules' `grass` layer): a meadow with flowers in it, the tall grass of the same name
		grass: foliage({ ...presetFoliage.meadow, styles: { 2: presetFoliage.tallGrass } })
	}
})

// saved while it runs in the dev server: the games of the page take its new looks (hot reload)
if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'desktop', campaignView as GameView, module?.campaignView))
