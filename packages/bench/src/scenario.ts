/**
 * A fight to measure with (S54): two armies of footmen that do not die, at each other in the middle of a flat map, so
 * that the simulation has the same work for as long as it is watched. Run in the page's thread or in a worker, from
 * the same code: `bench.html?n=300` and `bench.html?n=300&worker=1`.
 *
 * And a battle (effects plan H1, `bench.html?scenario=battle`): what the fight's looks cost, deaths, collapses,
 * construction and explosions at a steady rate (`battleStart`)
 */
import { createMap, harvesterOf, type GameMap, type World, underConstruction, fighting } from '@v12-engine/engine'

export const RED = 1
export const BLUE = 2
const SIZE = 160

export function benchMap(options: { bushes?: boolean } = {}): GameMap {
	const map = createMap({ name: 'The measuring ground', width: SIZE, depth: SIZE, game: 'melee' })
	// patches of bush over about a third of it, the same every time: tall grass to draw, and to hide in
	if (options.bushes) {
		const bush = new Uint8Array(SIZE * SIZE)
		let seed = 12345
		const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
		for (let i = 0; i < (SIZE * SIZE) / 60; i++) {
			const x = next() * SIZE
			const z = next() * SIZE
			const radius = 2 + next() * 3
			for (let cz = Math.max(0, Math.floor(z - radius)); cz < Math.min(SIZE, Math.ceil(z + radius)); cz++)
				for (let cx = Math.max(0, Math.floor(x - radius)); cx < Math.min(SIZE, Math.ceil(x + radius)); cx++)
					if ((cx + 0.5 - x) ** 2 + (cz + 0.5 - z) ** 2 <= radius * radius) bush[cz * SIZE + cx] = 1
		}
		map.cells = { bush }
	}
	map.players = [
		{ id: RED, name: 'Red', team: 1, color: [0.85, 0.15, 0.12], start: { x: SIZE / 2, z: SIZE / 2 } },
		{ id: BLUE, name: 'Blue', team: 2, color: [0.16, 0.38, 0.95], start: { x: SIZE / 2, z: SIZE / 2 } }
	]
	return map
}

/** `each` footmen a side, in blocks either side of the middle, sent at each other; a hall each, far from it, so nobody has won */
export function benchStart(world: World, each: number): void {
	// nobody dies: the fight goes on as it began
	world.redefine('units', 'footman', { stats: { health: 10_000_000 } })
	world.spawn('townhall', RED, { x: 12, z: 12 })
	world.spawn('townhall', BLUE, { x: SIZE - 12, z: SIZE - 12 })
	const rows = Math.ceil(Math.sqrt(each / 2))
	const middle = SIZE / 2
	for (const [player, side] of [
		[RED, -1],
		[BLUE, 1]
	] as const) {
		const ids: number[] = []
		for (let i = 0; i < each; i++) {
			const row = i % rows
			const column = Math.floor(i / rows)
			ids.push(world.spawn('footman', player, { x: middle + side * (6 + column * 1.1), z: middle + (row - rows / 2) * 1.1 }).id)
		}
		world.issue({ type: 'order', player, entities: ids, order: { type: 'attackMove', point: { x: middle - side * 20, z: middle } } })
	}
	world.fog.setRevealed(world.player(RED).team, true)
}

/** The battle's units, by share: most footmen, riflemen behind them, a few catapults whose shots go off where they land */
const ARMY: readonly [string, number][] = [
	['footman', 0.6],
	['rifleman', 0.3],
	['catapult', 0.1]
]
/** Where each side's outposts stand (farms and towers, put back as they fall), and where its peasants build */
const OUTPOSTS = [-24, -12, 0, 12, 24]
const SITES = [-30, -18, -6, 6, 18, 30]

/**
 * A battle that goes on at a steady rate (effects plan H1): `each` units a side, topped up from its edge every second
 * as they die and sent at the other side's hall; a row of outposts a side in the middle, put back every ten seconds as
 * they fall (collapses, and towers shooting); peasants a side building farms that are let go once up (construction in
 * stages, and more collapses). Everything that dies is what the measure is of: deaths, debris, burning, explosions
 */
export function battleStart(world: World, each: number): void {
	const middle = SIZE / 2
	const sides = [
		{ player: RED, side: -1, enemy: { x: SIZE - 8, z: middle } },
		{ player: BLUE, side: 1, enemy: { x: 8, z: middle } }
	] as const
	// halls that do not fall, at the middle of each edge so that the armies' ways meet: nobody wins, and the battle goes
	// on as long as it is watched
	world.redefine('units', 'townhall', { stats: { health: 10_000_000 } })
	// what the map's starts gave each side, in the middle where the battle is, let go once its hall at the edge stands
	for (const { player, side } of sides) {
		const start = [...world.entities.values()].filter((entity) => entity.alive && entity.owner === player)
		world.spawn('townhall', player, { x: middle + side * (middle - 8), z: middle })
		for (const entity of start) world.kill(entity)
	}
	let made = 0
	const peasants = new Map<number, number[]>()
	for (const { player, side } of sides) {
		const ids: number[] = []
		for (let i = 0; i < 4; i++) ids.push(world.spawn('peasant', player, { x: middle + side * 66, z: middle + (i - 1.5) * 4 }).id)
		peasants.set(player, ids)
	}
	const outposts = () => {
		for (const { player, side } of sides)
			OUTPOSTS.forEach((dz, i) => {
				const at = { x: middle + side * (i % 2 ? 20 : 28), z: middle + dz }
				const taken = [...world.entities.values()].some(
					(entity) => entity.alive && entity.isStructure && Math.abs(entity.pos.x - at.x) < 2 && Math.abs(entity.pos.z - at.z) < 2
				)
				if (!taken) world.spawn(i % 2 ? 'tower' : 'farm', player, at)
			})
	}
	outposts()
	world.addSystem({
		name: 'bench.battle',
		every: world.tickRate,
		update(world) {
			for (const { player, side, enemy } of sides) {
				const army = [...world.entities.values()].filter(
					(entity) => entity.alive && entity.owner === player && entity.isUnit && entity.get(fighting) && !harvesterOf(entity)
				)
				const wave: number[] = []
				for (let missing = each - army.length; missing > 0; missing--) {
					made++
					let pick = (made * 0.618) % 1
					const type = ARMY.find(([, share]) => (pick -= share) < 0)?.[0] ?? 'footman'
					wave.push(world.spawn(type, player, { x: middle + side * 62, z: middle + ((made * 7) % 60) - 30 }).id)
				}
				if (wave.length) world.issue({ type: 'order', player, entities: wave, order: { type: 'attackMove', point: enemy } })
				// building farms, which go once they are up and a new one is begun. What a farm let go leaves (melee's ruins,
				// RV96) is taken away at once, or a peasant would wait on its site for ever and no farm go up again
				for (const ruin of world.entities.values())
					if (
						ruin.alive &&
						ruin.def.id.startsWith('ruins') &&
						Math.abs(ruin.pos.x - (middle + side * 70)) < 3 &&
						SITES.some((z) => Math.abs(ruin.pos.z - (middle + z)) < 3)
					)
						world.kill(ruin)
				world.player(player).resources.gold = 100_000
				world.player(player).resources.lumber = 100_000
				for (const [i, id] of (peasants.get(player) ?? []).entries()) {
					const peasant = world.entities.get(id)
					if (!peasant?.alive || peasant.orders.length) continue
					const site = { x: middle + side * 70, z: middle + SITES[(i + Math.floor(world.tick / world.tickRate / 5)) % SITES.length] }
					for (const farm of world.entities.values())
						if (
							farm.alive &&
							farm.owner === player &&
							farm.def.id === 'farm' &&
							!underConstruction(farm) &&
							Math.abs(farm.pos.x - site.x) < 3 &&
							Math.abs(farm.pos.z - site.z) < 3
						)
							world.kill(farm)
					world.issue({ type: 'order', player, entities: [id], order: { type: 'build', unitType: 'farm', point: site } })
				}
			}
			if (world.tick % (world.tickRate * 10) === 0) outposts()
		}
	})
	world.fog.setRevealed(world.player(RED).team, true)
}
