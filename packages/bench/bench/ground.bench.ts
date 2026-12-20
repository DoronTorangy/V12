/**
 * A stroke of a brush on a big map, as the editor paints it: every step works the terrain out again, and the ground
 * that is drawn from it. All of it (as it was), against the patch the step changed. Run with `npm run bench`.
 *
 * The renderer's part (handing the buffers to the card) is left out: what is measured is what is worked out (the
 * ground's buffers, `lite/ground/buffers.ts`)
 */
import { it } from 'vitest'
import { createMap, createRegistry, Rng, updateMapTerrain } from '@v12-engine/engine'
import { MapEditor } from '../../editor/src/editor/MapEditor'
import { GroundBuffers } from '../../client/src/lite/ground/buffers'
import { tileColors } from '../../client/src/client/groundColors'
import { melee } from 'example/src/games/melee'

const SIZE = 512
const STEPS = 60

function measure(patch: boolean): number {
	const registry = createRegistry(melee)
	const editor = new MapEditor(createMap({ width: SIZE, depth: SIZE }), registry)
	// hills, so the lowest and highest ground are not where the brush goes
	editor.map.ground.forEach((_, i) => (editor.map.ground[i] = 1 + Math.sin(i * 0.013) * 2))
	editor.map.ground[0] = -4
	editor.map.ground[1] = 16
	updateMapTerrain(editor.map, editor.terrain)
	const { indices } = editor.terrain.buildMesh()
	const count = editor.terrain.heights.length
	const rng = new Rng(1)
	const ground = new GroundBuffers(
		editor.terrain,
		indices,
		Float32Array.from({ length: count }, () => 1),
		Float32Array.from({ length: count }, () => rng.next() * 0.1)
	)
	const colors = tileColors(registry)
	ground.update(colors)
	editor.takeGroundChange()
	const start = performance.now()
	editor.brushes.beginStroke('raise', { x: 200, z: 200 }, { radius: 4, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 })
	for (let i = 0; i < STEPS; i++) {
		editor.brushes.continueStroke({ x: 200 + i, z: 200 }, 1 / 60)
		const change = editor.takeGroundChange()
		if (patch) ground.update(colors, change === 'all' || !change ? undefined : change)
		else {
			// as it was: the whole terrain, and the whole ground
			updateMapTerrain(editor.map, editor.terrain)
			ground.update(colors)
		}
	}
	editor.brushes.endStroke()
	return (performance.now() - start) / STEPS
}

it(`a stroke on a ${SIZE} × ${SIZE} map`, () => {
	// warm up
	measure(true)
	measure(false)
	const whole = measure(false)
	const patch = measure(true)
	console.log(`ground of ${SIZE} × ${SIZE}, a step of a stroke: all of it ${whole.toFixed(1)} ms, the patch ${patch.toFixed(2)} ms`)
}, 60_000)
