import {
	defaultHeroSpellSet,
	defineCellLayer,
	foliagePack,
	type GameMap,
	presetFoliageStyles,
	type Rules,
	hotRules,
	objectiveVictory,
	prefabsFrom,
	layData,
	heroesPack,
	useDefaults,
	type World
} from '@v12-engine/engine'
import { ENEMY, PLAYER } from './ids'
import { mapKeyOf, maps } from './maps'
import { homecoming, homecomingListeners, homecomingSequences, outpost, redHand, reinforcements } from './missions/homecoming'
import { siege, siegeListeners, siegeSequences } from './missions/siege'
import { parley, vargasMen, warlord, warlordListeners, warlordSequences } from './missions/warlord'
import { countKills, kills } from './kills'
import { tiles } from './tiles'
import { abilities, buffs, effects, items, itemTags, units } from './units'
import { nextWave, reportWaves, siegeWaves, waveBeaten, waveComing, waveListeners, waves, wavesFile, waveTimers } from './waves'
import dataFile from './data.json'
import watchpost from './prefabs/watchpost.prefab.json'

export { campaignMap, DEFAULT_MAP, maps } from './maps'
export { ENEMY, MSG, PLAYER, UNIT, type CampaignMessage, type CampaignResource, type CampaignUnit } from './ids'
export { homecoming, siege, warlord }
export { kills } from './kills'
export { homecomingCarry, type RoadData, siegeCarriedIn, warlordCarry } from './carry'
export { builtWaves, readWaves, siegeWaves, type Wave, WAVE_UNITS, wavesFile, wavesOf } from './waves'

/**
 * The campaign's game: a game module of its own on the engine's public API, and nothing else. Its missions are won
 * and lost by their objectives (`objectiveVictory`), not by who has buildings left; each mission's rules are in
 * `missions/`, and the maps say which mission they are (`startMission`)
 *
 * What it brings, and what of the engine it uses for that:
 * - its units, buildings, hero, abilities, items (data: `units.ts`), and what the editor's Data panel may change of them
 * - a resource, gold, dug at mines and paid as bounty
 * - the waves of the siege (`waves.ts`): timers, a component in the world, an event, a command to call one in early
 * - how many each tower has killed (`kills.ts`): a component of an entity every player is sent, which its view pins
 *   over the tower
 * - missions: objectives, sequences of dialog and cinematics, areas of the map the rules watch, timers, prefabs, and
 *   computer players that are mission brains (`@v12-engine/engine/ai`), each listed so that a save finds it by its id
 * - two of the engine's hero spells for the knight (`useDefaults`: of the set, only those he brings; `all` would take
 *   the nine, to give heroes in the Data panel), and the engine's item tags its items say
 */
export const campaign: Rules = layData(
	useDefaults(
		{
			// the maps of this game say they are its own by this id: change it, and change theirs (`"game"`) with it
			id: 'desktop',
			name: 'The Long Road',
			units,
			abilities,
			buffs,
			items,
			// what its items' tags are called and look like (the shop's filters and search)
			tags: itemTags,
			effects,
			resources: [{ id: 'gold', name: 'Gold', start: 300 }],
			currency: 'gold',
			// its hero, who earns levels and is brought back at an altar, and the creeps' camps (`heroesPack`); the grass of
			// its maps, which hides who stands in the tall of it and burns (`foliagePack`)
			packs: [heroesPack(), foliagePack({ layer: 'grass' })],
			tiles,
			// grass painted on the maps, each value a style of it: a meadow, and tall grass that hides who stands in it.
			// How each looks is the view's (`ground.cellLayers.grass`), by the same names (`presetFoliage`)
			cellLayers: [
				defineCellLayer({
					id: 'grass',
					name: 'Grass',
					color: [0.4, 0.72, 0.28],
					values: [
						{ value: 1, name: 'Meadow', foliage: presetFoliageStyles.meadow },
						{ value: 2, name: 'Tall grass', color: [0.25, 0.5, 0.18], foliage: presetFoliageStyles.tallGrass }
					]
				})
			],
			// the maps it ships: a save of a game on one keeps only what changed of its ground
			maps: Object.values(maps),
			// the outpost in code, and the designers' prefabs (`prefabs/*.prefab.json`), as the rules may spawn them too
			prefabs: [outpost, ...prefabsFrom({ 'watchpost.prefab.json': watchpost }, { prefix: 'campaign.' })],
			brains: [redHand, vargasMen],
			commands: [nextWave],
			listeners: [...waveListeners, countKills, ...homecomingListeners, ...siegeListeners, ...warlordListeners],
			timers: [...waveTimers, reinforcements],
			files: [wavesFile],
			sequences: [...homecomingSequences, ...siegeSequences, ...warlordSequences],
			// what it keeps of its own: the waves' state, each tower's kills (sent to everyone, pinned over it by the view), and
			// the answer at Varga's gate
			components: [waves, kills, parley],
			events: [waveBeaten, waveComing],
			editor: {
				// the player and the Red Hand, always: the editor sets where they start, not who they are
				players: [
					{ id: PLAYER, name: 'Aldric', team: 1, color: [0.2, 0.45, 0.95] },
					{ id: ENEMY, name: 'The Red Hand', team: 2, color: [0.9, 0.2, 0.18], controller: 'computer' }
				],
				playersNote: 'Aldric is you. The Red Hand is the computer, as each mission says.',
				// where the game names a unit type beyond the map: the waves that send it (Used by, Find references)
				references: (ref, _map, registry) =>
					'type' in ref
						? siegeWaves({ registry }).flatMap((wave, i) =>
								wave.units.some((unit) => unit.type === ref.type) ? [{ what: `wave ${i + 1}`, where: 'waves.json' }] : []
							)
						: []
			},
			victory: objectiveVictory,
			report: (world) => reportWaves(world),
			// a save made before a patch is loaded after it (`saves.migrate` takes the step)
			saves: { version: 1 },
			// what the editor's Data panel may change, kept in `data.json`: numbers and prices, never what a unit is
			editable: {
				units: (def) =>
					def.kind === 'building'
						? ['name', { path: 'stats.health', min: 1 }, 'stats.armor', { path: 'cost.gold', kind: 'integer', min: 0 }, 'buildTime']
						: def.kind === 'unit'
							? [
									'name',
									{ path: 'stats.health', min: 1 },
									'stats.attackDamage',
									'stats.attackSpeed',
									'stats.armor',
									'stats.moveSpeed',
									{ path: 'cost.gold', kind: 'integer', min: 0 }
								]
							: null,
				abilities: [{ path: 'cooldown', min: 0 }, { path: 'manaCost', min: 0 }, 'description'],
				items: [{ path: 'cost.gold', kind: 'integer', min: 0 }, 'description']
			}
		},
		[defaultHeroSpellSet()],
		{ heroSpells: { only: ['barrier', 'purify'] } }
	),
	dataFile
)

/** Each map's mission, by the map's file: what `startMission` gives a world made from it */
const MISSIONS: Record<string, (world: World, fresh: boolean) => void> = { homestead: homecoming, fort: siege, pass: warlord }

/**
 * Gives a world the mission of the map it was made from: the campaign's scene does it with `fresh` as it knows it;
 * the editor's Play here, a server and the tests do it through `start` with a fresh world. A map of none (one made in
 * the editor for trying things) gets no mission: the game plays on, won by nobody
 */
export function startMission(world: World, map: Pick<GameMap, 'name'> | undefined, fresh = true): void {
	const key = map && mapKeyOf(map)
	const mission = key && MISSIONS[key]
	if (mission) mission(world, fresh)
}

// saved while it runs in the dev server: the games and editors of the page take the new version (hot reload)
if (import.meta.hot) import.meta.hot.accept((module) => hotRules(import.meta.hot, campaign, module?.campaign))
