/** Mission V, a part at a time and then from the lake to the end: the clock and what buys time, the snow, the ice, the gates, the one before the kiln, the dark */
import { type Entity, isGateOpen, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'
import { describe, expect, it } from 'vitest'
import type { Difficulty } from '../src/game/difficulty'
import { addTime, away, isSomeone, order, timeLeft } from '../src/game/lib/index'
import { DUSK, GUARD, spot } from '../src/game/missions/coldmountain/places'
import { rules } from '../src/game/rules'
import { type LandTile, tiles } from '../src/game/tiles'
import { ENEMY, PLAYER, RIVAL } from '../src/ids'
import { beginMission, unwatched } from './lib/mission'
import { play } from './lib/world'

const CLOCK = 'blackfurnace'
const OURS = ['orsen', 'vaela', 'torrun', 'sylie', 'ashka', 'oma']

const quests = (world: World) => Object.fromEntries(world.objectives.of(PLAYER).map(({ id, status }) => [id.split('.').at(-1), status]))
const lostBy = (world: World) => world.objectives.of(PLAYER).find(({ status, reason }) => status === 'failed' && reason)?.reason?.key
const army = (world: World) => world.find({ owner: PLAYER }).filter((one) => isSomeone(one) && !one.hidden && !one.def.tags?.includes('worker'))
const count = (world: World, ...ids: LandTile[]) => {
	const wanted = new Set(ids.map((id) => tiles.findIndex((tile) => tile.id === id) + 1))
	return world.terrain.tiles.reduce((sum, tile) => sum + (wanted.has(tile) ? 1 : 0), 0)
}

/** The mission past its opening, with the two hosts asleep: a part of it alone is looked at */
async function begun(difficulty: Difficulty = 'normal') {
	const { world, films } = await beginMission('coldmountain', difficulty)
	play(world, 2)
	return { world, films }
}
const falls = (world: World, all: readonly Entity[]) => all.forEach((one) => world.kill(one))
const brings = (world: World, at: string, kinds: Partial<Record<Folk, number>> = {}) => {
	const { x, z } = spot(world, at)
	const heroes = OURS.map((name) => world.named(name)).filter((one): one is Entity => !!one?.alive && one.owner === PLAYER)
	for (const [i, one] of heroes.entries()) world.place(one, { x: x - 3 + i * 1.5, z })
	for (const [kind, many] of Object.entries(kinds))
		for (let i = 0; i < many; i++) world.spawn(kind, PLAYER, { x: x - 6 + (i % 9) * 1.4, z: z - 2 - Math.floor(i / 9) * 1.4 })
}

/** Goes at whoever is left, as somebody simple does: everyone together, the heroes casting what they have */
function fights(world: World, second: number): void {
	for (const name of OURS) for (const ability of world.named(name)?.abilities ?? []) if (world.named(name)!.owner === PLAYER) ability.autocast = true
	if (second % 3) return
	const all = army(world)
	if (!('malcor' in quests(world))) return order(world, all, { type: 'attackMove', point: spot(world, 'shelf') })
	const malcor = world.named('malcor')
	const lamps = ['lamp1', 'lamp2', 'lamp3'].map((name) => spot(world, name))
	for (const [i, one] of all.entries())
		order(world, [one], {
			type: 'attackMove',
			point: malcor?.alive && !malcor.hidden ? { x: malcor.pos.x, z: malcor.pos.z } : lamps[(i + Math.floor(second / 12)) % lamps.length]
		})
}

describe('the cold mountain', () => {
	it('burns the borders away as its clock runs out, and a broken vent buys time', async () => {
		const { world, films } = await begun()
		expect(films).toEqual(['coldmountain.opening'])
		expect(quests(world)).toMatchObject({ kiln: 'open', climb: 'open', vents: 'open' })

		play(world, 120)
		const before = timeLeft(world, CLOCK)!
		falls(world, [world.named('kiln-vent1')!])
		play(world, 0.5)
		expect(timeLeft(world, CLOCK)! - before).toBeGreaterThan(80)

		addTime(world, CLOCK, 1 - timeLeft(world, CLOCK)!)
		play(world, 2)
		expect(lostBy(world)).toBe('coldmountain.defeat.burnt')
		expect(world.sides.teamDefeated(world.player(PLAYER).team)).toBe(true)
	}, 60_000)

	it('melts its snow from the kiln down, and lays it again as a vent is broken', async () => {
		const { world } = await begun()
		for (const player of [ENEMY, RIVAL]) world.computers.pause(player)
		const [snow, ash, ice] = [count(world, 'snow', 'troddenSnow'), count(world, 'ash', 'cinder'), count(world, 'ice')]
		addTime(world, CLOCK, -timeLeft(world, CLOCK)! * 0.6)
		play(world, 45)
		const melted = count(world, 'snow', 'troddenSnow')
		expect(melted).toBeLessThan(snow * 0.9)
		expect(count(world, 'ash', 'cinder')).toBeGreaterThan(ash)
		expect(count(world, 'ice')).toBe(ice)

		falls(world, world.find({ type: 'kilnvent' }).slice(0, 5))
		play(world, 45)
		expect(count(world, 'snow', 'troddenSnow')).toBeGreaterThan(melted)
	}, 60_000)

	it('has ice that bears a few, and not a crowd', async () => {
		const { world } = await begun()
		const thin = (name: string) => {
			const shape = world.map.regions.find((region) => region.name === name)!.shape as { x: number; z: number }
			return { x: shape.x, z: shape.z }
		}
		/** How many cells of it are open water: the heart of each is already */
		const open = ({ x, z }: { x: number; z: number }) => {
			const { water, width } = world.terrain
			return water.reduce((sum, wet, cell) => sum + (wet && away({ x: cell % width, z: Math.floor(cell / width) }, { x, z }) < 6 ? 1 : 0), 0)
		}
		const [first, second] = [open(thin('thin1')), open(thin('thin2'))]
		const stands = (at: { x: number; z: number }, many: number) =>
			Array.from({ length: many }, (_, i) => world.spawn('shoalguard', PLAYER, { x: at.x - 2 + (i % 4), z: at.z - 1 + Math.floor(i / 4) }))

		stands(thin('thin1'), 3)
		const crowd = stands(thin('thin2'), 9)
		play(world, 6)
		expect(open(thin('thin1'))).toBe(first)
		expect(open(thin('thin2'))).toBeGreaterThan(second + 40)
		expect(crowd.filter((one) => one.alive).length).toBeLessThan(5)
	}, 60_000)

	it('opens its lower gate as nobody stands at it, and the great one once Ashfoot is warm', async () => {
		const { world, films } = await begun()
		const at = world.map.doodads.find((one) => one.name === 'lowerGate')!
		falls(
			world,
			world.find({ owner: GUARD }).filter((one) => one.isUnit && away(one.pos, at) < 13)
		)
		play(world, 1)
		expect(isGateOpen(world, 'lowerGate')).toBe(true)

		world.player(PLAYER).resources.lumber = 900
		for (const hearth of ['hearth1', 'hearth2', 'hearth3']) {
			world.place(world.named('sylie')!, spot(world, hearth))
			play(world, 3)
		}
		expect(quests(world)).toMatchObject({ houses: 'done' })
		expect(isGateOpen(world, 'greatGate')).toBe(false)

		world.place(world.named('orsen')!, spot(world, 'beforeGate'))
		play(world, 2)
		expect(isGateOpen(world, 'greatGate')).toBe(true)
		expect(films).toContain('coldmountain.gate')
		expect(world.named('oma')?.owner).toBe(PLAYER)
	}, 60_000)

	it('is lost in the dark once nobody stands before the children', async () => {
		const { world, films } = await begun()
		brings(world, 'court')
		play(world, 1)
		brings(world, 'shelf')
		play(world, 1)
		const ashka = world.named('ashka')!
		// (she calls her people first, and they mend her: whoever fights her goes on hitting)
		for (let second = 0; second < 20 && !films.includes('coldmountain.mask'); second++) {
			world.damage(ashka, ashka.maxHealth)
			expect(ashka.alive).toBe(true)
			play(world, 1)
		}
		expect(films).toContain('coldmountain.mask')
		play(world, 0.5)
		expect(ashka.owner).toBe(PLAYER)
		expect(world.areEnemies(PLAYER, ENEMY)).toBe(false)
		expect(world.areEnemies(PLAYER, DUSK)).toBe(true)

		for (const one of army(world)) world.place(one, spot(world, 'camp'))
		// (also those of Ashka's who are still on their way)
		for (const one of world.find({ owner: GUARD })) if (one.isUnit) world.kill(one)
		play(world, 12)
		expect(lostBy(world)).toBe('coldmountain.defeat.children')
		expect(world.sides.teamDefeated(world.player(PLAYER).team)).toBe(true)
	}, 60_000)

	it('is won on normal from the yards by an army that keeps together, also from a save in the dark', async () => {
		const first = await begun()
		brings(first.world, 'court', { shoalguard: 14, barbcaster: 12, pearlseer: 3, gustcleaver: 6, gloomstitch: 4 })
		const dark = () => 'malcor' in quests(first.world)
		for (let second = 0; second < 240 && !dark(); second++) {
			fights(first.world, second)
			play(first.world, 1)
		}
		expect(quests(first.world)).toMatchObject({ climb: 'done', ashka: 'done', malcor: 'open' })

		const world = await loadWorld(saveWorld(first.world), { rules: rules.toRules() })
		const films = unwatched(world)
		for (let second = 0; second < 420 && world.winner === null; second++) {
			fights(world, second)
			play(world, 1)
		}
		expect(world.winner).toBe(world.player(PLAYER).team)
		expect([...first.films, ...films]).toEqual(['opening', 'gate', 'mask', 'ending'].map((film) => `coldmountain.${film}`))
		expect(quests(world)).toMatchObject({ kiln: 'done', malcor: 'done', lamps: 'done' })
	}, 120_000)
})
