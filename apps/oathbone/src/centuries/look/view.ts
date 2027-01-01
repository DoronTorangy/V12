/** How a match looks: the folk's models and effects on plain ground, and the mode's own interface */
import {
	type AbilityLook,
	type FogBrightness,
	type GameClientApi,
	type GameView,
	heroesViewPack,
	type IconSet,
	liteView,
	presetView,
	type UnitVisual
} from '@v12-engine/client'
import { effects, icons, input, looks, PICTURES, setDownLooks, spells, wildsSpell } from 'folk/view'
import { hudTheme } from '../../look/hud'
import { sight as campaignSight, through } from '../../look/sight'
import { HEROES } from '../heroes/index'
import type { MatchTold } from '../report'
import { liesLayer, linesPhase } from './lines'
import { rules } from '../rules'
import { describeLooked, inHand, lookAway, routeLayer, selfLayer } from './hand'
import { widgets } from './hud'
import { centuriesIcons } from './icons'
import { land } from './land'
import { plates, SIDE_COLORS } from './plates'
import { shopIsOpen, toggleShop } from './shop'
import { withMatchSounds } from './sound'
import { structures } from './structures'

/** Of the folk's looks, those of what this mode has too, and its own states drawn as the folk's are */
const { abilities = [], buffs = [], units = [] } = rules.toRules()
const types = Object.fromEntries(units.map((unit) => [unit.id, unit]))
const there = new Set([...abilities, ...buffs].map(({ id }) => id))
const own: Record<string, AbilityLook> = {
	...Object.fromEntries(Object.entries(spells).filter(([id]) => there.has(id))),
	...Object.fromEntries(
		Object.entries({
			'rc.steadfast': 'steadfast',
			'rc.dared': 'dared',
			'rc.thrown': 'updrawn',
			'rc.moonlit': 'moonlit',
			'rc.reskinned': 'reskinned',
			'rc.refired': 'refired',
			'rc.quickened': 'quickened',
			'rc.beckoned': 'beckoned',
			'rc.inked': 'inked',
			'rc.enthralled': 'enthralled',
			'rc.terrified': 'terrified',
			'rc.benighted': 'benighted',
			'rc.bargained': 'bargained',
			'rc.chilled': 'chilled'
		}).flatMap(([id, as]) => (spells[as] ? [[id, spells[as]]] : []))
	)
}

/** What heroes call that is drawn as one of the folk */
const called = Object.fromEntries(
	HEROES.flatMap(({ looksAs = {} }) => Object.entries(looksAs).map(([id, as]) => [id, looks[as as keyof typeof looks] ?? setDownLooks[as]]))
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
const sight: FogBrightness = { ...campaignSight, explored: 0.5, shroud: { drain: 0.65 } }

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
			shadowBias: 1
		}
	},
	fx: {
		pictures: PICTURES,
		defs: { ...land.effects, ...effects },
		abilities: { looks: own, styles: { wilds: wildsSpell } },
		marks: { aim: 'ability' }
	},
	input: {
		...input,
		dragToFace: false,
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
	units: {
		whose: { own: [0.45, 0.76, 0.29], enemy: [0.85, 0.25, 0.18], neutral: [0.85, 0.64, 0.25] },
		// (whoever moves is lit alike everywhere, with cold light along their edges: the fight is read before the land)
		standOut: { light: 2.1, rim: { color: [0.72, 0.84, 1], strength: 0.7, width: 0.2 } },
		hud: { def: plates, look: { above: 0.25 } },
		looks: { ...Object.fromEntries(Object.entries(looks).filter(([id]) => id in types)), ...called, ...structures }
	},
	packs: [heroesViewPack()],
	hud: {
		theme: hudTheme,
		icons: pictures,
		widgets,
		minimap: {
			size: 232,
			layers: [liesLayer, routeLayer, selfLayer],
			allyColors: { own: '#7ddc4c', ally: SIDE_COLORS.ally, enemy: SIDE_COLORS.enemy }
		},
		describe: { match: ({ state }) => state.report.match as never, looked: describeLooked(pictures) },
		hide: [
			...['console', 'topBar', 'heroPanel', 'card', 'selection', 'resources', 'clock', 'idle', 'groups', 'heroes', 'lock', 'shop', 'minimapButtons'],
			...['layoutButton', 'legendButton', 'quickCast', 'leave', 'debugButton', 'objectives', 'allies', 'saves']
		]
	},
	framePhases: [inHand, linesPhase, ...land.phases]
})

export const view: GameView = liteView(withMatchSounds(look), { visuals: look.units?.looks as Record<string, UnitVisual>, layers: land.layers })
