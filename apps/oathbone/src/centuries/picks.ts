/** What each seat picks before a match, as a lobby offers it, and the worlds a server makes of those picks */
import type { GameMap, LobbySetting } from '@v12-engine/engine'
import { type GameMode, mapMode } from '@v12-engine/engine/server'
import { HEROES, HERO_IDS } from './heroes/index'
import { begin, DRAWN, type Pick } from './match'
import { rules } from './rules'
import { VOW_IDS, vows } from './vows'

export const seatSettings: Record<'hero' | 'vow', LobbySetting> = {
	// (a seat nobody chose for draws one made for its place as the match begins: `begin`)
	hero: {
		label: 'Hero',
		options: [DRAWN, ...HERO_IDS],
		labels: { [DRAWN]: 'Drawn by lot', ...Object.fromEntries(HEROES.map(({ unit }) => [unit.id, unit.name])) },
		default: DRAWN
	},
	vow: { label: 'Vow', options: [...VOW_IDS], labels: Object.fromEntries(vows.map(({ id, name }) => [id, name])), default: VOW_IDS[0] }
}

/** A match on a map, with everybody on the hero and the vow of their seat */
export function matchOn(map: GameMap): GameMode {
	const mode = mapMode(rules, map, { onStart: () => {} })
	return {
		...mode,
		id: 'red-centuries',
		name: map.name,
		seatSettings,
		async makeWorld(settings, context) {
			const world = await mode.makeWorld(settings, context)
			begin(world, Object.fromEntries(Object.entries(context?.seats ?? {}).map(([player, seat]) => [player, seat as Partial<Pick>])))
			return world
		}
	}
}
