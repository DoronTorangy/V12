/** How the Tithefield's land looks: its grass, its sky and what moves on it, for the mode's view (`view.ts`) to spread */
import { foliage, type GameFramePhase, type GameView, type LiteSkyFactory, type TileLook } from '@v12-engine/client'
import { GRASS } from '../../game/plants'
import { landEffects } from '../../look/effects'
import { grass } from '../../look/grass'
import { ground as campaigns } from '../../look/ground'
import { surfaces } from '../../look/surfaces'
import { type Ground, LAND } from '../ground'
import { DARK, DAYLIGHT, lightAt, unseenAt } from '../maps/weather'
import { DAY } from '../numbers'
import { GRASS as TALL, TALL_OF } from '../tiles'
import { river } from './river'
import { WallsView } from './walls'

type Rgb = [number, number, number]

/** To one's chest, and brighter than anything else that grows on its side: from wherever one looks, it is read as a place to hide in */
const blades = {
	height: 1.3,
	density: 13,
	shape: { kind: 'blade', blades: 8, width: 0.05, taper: 1, curve: 0.3, droop: 0.28, segments: [4, 2, 1] },
	sizes: { each: [0.75, 1.2], noise: { amount: 0.2 } },
	rotation: { lean: 7, leanTo: 'wind' },
	wind: { sway: 1.3, stiffness: 0.3, waves: 1.7, flutter: 0.3, lean: 1, sheen: 0.5 }
} as const
const tall = foliage({
	styles: {
		[TALL_OF.sworn]: {
			...blades,
			colors: {
				foot: [0.1, 0.24, 0.08],
				tip: [0.5, 0.72, 0.34],
				vary: 0.08,
				stops: [{ at: 0.55, color: [0.25, 0.47, 0.19] }],
				patches: { amount: 0.25, to: [0.6, 0.72, 0.38] }
			}
		},
		[TALL_OF.forsworn]: {
			...blades,
			colors: {
				foot: [0.16, 0.14, 0.24],
				tip: [0.68, 0.72, 0.86],
				vary: 0.08,
				stops: [{ at: 0.55, color: [0.38, 0.38, 0.54] }],
				patches: { amount: 0.25, to: [0.72, 0.66, 0.88] }
			}
		}
	}
})

/** How long before the hour the rules change the sky begins to, and how long it takes, in seconds: as long as the light does */
const EARLY = 0.5
const TURNS = 14

/** The haze follows the day and the night: the light does by itself (`lightAt`) */
let shown: { client: unknown; night: boolean } | undefined
/** How bright unseen land was last said to be: said again only once it is another */
let dim: { client: unknown; explored: number } | undefined
const sky: GameFramePhase = {
	name: 'rc.sky',
	run(_frame, client) {
		const { hour } = client.state
		if (hour === undefined) return
		const explored = Math.round(unseenAt(hour) * 100) / 100
		if (dim?.client !== client || dim.explored !== explored) {
			dim = { client, explored }
			client.setFog({ explored })
		}
		const night = hour >= DAY.dusk - EARLY || hour < DAY.dawn - EARLY
		if (shown?.client === client && shown.night === night) return
		const first = shown?.client !== client
		shown = { client, night }
		// (the map's own sky is the day's)
		if (!first || night) client.setEnvironment(night ? DARK : DAYLIGHT, { over: first ? 0 : TURNS })
	}
}

/** A picture of the campaign's brought to another colour on the whole, and made calmer about it: units stand out on it, and no stone does */
function coloured({ of, color, calm, scale }: Ground): TileLook {
	const look = campaigns.tiles![of]
	const was = look.color as Rgb
	// (contrast is about the middle grey: so the picture is brought there first, and down from there)
	const light = (color[0] + color[1] + color[2]) / 3
	const tint = color.map((each, i) => ((each / (light * 2) - 0.5) / (1 - calm) + 0.5) / was[i]) as Rgb
	return { ...look, color, ...(scale && { scale }), blendDepth: 0.7, adjust: { tint, contrast: -calm, brightness: light * 2 - 1 } }
}
const ground: NonNullable<GameView['ground']> = {
	...campaigns,
	tiles: Object.fromEntries(LAND.map((each) => [each.id, coloured(each)])),
	load: [],
	// (its pictures are lit flat: at night the moon would draw every joint and footprint on what people fight on, and a lit relief costs on every pixel)
	relief: 0,
	borders: { wander: 1, ragged: 0.25, round: true },
	// broad and faint: a field is not one colour, and never a pattern
	tint: { amount: 0.5, size: 34, low: [0.9, 0.9, 0.92], high: [1.06, 1.05, 1] }
}

/** What is drawn on the land itself: its river and its yards (`river.ts`), and where it ends for whoever walks (`walls.ts`) */
const laid: LiteSkyFactory = (context) => {
	const [water, walls] = [river(context), new WallsView(context.renderer, context.terrain)]
	return {
		...water,
		groundChanged: () => walls.groundChanged(),
		dispose() {
			water.dispose()
			walls.dispose()
		}
	}
}

export const land = {
	ground,
	world: {
		// (nobody sees the sky over the Tithefield: what stands in its place is what lies on the land, and nothing else is drawn)
		sky: laid,
		lighting: lightAt,
		// (a lit window does not shine through the roof before it)
		glow: { hidden: true },
		surfaces
	} satisfies GameView['world'],
	effects: landEffects,
	layers: { [TALL]: tall, [GRASS]: grass },
	phases: [sky]
}
