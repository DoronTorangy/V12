/**
 * A few big units among many small ones (architecture plan E4): the bench fight with a handful of ogres made huge
 * (radius 3) in each army, against the same fight with none. Reports milliseconds a tick, and what the grid's queries
 * around every unit cost alone (as the movement asks for its neighbours). Run with
 * `npm run bench -w bench -- bigUnits`.
 */
import { it } from 'vitest'
import { createWorldFromMap, type World } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { melee } from 'example/src/games/melee'
import { benchMap, benchStart, BLUE, RED } from '../src/scenario'

const EACH = 500
const TICKS = 300
const ROUNDS = 5

/** `count` ogres a side, made big and not to die, in the middle of each army, sent along with it */
function addGiants(world: World, count: number): void {
	world.redefine('units', 'ogre', { radius: 3, stats: { health: 10_000_000 } })
	for (const [player, side] of [
		[RED, -1],
		[BLUE, 1]
	] as const) {
		const ids: number[] = []
		for (let i = 0; i < count; i++) ids.push(world.spawn('ogre', player, { x: 80 + side * (10 + i * 4), z: 80 + (i % 3) * 6 - 6 }).id)
		world.issue({ type: 'order', player, entities: ids, order: { type: 'attackMove', point: { x: 80 - side * 20, z: 80 } } })
	}
}

const measure = (giants: number) => async () => {
	setDebugChecks(false)
	const ticks: number[] = []
	const queries: number[] = []
	for (let round = 0; round < ROUNDS; round++) {
		const world = await createWorldFromMap({ map: benchMap(), rules: melee, seed: 7 })
		benchStart(world, EACH)
		if (giants) addGiants(world, giants)
		for (let i = 0; i < 200; i++) world.step()
		let start = performance.now()
		for (let i = 0; i < TICKS; i++) world.step()
		ticks.push((performance.now() - start) / TICKS)
		// the grid alone: a query around every unit, as far as the movement looks for its neighbours
		const units = [...world.units.values()]
		const out: unknown[] = []
		let found = 0
		start = performance.now()
		for (let pass = 0; pass < 50; pass++)
			for (const unit of units) found += world.spatial.query(unit.pos.x, unit.pos.z, unit.def.radius + 1, out as never).length
		queries.push(((performance.now() - start) * 1000) / (50 * units.length))
		if (round === 0) process.stdout.write(`  (${giants} giants a side: ${(found / (50 * units.length)).toFixed(1)} found a query)\n`)
		world.dispose()
	}
	const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
	process.stdout.write(
		`BIG UNITS (${giants} a side, ${EACH} footmen a side): ${median(ticks).toFixed(4)} ms a tick, ${median(queries).toFixed(3)} µs a query ` +
			`(ticks: ${ticks.map((ms) => ms.toFixed(3)).join(', ')})\n`
	)
}

it('the bench fight, no big units', measure(0), 600000)
it('the bench fight, 3 big units a side', measure(3), 600000)
