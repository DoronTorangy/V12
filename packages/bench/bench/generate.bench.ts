/**
 * What a map made by a generator costs (world plan G1): the engine's preset with trees and rocks, two players, at
 * 256 and 512 cells a side, with and without a symmetry; and melee's own (its mines, camps and woods of tree units). Reports milliseconds a map, the middle of several rounds.
 * Run with `npm run bench`
 */
import { it } from 'vitest'
import { createRegistry, generateMap, type MapGenerator, type MapSymmetry, presetGenerator } from '@v12-engine/engine'
import { melee } from 'example/src/games/melee'

const registry = createRegistry(melee)
const generator = presetGenerator({ trees: ['nature/trees.glb'], rocks: ['nature/rock.glb'] })

const measure =
	(size: number, symmetry: MapSymmetry, made: MapGenerator = generator, label = '') =>
	() => {
		const rounds: number[] = []
		for (let round = 0; round < 5; round++) {
			const start = performance.now()
			generateMap(made, { seed: 7 + round, width: size, depth: size, players: 2, symmetry }, registry)
			rounds.push(performance.now() - start)
		}
		rounds.sort((a, b) => a - b)
		process.stdout.write(
			`generate${label} ${size}² ${symmetry}: ${rounds[2].toFixed(0)} ms a map (rounds: ${rounds.map((ms) => ms.toFixed(0)).join(', ')})\n`
		)
	}

it('a map of 256 cells a side', measure(256, 'none'))
it('a map of 256 cells a side, a half turn', measure(256, 'half'))
it('a map of 512 cells a side, both ways', measure(512, 'both'))
it('melee’s own: a map of 256 cells a side, a half turn', measure(256, 'half', melee.generator!, ' (melee)'))
