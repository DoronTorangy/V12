/** Mission III played by somebody simple (`lib/windsteadsPlayer.ts`), by nobody at all, and its parts one by one */
import { capturePoint, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { PACKED } from 'folk'
import { describe, expect, it } from 'vitest'
import { game } from '../src/game'
import { away, order, placeOf } from '../src/game/lib/index'
import { rules } from '../src/game/rules'
import { ENEMY, PLAYER, RIVAL } from '../src/ids'
import { beginMission, unwatched } from './lib/mission'
import { simplePlayer } from './lib/windsteadsPlayer'
import { play } from './lib/world'

const status = (world: World, id: string) =>
	world.objectives.has(PLAYER, `oathbone.windsteads.${id}`) ? world.objectives.get(PLAYER, `oathbone.windsteads.${id}`).status : undefined
const minutes = (world: World) => world.tick / world.tickRate / 60
const over = (world: World) => world.winner !== null || !!world.player(PLAYER).defeated

function until(world: World, most: number, done: () => boolean, act: () => void = () => {}): void {
	while (minutes(world) < most && !done() && !over(world)) {
		act()
		play(world, 2)
	}
}
/** Everybody who fights them off the field, and nobody new: for a look at one part of the mission alone */
function alone(world: World): void {
	world.computers.unseat(ENEMY)
	for (const one of world.find())
		if (one.isUnit && one.def.attacks?.length && one.owner !== PLAYER && one.def.id !== 'herdfather') world.kill(one, undefined, false, 'removed')
}
/** The first stone taken with the watch gone: Torrun walks there, and the mission goes on from it */
async function cairnTaken() {
	const begun = await beginMission('windsteads')
	const { world } = begun
	play(world, 1)
	alone(world)
	order(world, [world.named('torrun')!], { type: 'move', point: placeOf(world, 'cairnView') })
	until(world, 3, () => status(world, 'pitch') === 'open')
	alone(world)
	return begun
}

describe('What the Wind Owes', () => {
	it('is won on normal by somebody simple, from a save as well', async () => {
		const { world, films } = await beginMission('windsteads')
		until(world, 14, () => films.includes('windsteads.oma'), simplePlayer(world))
		expect(films[0]).toBe('windsteads.opening')
		expect(films).toContain('windsteads.oma')
		expect(status(world, 'pitch')).toBe('done')

		const loaded = await loadWorld(saveWorld(world), { rules: rules.toRules(), map: await game.loadMap('windsteads') })
		const after = unwatched(loaded)
		until(loaded, 40, () => false, simplePlayer(loaded))
		expect(after.filter((film) => film !== 'windsteads.bram')).toEqual(['windsteads.storm', 'windsteads.ending'])
		expect(loaded.winner).toBe(loaded.player(PLAYER).team)
	}, 120_000)

	it('is lost by nobody at all: the last grass burns', async () => {
		const { world } = await beginMission('windsteads')
		until(world, 20, () => false)
		expect(world.player(PLAYER).defeated).toBeTruthy()
		expect(status(world, 'take')).toBe('failed')
	}, 120_000)

	it('counts only while four are held, and does not begin again', async () => {
		const { world, films } = await cairnTaken()
		for (const stone of ['kites', 'giant', 'ford']) capturePoint(world, stone, PLAYER)
		until(
			world,
			5,
			() => status(world, 'hold') === 'open',
			() => alone(world)
		)
		expect(films).toContain('windsteads.storm')
		const seconds = () => world.objectives.get(PLAYER, 'oathbone.windsteads.hold').progress!.value
		const before = seconds()
		capturePoint(world, 'ford', ENEMY)
		play(world, 6)
		expect(seconds() - before).toBeLessThanOrEqual(1)
		capturePoint(world, 'ford', PLAYER)
		play(world, 6)
		expect(seconds() - before).toBeGreaterThanOrEqual(5)
	}, 60_000)

	it('gives the herd to whoever beats its watch, and the herd goes over what stands in its way', async () => {
		const { world, films } = await beginMission('windsteads')
		alone(world)
		const torrun = world.named('torrun')!
		const gate = world.map.point('penGate')
		order(world, [torrun], { type: 'move', point: { x: gate.x - 1, z: gate.z } })
		until(world, 4, () => films.includes('windsteads.bram'))
		play(world, 1)
		const bram = world.named('bram')!
		expect(bram.owner).toBe(PLAYER)

		const target = { x: gate.x - 26, z: gate.z }
		const foes = [6, 12, 18].map((far) => world.spawn('shardrunner', RIVAL, { x: gate.x - far, z: gate.z }))
		world.issue({ type: 'order', player: PLAYER, entities: [bram.id], order: { type: 'cast', ability: 'letrun', point: target } })
		play(world, 12)
		expect(foes.some((one) => !one.alive || one.health < one.maxHealth)).toBe(true)
		const beasts = world.find({ type: 'herdram' })
		expect(beasts).toHaveLength(10)
		// and back to him again
		play(world, 14)
		expect(beasts.filter((beast) => away(beast.pos, bram.pos) < 14).length).toBeGreaterThan(7)
	}, 60_000)

	it('has a Howling Mast that is pitched, and packed, and walks on', async () => {
		const { world } = await cairnTaken()
		const wain = world.find({ owner: PLAYER, type: 'packwain' }).find((one) => one.has(PACKED))!
		const cairn = placeOf(world, 'cairn')
		order(world, [wain], { type: 'move', point: { x: cairn.x - 7, z: cairn.z - 4 } })
		until(world, 3, () => away(wain.pos, cairn) < 9.5)
		order(world, [wain], { type: 'cast', ability: 'pitch', point: { x: Math.round(wain.pos.x), z: Math.round(wain.pos.z) } })
		play(world, 14)
		expect(world.find({ owner: PLAYER, type: 'howlingmast' })).toHaveLength(1)
		expect(status(world, 'pitch')).toBe('done')
	}, 60_000)

	it('is lost with the Hide Hall', async () => {
		const { world } = await beginMission('windsteads')
		play(world, 2)
		world.kill(world.named('hidehall')!)
		play(world, 2)
		expect(world.player(PLAYER).defeated).toBeTruthy()
	}, 60_000)
})
