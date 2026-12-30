/** What the mountain is painted with: snow at its foot, ash where people burn things, basalt that is warm where the fire is near */
import type { GameMap } from '@v12-engine/engine'
import { along, blob, both, disc, ease, either, everywhere, type Field, heightAt, not, paint, paintSteep, sow, STYLE, patches } from '../lib'
import { shore } from './bay'
import { AT, HIGH, insideRock, lake, thinIce } from './land'
import type { Ways } from './ways'

/** From a height on, over so many cells of climbing */
const above =
	(map: GameMap, least: number, over = 2): Field =>
	(x, z) =>
		ease(least, least + over, heightAt(map, x, z))

/** The moths' own dark, spread round their camp and down to the lake's head */
export const mothland: Field = either(
	blob(AT.mothcamp.x, AT.mothcamp.z, 27, { ragged: 0.25, edge: 8 }),
	blob(48, 124, 13, { ragged: 0.4, edge: 6, seed: 5 })
)
/** Where the kilns are, and what comes out of them comes down */
export const kilnland: Field = either(
	blob(AT.cinderyard.x, AT.cinderyard.z, 30, { ragged: 0.25, edge: 9 }),
	blob(AT.court.x, AT.court.z, 20, { ragged: 0.3, edge: 7, seed: 6 }),
	blob(AT.kiln.x, AT.kiln.z, 31, { ragged: 0.2, edge: 6, seed: 7 })
)
/** The village under the great gate */
export const village: Field = blob(AT.ashfoot.x, AT.ashfoot.z, 23, { ragged: 0.3, edge: 8, seed: 9 })

export function painted(map: GameMap, laid: Ways, tunnels: Field): void {
	const worn = either(...Object.values(laid).map((line) => along(line, 4.5, 2)))
	const off = not(either(worn, lake, shore))
	paint(map, off, 'snow', ['snowPatches', 0.3, 9], ['troddenSnow', 0.12, 6])
	paint(map, both(off, village), 'snowPatches', ['ash', 0.4, 6], ['snow', 0.3, 8], ['cinder', 0.15, 4])
	paint(map, both(off, kilnland), 'ash', ['cinder', 0.35, 7], ['snowPatches', 0.25, 8], ['scree', 0.15])
	paint(map, both(off, mothland), 'nightSoil', ['moss', 0.3, 6], ['snowPatches', 0.3, 7])
	paint(map, both(off, disc(AT.kiln.x, AT.kilnMouth.z - 4, 17, 6)), 'warmBasalt', ['cinder', 0.3, 5], ['ash', 0.15])
	paint(map, disc(AT.camp.x, AT.camp.z, 16, 5), 'troddenSnow', ['snowPatches', 0.35, 6], ['snow', 0.2])
	paintSteep(map, off, 0.62, 'scree', ['snowPatches', 0.35, 5])
	paintSteep(map, both(off, above(map, HIGH.yards - 3), either(kilnland, disc(AT.kiln.x, AT.kiln.z, 50, 10))), 0.62, 'cinder', ['scree', 0.4, 5])
	paint(map, insideRock(tunnels), 'scree', ['snowPatches', 0.45, 6], ['snow', 0.2])
	paint(map, tunnels, 'cinder', ['warmBasalt', 0.35, 5], ['ash', 0.25])

	// before the kiln a little snow holds out, in the middle of everything: something will lie there in the end
	paint(map, both(blob(112.6, 180, 9.5, { ragged: 0.6, edge: 5, seed: 12 }), patches(12, 4, 0.7, 0.3)), 'snowPatches')
	paint(map, blob(112.6, 180, 4.6, { ragged: 0.6, edge: 2.5, seed: 13 }), 'troddenSnow', ['snow', 0.35, 3])

	// white is what bears: the snow lies on it in long drifts, trodden where people cross. Where it is thin it is blue
	paint(map, lake, 'snow', ['troddenSnow', 0.4, 7], ['snowPatches', 0.12, 9])
	for (const { x, z, radius } of thinIce) paint(map, blob(x, z, radius, { ragged: 0.2, edge: 1 }), 'ice')

	const open = both(off, not(either(tunnels, kilnland)))
	sow(map, both(open, not(mothland), patches(4, 7, 0.32)), STYLE.snowGrass)
	sow(map, both(open, mothland, patches(5, 6, 0.4)), STYLE.glowPlants)
	sow(map, both(kilnland, off, everywhere, patches(6, 6, 0.12)), STYLE.dryGrass)
}
