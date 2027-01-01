/** How the Tithefield's land looks: its grass, its sky and what moves on it, for the mode's view (`view.ts`) to spread */
import { foliage, type GameFramePhase, type GameView } from '@v12-engine/client'
import { GRASS } from '../../game/plants'
import { landEffects } from '../../look/effects'
import { grass } from '../../look/grass'
import { ground as campaigns } from '../../look/ground'
import { horizon } from '../../look/horizon'
import { surfaces } from '../../look/surfaces'
import { DAYLIGHT, NIGHT } from '../maps/weather'
import { DAY } from '../numbers'
import { GRASS as TALL } from '../tiles'

/** To one's chest, and paler than anything else that grows here: from wherever one looks, it is read as a place to hide in */
const tall = foliage({
	styles: {
		1: {
			height: 1.3,
			density: 13,
			shape: { kind: 'blade', blades: 8, width: 0.042, taper: 1, curve: 0.3, droop: 0.28, segments: [4, 2, 1] },
			sizes: { each: [0.75, 1.2], noise: { amount: 0.2 } },
			rotation: { lean: 7, leanTo: 'wind' },
			colors: {
				foot: [0.12, 0.17, 0.08],
				tip: [0.76, 0.72, 0.46],
				vary: 0.1,
				stops: [{ at: 0.6, color: [0.42, 0.46, 0.25] }],
				patches: { amount: 0.3, to: [0.72, 0.64, 0.36] }
			},
			wind: { sway: 1.3, stiffness: 0.3, waves: 1.7, flutter: 0.3, lean: 1, sheen: 0.6 }
		}
	}
})

/** How long before the hour the rules change the sky begins to, and how long it takes, in seconds: as long as the light does */
const EARLY = 0.5
const TURNS = 14

/** The sky, the haze and the far land follow the day and the night: the light does by itself */
let shown: { client: unknown; night: boolean } | undefined
const sky: GameFramePhase = {
	name: 'rc.sky',
	run(_frame, client) {
		const { hour } = client.state
		if (hour === undefined) return
		const night = hour >= DAY.dusk - EARLY || hour < DAY.dawn - EARLY
		if (shown?.client === client && shown.night === night) return
		const first = shown?.client !== client
		shown = { client, night }
		// (the map's own sky is the day's)
		if (!first || night) client.setEnvironment(night ? NIGHT : DAYLIGHT, { over: first ? 0 : TURNS })
	}
}

/** White flagstones and sand are the salt coast's, in the sun: here four hundred years of boots have gone over them */
const { tiles } = campaigns
const ground: NonNullable<GameView['ground']> = {
	...campaigns,
	tiles: {
		...tiles,
		shingle: { ...tiles!.shingle, adjust: { tint: [0.6, 0.6, 0.62] } },
		tidalMud: { ...tiles!.tidalMud, adjust: { tint: [0.7, 0.76, 0.84] } },
		forestFloor: { ...tiles!.forestFloor, adjust: { tint: [0.78, 0.84, 0.9] } },
		moss: { ...tiles!.moss, adjust: { tint: [0.62, 0.42, 0.62] } },
		cinder: { ...tiles!.cinder, adjust: { tint: [0.92, 0.88, 0.72] } },
		saltFlags: { ...tiles!.saltFlags, adjust: { tint: [0.66, 0.66, 0.68] } },
		seaSand: { ...tiles!.seaSand, adjust: { tint: [0.6, 0.6, 0.62] } },
		ash: { ...tiles!.ash, adjust: { tint: [0.62, 0.6, 0.6] } },
		dullPatches: { ...tiles!.dullPatches, adjust: { tint: [0.62, 0.68, 0.78], contrast: -0.4 } }
	}
}

export const land = {
	ground,
	world: {
		sky: horizon,
		// (a lit window does not shine through the roof before it)
		glow: { hidden: true },
		surfaces
	} satisfies GameView['world'],
	effects: landEffects,
	layers: { [TALL]: tall, [GRASS]: grass },
	phases: [sky]
}
