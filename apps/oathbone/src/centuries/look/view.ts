/** How a match looks: the folk's models and effects on plain ground, and the mode's own interface */
import {
	type FogBrightness,
	type GameClientApi,
	type GameView,
	heroesViewPack,
	type IconSet,
	liteView,
	presetPings,
	presetView,
	type UnitLook,
	type UnitVisual
} from '@v12-engine/client'
import { icons, input, looks as folkLooks, PICTURES, setDownLooks } from 'folk/view'
import { hudTheme } from '../../look/hud'
import { sight as campaignSight, through } from '../../look/sight'
import { HEROES } from '../heroes/index'
import type { MatchTold } from '../report'
import { bottomLook } from './fx/bottomShots'
import { fxOf } from './fx/index'
import { jungleLook } from './fx/jungleBlows'
import { calledLooks } from './fx/middle'
import { middleLook } from './fx/middleShots'
import { supportLook } from './fx/supportBlows'
import { topLook } from './fx/topBlows'
import { liesLayer } from './lines'
import { DUMMY } from '../practice'
import { rules } from '../rules'
import { describeLooked, inHand, lookAway, routeLayer, selfLayer } from './hand'
import { channels } from './channel'
import { densLayer, strongOnes } from './gifts'
import { grassPhase, inGrass } from './grass'
import { widgets } from './hud'
import { centuriesIcons } from './icons'
import { land } from './land'
import { plates, SIDE_COLORS } from './plates'
import { withMoves } from './moves'
import { shines } from './shine'
import { shopIsOpen, toggleShop } from './shop'
import { padActions, padPhase, padPlay } from './pad'
import { describePacks } from './scores'
import { withMatchSounds } from './sound'
import { sized } from './sizes'
import { HERO_STATS } from './stats'
import { advance, steerEffects, steerPhase } from './steer'
import { structures } from './structures'
import { wallsLayer } from './walls'
import { floats, shieldPhase } from './words'

/** What there is in this mode, and how each of it looks (`fx/`) */
const { abilities = [], buffs = [], units = [] } = rules.toRules()
const types = Object.fromEntries(units.map((unit) => [unit.id, unit]))
const there = new Set([...abilities, ...buffs].map(({ id }) => id))
const fx = fxOf(abilities, buffs)

/** The folk, the heroes with their own blows and gestures (`moves.ts`) */
const looks = withMoves(folkLooks)

/** What heroes call that is drawn as one of the folk */
const called = Object.fromEntries(
	HEROES.flatMap(({ looksAs = {} }) =>
		Object.entries(looksAs).map(([id, as]) => [id, { ...(looks[as as keyof typeof looks] ?? setDownLooks[as]), ...calledLooks[id] }])
	)
)

/** The dummy of the practice field */
const strawMan: UnitLook = { height: 2.7, model: { src: 'props/dummy.glb', scale: 1.9 }, shapes: [] }

/** Everybody and everything on the map, as large as this mode draws it */
const seen = Object.fromEntries(
	Object.entries({
		...Object.fromEntries(Object.entries(looks).filter(([id]) => id in types)),
		...called,
		...structures,
		...strongOnes,
		[DUMMY]: strawMan
	}).map(([id, look]) => [id, sized(types[id], topLook(id, jungleLook(id, supportLook(id, bottomLook(id, middleLook(id, look as UnitLook))))))])
)

const ofMine = (pictures: Record<string, string>) => Object.fromEntries(Object.entries(pictures).filter(([id]) => there.has(id)))
/** The folk's painted pictures, of what is in this mode */
const pictures: IconSet = {
	units: Object.fromEntries(Object.entries(icons.units).filter(([id]) => id in types)),
	abilities: ofMine(centuriesIcons.abilities),
	buffs: ofMine(centuriesIcons.buffs),
	items: centuriesIcons.items
}

/** The whole land is known, dark and without its colours wherever nobody of one's side looks */
const sight: FogBrightness = { ...campaignSight, explored: 0.64, softness: 3, open: 0.35, close: 0.6, shroud: { drain: 0.6 } }

/**
 * What the land is built of (`art/centuries/land.py`) is seen whole from where one plays, and plainer only far off: told by its size on the screen alone, as
 * the rest is, a stone would be drawn from its plainest copy, all corners
 */
const PIECES = Object.fromEntries(
	[
		...['green', 'black'].flatMap((half) => ['rock_1', 'rock_2', 'rock_3', 'rock_end', 'wall', 'pillar'].map((piece) => `${half}_${piece}`)),
		...['blue_crystals_1', 'blue_crystals_2', 'red_crystals_1', 'red_crystals_2', 'lantern_stone', 'ember_stone', 'thorn_spikes'],
		...['pit_stone_1', 'pit_stone_2', 'pit_stone_3', 'plank_bridge', 'trader_tent_green', 'trader_tent_black']
	].map((name) => [
		`centuries/${name}.glb`,
		[{}, { ratio: 0.4, from: 45, load: 'eager' as const }, { ratio: 0.15, from: 85, load: 'eager' as const }]
	])
)

const look: GameView = presetView({
	ground: land.ground,
	world: {
		...land.world,
		// (level over banks and river: the lanes lie at about 4)
		camera: { level: 4, pitch: 56, distance: 31, minDistance: 18, maxDistance: 34, yaw: 0, turn: false },
		fog: sight,
		seeThrough: through,
		detail: {
			levels: [{}, { ratio: 0.4, under: 220, from: 60 }, { ratio: 0.15, under: 130, from: 100 }],
			closer: false,
			shadowBias: 1,
			models: PIECES
		}
	},
	fx: {
		// (the folk's, and those of `fx/` beside them)
		pictures: PICTURES + 32,
		defs: { ...land.effects, ...fx.defs, ...steerEffects },
		abilities: fx.abilities,
		marks: fx.marks
	},
	input: {
		...input,
		dragToFace: false,
		pad: padPlay,
		selection: {
			// a click on nobody ends the look at somebody
			clickEmpty({ client }) {
				lookAway(client.state)
				return 'keep'
			}
		},
		keys: {
			abilities: ['Q', 'W', 'E', 'R'],
			shop: 'P',
			actions: {
				add: [
					advance,
					...padActions,
					{ id: 'rc.scores', label: 'Scores', group: 'Match', default: ['Tab'], held: true, run: () => true },
					{ id: 'rc.numbers', label: 'Your numbers', group: 'Match', default: ['KeyC'], held: true, run: () => true },
					{
						id: 'rc.buyback',
						label: 'Come back now, for gold',
						group: 'Match',
						default: ['KeyY'],
						run: ({ session, state }) => {
							const match = (state.report as { match?: MatchTold }).match
							const own = match?.heroes.find(({ player }) => player === state.playerId)
							if (match?.buyback === undefined || own?.id === undefined) return false
							session.send({ type: 'buyback', hero: own.id })
							return true
						}
					}
				],
				change: {
					...input?.keys?.actions?.change,
					// (Ctrl and a click is the attack-move)
					'ping.wheel': { default: ['Alt+MouseRight'] },
					// (it opens anywhere, to be read; only at home does it sell)
					'hero.shop': { run: toggleShop },
					// (the hero is always in hand, so the client's own would let go of them for ever and never come to the menu)
					back: {
						run: (client: GameClientApi) => {
							if (client.controller.mode.kind !== 'normal') client.controller.hotkey('Escape')
							else if (shopIsOpen()) toggleShop(client)
							else if (!lookAway(client.state)) client.menu.show()
							return true
						}
					}
				},
				hide: ['selection.*', 'group.*', 'hero.select.*', 'worker.*', 'select.army', 'order.circle', 'card.patrol', 'card.follow', 'card.hold']
			}
		}
	},
	// (what one is told as one clicks: green for a walk, red for a fight, and gone again at once)
	pings: {
		// (one each way of the wheel)
		kinds: presetPings(['look', 'danger', 'assist', 'onMyWay'], {
			danger: { wheel: { slot: 2 } },
			assist: { wheel: { slot: 4 } },
			onMyWay: { wheel: { slot: 6 } }
		}),
		orderColors: { move: [0.42, 0.95, 0.34], attack: [1, 0.2, 0.12] },
		mark: { size: 1.15, lasts: 0.55 },
		target: { lasts: 0.7 }
	},
	units: {
		// (in tall grass one's own side is seen through: that is what hidden looks like)
		unseen: { opacity: 0.5, out: 0.25, in: 0.2, rim: { color: [0.55, 1, 0.9], strength: 0.9 }, also: inGrass },
		whose: { own: [0.45, 0.76, 0.29], enemy: [0.85, 0.25, 0.18], neutral: [0.85, 0.64, 0.25] },
		// (whoever moves is lit alike everywhere, with cold light along their edges: the fight is read before the land)
		standOut: { light: 2.1, rim: { color: [0.72, 0.84, 1], strength: 0.7, width: 0.2 } },
		hud: { def: plates, look: { above: 0.25 } },
		looks: seen,
		// (who is taken off the practice field has not fallen)
		deathFor: (_entity, { reason }) => (reason === 'removed' ? 'none' : undefined)
	},
	packs: [heroesViewPack()],
	hud: {
		theme: hudTheme,
		icons: pictures,
		widgets,
		heroStats: HERO_STATS,
		minimap: {
			size: 232,
			layers: [wallsLayer, densLayer, liesLayer, routeLayer, selfLayer],
			allyColors: { own: '#7ddc4c', ally: SIDE_COLORS.ally, enemy: SIDE_COLORS.enemy }
		},
		describe: { match: ({ state }) => state.report.match as never, looked: describeLooked(pictures), packs: describePacks },
		floats,
		hide: [
			...['console', 'topBar', 'heroPanel', 'card', 'selection', 'resources', 'clock', 'idle', 'groups', 'heroes', 'lock', 'shop', 'minimapButtons'],
			...['layoutButton', 'legendButton', 'quickCast', 'leave', 'debugButton', 'objectives', 'allies', 'saves']
		]
	},
	framePhases: [inHand, steerPhase, padPhase, grassPhase, shieldPhase, ...land.phases]
})

export const view: GameView = liteView(withMatchSounds(look), {
	visuals: look.units?.looks as Record<string, UnitVisual>,
	renderers: [fx.renderer, channels, shines],
	layers: land.layers
})
