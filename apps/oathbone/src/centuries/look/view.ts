/** How a match looks: the folk's models and effects on plain ground, and the mode's own interface */
import {
	type AbilityLook,
	type GameClientApi,
	type GameFramePhase,
	type GameView,
	heroesViewPack,
	type IconSet,
	liteView,
	presetView,
	type UnitLook,
	type UnitVisual
} from '@v12-engine/client'
import { snapshotOf } from '@v12-engine/engine'
import { effects, icons, input, looks, PICTURES, setDownLooks, spells } from 'folk/view'
import { ground } from '../../look/ground'
import { hudTheme } from '../../look/hud'
import { HERO_IDS, HEROES } from '../heroes/index'
import { mirrored } from '../heroes/malcor'
import type { MatchTold } from '../report'
import { liesLayer, linesPhase } from './lines'
import { rules } from '../rules'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../units'
import { widgets } from './hud'

type Rgb = [number, number, number]
const STONE: Rgb = [0.46, 0.44, 0.42]
const block = (size: Rgb, color: Rgb | 'team' = STONE, up = 0) => ({ shape: 'box' as const, size, offset: [0, up + size[1] / 2, 0] as Rgb, color })
/** Plain blocks: what stands on the lane until it is modelled */
const blocks = (height: number, shapes: UnitLook['shapes']): UnitLook => ({ height, blood: false, shapes })

const structures: Record<string, UnitLook> = {
	[TOWER]: blocks(4.6, [block([1.8, 3.4, 1.8]), block([2.2, 0.5, 2.2], 'team', 3.4), block([0.7, 0.7, 0.7], 'team', 3.9)]),
	[CORE_TOWER]: blocks(4.6, [block([1.6, 3.2, 1.6]), block([2, 0.5, 2], 'team', 3.2), block([0.9, 0.9, 0.9], 'team', 3.7)]),
	[GATEHOUSE]: blocks(3.4, [block([2.8, 1.8, 2.8]), block([2, 0.9, 2], 'team', 1.8)]),
	[CORE]: blocks(5.4, [block([3.8, 1.2, 3.8]), block([2.6, 2, 2.6], STONE, 1.2), block([1.6, 1.8, 1.6], 'team', 3.2)]),
	[SHOP]: blocks(2.4, [block([1.8, 1.3, 1.8], [0.42, 0.3, 0.2]), block([2.2, 0.3, 2.2], 'team', 1.3)]),
	'rc.shard': blocks(0.5, [block([0.5, 0.5, 0.16], [0.86, 0.5, 0.3]), block([0.24, 0.8, 0.14], [0.95, 0.75, 0.5], 0.05)]),
	'rc.deadtree': blocks(2.6, [
		block([0.45, 2.4, 0.45], [0.3, 0.25, 0.2]),
		block([1.5, 0.16, 0.16], [0.3, 0.25, 0.2], 1.6),
		block([0.16, 0.16, 1.2], [0.3, 0.25, 0.2], 2.1)
	]),
	'rc.burrtrap': blocks(0.5, [block([0.9, 0.12, 0.9], [0.24, 0.22, 0.2]), block([0.5, 0.3, 0.5], [0.5, 0.44, 0.36], 0.1)]),
	'rc.candle': blocks(0.9, [block([0.16, 0.6, 0.16], [0.85, 0.8, 0.68]), block([0.1, 0.2, 0.1], [1, 0.8, 0.35], 0.6)]),
	'rc.candle.far': blocks(1.1, [block([0.24, 0.8, 0.24], [0.6, 0.8, 0.78]), block([0.14, 0.24, 0.14], [0.7, 1, 0.95], 0.8)]),
	'rc.lantern': blocks(1.6, [block([0.3, 1.1, 0.3]), block([0.6, 0.5, 0.6], [1, 0.75, 0.3], 1.1)]),
	'rc.lamp': blocks(1, [block([0.5, 0.8, 0.5], [0.55, 0.95, 0.85])]),
	'rc.mast': blocks(4, [block([0.25, 4, 0.25], [0.3, 0.32, 0.36])]),
	'rc.wreck': blocks(0.7, [block([2.6, 0.5, 1.6], [0.36, 0.26, 0.18])]),
	'rc.bone': blocks(1, [block([1.3, 0.35, 0.35], [0.95, 0.9, 0.75], 0.2)]),
	'rc.arch': blocks(3, [block([0.4, 2.2, 0.4]), block([0.9, 0.3, 0.5], STONE, 2.2)]),
	'rc.arch.lit': blocks(3.6, [block([0.5, 3, 0.5], [0.95, 0.25, 0.2]), block([1.5, 0.4, 0.5], [1, 0.45, 0.3], 3)]),
	'rc.altar': blocks(1.3, [block([2, 0.7, 2]), block([1.4, 0.3, 1.4], [0.9, 0.85, 0.7], 0.7)]),
	'rc.windwall': blocks(2, [{ shape: 'box', size: [0.2, 1.7, 1], offset: [0, 0.85, 0], color: [0.75, 0.9, 0.95] }])
}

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
	abilities: ofMine(icons.abilities),
	buffs: ofMine(icons.buffs)
}

/** The client's own colour of mana, for a bar that only looks like one */
const MANA = '#4b6fff'

/** The player has one thing to command, so it is always in hand: nothing is ever selected away */
const inHand: GameFramePhase = {
	name: 'rc.inHand',
	run(_frame, client: GameClientApi) {
		const { state, ui, controller } = client
		const hero = [...state.entities.values()].find(({ owner, def, health }) => owner === state.playerId && health > 0 && HERO_IDS.includes(def.id))
		if (!hero) return
		const selected = ui.selection()
		if (selected.length !== 1 || selected[0].id !== hero.id) controller.select([hero.id])
	}
}

const look: GameView = presetView({
	ground,
	world: {
		camera: { pitch: 56, distance: 31, minDistance: 18, maxDistance: 34, yaw: 0, turn: false },
		fog: { explored: 0.6, unexplored: 0.6, softness: 2 }
	},
	fx: { pictures: PICTURES, defs: effects, abilities: { looks: own }, marks: { aim: 'ability' } },
	input: {
		...input,
		dragToFace: false,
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
				change: input?.keys?.actions?.change,
				hide: ['selection.*', 'group.*', 'hero.select.*', 'worker.*', 'select.army', 'order.circle', 'card.patrol', 'card.follow', 'card.hold']
			}
		}
	},
	units: {
		// (an image of Malcor wears his plate, or everybody would know which one is he)
		hud: {
			bars(entity) {
				const image = snapshotOf(entity.state, mirrored)
				return image && { show: true, label: `${image.level}  ${entity.def.name}`, extra: [{ value: image.mana, color: MANA }] }
			}
		},
		looks: { ...Object.fromEntries(Object.entries(looks).filter(([id]) => id in types)), ...called, ...structures }
	},
	packs: [heroesViewPack()],
	hud: {
		theme: hudTheme,
		icons: pictures,
		widgets,
		minimap: { size: 190, layers: [liesLayer] },
		describe: { match: ({ state }) => state.report.match as never },
		hide: [
			...['console', 'topBar', 'heroPanel', 'card', 'selection', 'resources', 'clock', 'idle', 'groups', 'heroes', 'lock', 'shop', 'minimapButtons'],
			...['layoutButton', 'legendButton', 'quickCast', 'leave', 'debugButton', 'objectives', 'allies', 'saves']
		]
	},
	framePhases: [inHand, linesPhase]
})

export const view: GameView = liteView(look, { visuals: look.units?.looks as Record<string, UnitVisual> })
