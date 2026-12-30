/** How the game looks: the races as `packages/folk` has them, on the ground and under the skies of this game */
import { questPhase, questParts, questScroll } from './quests'
import { type BarColors, type GameView, hotView, liteView, presetView, type UnitVisual } from '@v12-engine/client'
import { effects, hallLooks, input, looks, PICTURES, risen, setDownLooks, spells, wildsSpell } from 'folk/view'
import { speakers } from '../cast'
import { cinematics } from '../cinematics'
import { duelEffects } from '../cinematics/duel/effects'
import { filmEffects } from '../cinematics/kit/effects'
import { GRASS } from '../game/plants'
import { en } from '../words/en'
import { afterFilmPhase } from './afterFilms'
import { landEffects } from './effects'
import { fallenPhase } from './fallen'
import { grass } from './grass'
import { ground } from './ground'
import { horizon } from './horizon'
import { dressPhase, hud } from './hud'
import { icons } from './icons'
import { castOn } from './casts'
import { missionLooks } from './missionLooks'
import { forestFireEffects } from './forestFire'
import { mothwoodEffects } from './mothwood'
import { seaPhase } from './seaPlay'
import { sight, through } from './sight'
import { withSounds } from './sounds'
import { surfaces } from './surfaces'
import { deadEffects } from './stonesDead'
import { tree } from './trees'
import { voices } from './voices'
import { unseenPhase, unseenSign } from './unseen'
import { watchers } from './watchers'
import { withering } from './withering'
import { witheringEffects } from './witheringEffects'
import { witheringPhase } from './witheringLife'

/** Moss for one's own, dried blood for who is against them, tarnished gold for what is nobody's: nothing on this land shines like new paint */
const MOSS: [number, number, number] = [0.27, 0.4, 0.22]
const BLOOD: [number, number, number] = [0.62, 0.05, 0.03]
const TARNISH: [number, number, number] = [0.62, 0.46, 0.17]

/** The bars over their heads: whose they are is seen before how full they are. One's own go from moss to rust, an enemy's is red throughout */
const barColors: BarColors = {
	health: [
		{ above: 0.6, color: '#6fae46' },
		{ above: 0.3, color: '#d0a02c' },
		{ above: -1, color: '#d8691f' }
	],
	enemyHealth: [{ above: -1, color: '#c8281c' }],
	mana: '#3f7fb5'
}

const look: GameView = presetView({
	ground,
	world: {
		fog: sight,
		sky: horizon,
		// (a lit window does not shine through the roof before it)
		glow: { hidden: true },
		seeThrough: through,
		// (by how tall a thing is on the screen: a soldier seen from where one plays is 70 pixels, and the same at any level)
		detail: {
			levels: [{}, { ratio: 0.4, under: 220, from: 60 }, { ratio: 0.15, under: 130, from: 100 }],
			closer: false,
			shadowBias: 1
		},
		wither: withering,
		surfaces
	},
	fx: {
		pictures: PICTURES,
		defs: {
			...landEffects,
			...witheringEffects,
			...effects,
			...mothwoodEffects,
			...forestFireEffects,
			...deadEffects,
			...filmEffects,
			...duelEffects
		},
		abilities: { looks: spells, styles: { wilds: wildsSpell } },
		marks: { aim: 'ability', preview: [0.52, 0.58, 0.42] }
	},
	// (an order goes as the button is pressed: no ring for each of them as the hand moves on)
	input: { ...input, dragToFace: false },
	on: [risen],
	// (a blow is a glint on dark armour, not a white figure: a third of the client's own flash, and shorter)
	feel: {
		flash: { strength: 0.11, time: 0.08, crit: { strength: 0.22, time: 0.12 } },
		reaction: { heavy: 0, whole: true, every: 0.7 }
	},
	pings: { orderColors: { move: MOSS, attack: BLOOD, gather: TARNISH, rally: [0.3, 0.48, 0.46], ability: [0.5, 0.4, 0.58] } },
	units: {
		whose: { own: MOSS, enemy: BLOOD, neutral: TARNISH },
		blood: {},
		hud: { look: { barColors } },
		// (the land is full of things: whoever moves on it is lit alike on every map, with cold light along their edges)
		standOut: { light: 2.1, rim: { color: [0.72, 0.84, 1], strength: 0.7, width: 0.2 } },
		deathFor: (_unit, death) => (death.reason === 'removed' ? 'none' : undefined),
		looks: { ...looks, ...setDownLooks, ...hallLooks, ...missionLooks, tree }
	},
	files: { behind: castOn },
	cinematics: { defs: cinematics, speakers, voices, dialog: { subtitles: 'films', portraitIn: 'hud' } },
	hud: { ...hud, icons, messages: en, widgets: [...hud.widgets, unseenSign, ...questParts] },
	framePhases: [dressPhase, questPhase, unseenPhase, seaPhase, fallenPhase(), witheringPhase(), afterFilmPhase]
})
const heard = withSounds(look)

export const view: GameView = liteView(heard, {
	visuals: heard.units.looks as Record<string, UnitVisual>,
	layers: { [GRASS]: grass },
	renderers: [watchers, questScroll]
})

if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'oathbone', view, module?.view))
