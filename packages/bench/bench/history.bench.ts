/**
 * The editor's history on a big map (design review D4): the example's `large` (128 × 128, 14k objects) with 300 lights,
 * 50 prefab instances and a game's kind of 200 things. One light moved 200 times (each a step, as a drag's steps
 * are), then one object turned, then one thing of the game's kind; every step undone and redone. Reports the milliseconds a
 * step takes to make, to undo and to redo, and the bytes the history holds for the steps (their JSON). Run with
 * `npm run bench`
 */
import { readFileSync } from 'node:fs'
import { it } from 'vitest'
import { createRegistry, type GameMap, type Rules, parseMap } from '@v12-engine/engine'
import { MapEditor } from '../../editor/src/editor/MapEditor'

const STEPS = 200
const LIGHTS = 300
const INSTANCES = 50
const THINGS = 200

function bigMap(): GameMap {
	const map = parseMap(JSON.parse(readFileSync(new URL('../../../apps/example/src/games/melee/maps/large.vgmap.json', import.meta.url), 'utf8')))
	map.environment = {
		...map.environment,
		lights: Array.from({ length: LIGHTS }, (_, i) => ({ id: i + 1, x: (i * 7) % map.width, z: (i * 13) % map.depth, range: 6 }))
	}
	// the instances of prefabs as the editor keeps them: each with its copy of what it put down
	const placed = { objects: map.objects.slice(0, 20).map((object) => ({ ...object })) }
	map.editor = {
		prefabs: Array.from({ length: INSTANCES }, (_, i) => ({
			id: i + 1,
			prefab: 'camp',
			version: 1,
			placed,
			parts: { objects: Object.fromEntries(placed.objects.map((object, n) => [object.id, 1_000_000 + i * 100 + n])) }
		}))
	}
	map.data.spawner = Array.from({ length: THINGS }, (_, i) => ({ id: i + 1, x: (i * 3) % map.width, z: (i * 5) % map.depth }))
	return map
}

function measure(what: string, step: (editor: MapEditor, n: number) => void): void {
	const editor = new MapEditor(bigMap(), createRegistry({ id: 'bench', name: 'Bench', units: [], abilities: [] } as Rules), undefined, {
		kinds: [{ id: 'spawner', name: 'Spawner' }],
		seed: 1
	})
	let bytes = 0
	editor.onOperation((operation, how) => {
		if (how === 'done') bytes += JSON.stringify(operation).length
	})
	let start = performance.now()
	for (let n = 0; n < STEPS; n++) step(editor, n)
	const made = (performance.now() - start) / STEPS
	start = performance.now()
	for (let n = 0; n < STEPS; n++) editor.undo()
	const undone = (performance.now() - start) / STEPS
	start = performance.now()
	for (let n = 0; n < STEPS; n++) editor.redo()
	const redone = (performance.now() - start) / STEPS
	console.log(
		`${what}: a step ${made.toFixed(3)} ms, undo ${undone.toFixed(3)} ms, redo ${redone.toFixed(3)} ms, ${(bytes / STEPS / 1024).toFixed(1)} KB held a step`
	)
}

it(`the history on the large map: ${STEPS} steps, undone and redone`, () => {
	for (let round = 0; round < 2; round++) {
		console.log(round ? 'measured:' : 'warm-up:')
		measure('a light moved', (editor, n) => editor.look.setLight(1, { x: 10 + (n % 50), z: 10 }))
		measure('an object turned', (editor, n) => editor.objects.transform([editor.map.objects[0].id], { facing: (n % 50) / 10 }))
		measure("a thing of the game's moved", (editor, n) => editor.things.setThing('spawner', 1, { x: 10 + (n % 50), z: 14 }))
	}
}, 120_000)
