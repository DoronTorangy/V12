/** What grows on the mountain and what lies on it: firs under snow at its foot, sooted trunks where the ash falls, the moths' wood, bare rock on top */
import type { GameMap } from '@v12-engine/engine'
import { along, both, disc, ease, either, type Field, heightAt, not, patches, scatter, slopeAt, times, wood } from '../lib'
import { kilnland, mothland, village } from './ground'
import { shore } from './bay'
import { AT, HIGH, insideRock, lake } from './land'
import type { Ways } from './ways'

export function grown(map: GameMap, laid: Ways, tunnels: Field): void {
	const worn = either(...Object.values(laid).map((line) => along(line, 7, 3)), tunnels)
	const camps = either(
		...[AT.camp, AT.cinderyard, AT.mothcamp].map(({ x, z }) => disc(x, z, 17, 3)),
		...[AT.westVein, AT.eastVein].map(({ x, z }) => disc(x, z, 11, 3)),
		// (before the lower gate the four stand and look up: nothing grows between them and the mountain)
		disc(112, 63, 11, 2)
	)
	const shelf = disc(AT.kiln.x, AT.kiln.z - 1, 25, 4)
	const lived = disc(AT.ashfoot.x, AT.ashfoot.z, 19, 5)
	const open = not(either(worn, camps, shelf, lived, shore, times(lake, 1.6)))
	const high: Field = (x, z) => ease(HIGH.shelf + 3, HIGH.shelf + 14, heightAt(map, x, z))
	const cold = both(open, not(either(kilnland, mothland, village)), not(high))

	wood(map, both(cold, patches(12, 21, 0.62, 0.3)), 'snow', { density: 1.05 })
	// down where the camp stands the firs are green under the snow, and close
	wood(
		map,
		both(cold, (_x, z) => ease(76, 58, z), patches(17, 15, 0.45, 0.3)),
		'fir',
		{ density: 0.6, seed: 14 }
	)
	wood(map, both(open, mothland, patches(13, 14, 0.75, 0.3)), 'moth', { density: 1.05, seed: 15 })
	wood(map, both(open, either(kilnland, village), not(high), patches(14, 15, 0.5, 0.3)), 'burnt', { density: 0.9, seed: 16 })
	wood(map, both(insideRock(tunnels), patches(18, 12, 0.45, 0.3)), 'snow', { density: 0.7, seed: 17 })

	scatter(map, both(not(lake), not(either(kilnland, mothland, shore))), 'snowfield', { density: 0.05 })
	scatter(map, both(kilnland, not(shelf)), 'cinders', { density: 0.12, seed: 2 })
	scatter(map, both(shelf, not(worn)), 'cinders', { density: 0.05, seed: 3 })
	scatter(map, both(mothland, not(lake)), 'petals', { density: 0.1, seed: 4 })
	scatter(map, either(insideRock(tunnels), both(open, high)), 'boulders', { density: 0.02, seed: 5 })
	scatter(map, both(open, kilnland), 'darkBoulders', { density: 0.012, seed: 6 })
	scatter(map, cold, 'boulders', { density: 0.006, seed: 7 })

	// what lies flat hangs on a wall, and its underside is seen from below: there only what has roots stays
	map.doodads = map.doodads.filter(({ model, x, z }) => !/rock_|pebble_|stump_|log_|branch_/.test(model) || slopeAt(map, x, z) < 0.6)
	// and no rock lies in a way so that a hero has to turn round: they are wider than those who follow them
	const ways = either(...Object.values(laid).map((line) => along(line, 5, 1)), tunnels)
	map.doodads = map.doodads.filter(({ model, x, z, radius }) => !radius || !/rock_|stump_|tree_|pine_/.test(model) || ways(x, z) < 0.2)
}
