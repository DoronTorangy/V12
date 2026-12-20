/**
 * The movement's look ahead in a crowd (architecture plan E10): mixed armies of 1000 a side (most footmen, some of
 * radius 0.7 and 1.0, nobody dies) attack-moving into each other, where every walker looks ahead for units standing in
 * its way and the knots they make. Reports the median milliseconds a tick, and of that the movement system's, and the
 * world's fingerprint at the end: a change that should leave the game as it was leaves it the same. Run with
 * `npm run bench -w bench -- lookAhead`.
 */
import { it } from 'vitest'
import { createWorldFromMap, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { worldFingerprint } from '@v12-engine/engine/testing'
import { melee } from 'example/src/games/melee'
import { benchMap, BLUE, RED } from '../src/scenario'

const EACH = 1000
const WARM = 200
const TICKS = 300
const ROUNDS = 3
const SIZE = 160

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]

it(`look ahead: mixed armies of ${EACH} a side`, async () => {
	setDebugChecks(false)
	const ogre = melee.units.find((unit) => unit.id === 'ogre') as UnitTypeDef
	const footman = melee.units.find((unit) => unit.id === 'footman') as UnitTypeDef
	const mid: UnitTypeDef = { ...ogre, id: 'mid', radius: 0.7, abilities: [], race: footman.race }
	const giant: UnitTypeDef = { ...ogre, id: 'giant', radius: 1.0, abilities: [], race: footman.race }
	const rules: Rules = { ...melee, units: [...melee.units, mid, giant] }
	const ticks: number[] = []
	const moves: number[] = []
	let fingerprint = ''
	for (let round = 0; round < ROUNDS; round++) {
		const world = await createWorldFromMap({ map: benchMap(), rules, seed: 7 })
		for (const id of ['footman', 'mid', 'giant']) world.redefine('units', id, { stats: { health: 10_000_000 } })
		world.spawn('townhall', RED, { x: 12, z: 12 })
		world.spawn('townhall', BLUE, { x: SIZE - 12, z: SIZE - 12 })
		const rows = Math.ceil(Math.sqrt(EACH / 2))
		const middle = SIZE / 2
		for (const [player, side] of [
			[RED, -1],
			[BLUE, 1]
		] as const) {
			const ids: number[] = []
			for (let i = 0; i < EACH; i++) {
				const type = i % 20 === 0 ? 'giant' : i % 20 < 4 ? 'mid' : 'footman'
				const row = i % rows
				const column = Math.floor(i / rows)
				ids.push(world.spawn(type, player, { x: middle + side * (6 + column * 1.3), z: middle + (row - rows / 2) * 1.3 }).id)
			}
			world.issue({ type: 'order', player, entities: ids, order: { type: 'attackMove', point: { x: middle - side * 20, z: middle } } })
		}
		world.fog.setRevealed(world.player(RED).team, true)
		// the movement system's own time, apart from the rest of the tick
		const movement = world.systems.find((system) => system.name === 'movement')!
		const update = movement.update!
		let moving = 0
		movement.update = (w, dt) => {
			const start = performance.now()
			update.call(movement, w, dt)
			moving += performance.now() - start
		}
		for (let i = 0; i < WARM; i++) world.step()
		moving = 0
		const start = performance.now()
		for (let i = 0; i < TICKS; i++) world.step()
		ticks.push((performance.now() - start) / TICKS)
		moves.push(moving / TICKS)
		// the system is the engine's one, every world's: as it was for the next
		movement.update = update
		fingerprint = worldFingerprint(world)
		world.dispose()
	}
	process.stdout.write(
		`LOOK AHEAD (${EACH} a side, mixed): ${median(ticks).toFixed(3)} ms a tick, movement ${median(moves).toFixed(3)} ms ` +
			`(ticks: ${ticks.map((ms) => ms.toFixed(3)).join(', ')}), fingerprint ${fingerprint}\n`
	)
}, 600000)
