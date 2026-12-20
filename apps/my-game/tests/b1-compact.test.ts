/** I.8 The Water Compact, tested with no page: the crossing, the stone cut under attack, held riders spared, the fee */
import { stance as stanceOf, type World } from '@v12-engine/engine'
import { checkDeterminism } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { COMPACT, compactCarry, COMPACT_NAMES, compactState } from '../src/game/missions/b1/compact'
import { HOLD, isDown, knockDown } from '../src/game/systems/downed'
import { ledgerOf } from '../src/game/systems/ledger'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, PLAYER, UNIT } from '../src/rules'
import { at, chose, ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-08-compact'
let world: World
afterEach(() => world?.dispose())

/** The intro over, Edrin and Sera on the island, Sera at the stone */
async function onTheIsland(): Promise<World> {
	world = await mission(MAP)
	ended(world, CINE['b1.compact.intro'])
	play(world, 1)
	const stone = world.named('stone')!
	world.place(world.named('edrin')!, { x: stone.pos.x + 2, z: stone.pos.z - 1 })
	world.place(world.named('sera')!, { x: stone.pos.x - 2, z: stone.pos.z })
	play(world, 1)
	return world
}

/** Every rider of Redhand's put out of the fight, and Garrick's moment answered: the cutting goes on to its end */
function throughTheFight(world: World): void {
	for (const id of world.state(compactState).riders) {
		const rider = world.get(id)
		if (rider?.alive) world.kill(rider, undefined, false, 'removed')
	}
	// Brannoc's cry and Kesh's words said, half of them out: Garrick runs
	play(world, 20, () => world.state(compactState).garrick !== undefined)
	const garrick = world.get(world.state(compactState).garrick ?? -1)!
	world.place(garrick, world.named('edrin')!.pos)
	play(world, 1)
	ended(world, CINE['b1.compact.garrick'])
	play(world, 12)
}

describe('I.8 The Water Compact', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of COMPACT_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('reaches the island, and the stone is cut a line a minute while Sera stands at it', async () => {
		await onTheIsland()
		expect(status(world, OBJ['warden.b1.compact.island'])).toBe('done')
		play(world, COMPACT.line + 1)
		expect(world.state(compactState).cut).toBeGreaterThanOrEqual(1)
	})

	it('brings Brannoc’s riders out of the reeds at the second line, and Tomas’s men out of the others', async () => {
		await onTheIsland()
		const wardens = standing(world, UNIT.warden, PLAYER).length
		play(world, COMPACT.line + 2)
		expect(standing(world, UNIT.oathRider, ENEMY).length + standing(world, UNIT.horseArcher, ENEMY).length).toBe(COMPACT.riders)
		expect(standing(world, UNIT.warden, PLAYER).length).toBe(wardens + COMPACT.tomasMen)
	})

	it('spares a rider held down by three, and counts one finished the other way', async () => {
		await onTheIsland()
		play(world, COMPACT.line + 2)
		const [held, killed] = world.state(compactState).riders.map((id) => world.get(id)!)
		for (const rider of [held, killed]) {
			world.place(rider, at(world, { x: 30, z: 30 + (rider === held ? 0 : 20) }))
			knockDown(world, rider, 120)
		}
		for (let i = 0; i < 3; i++)
			world.spawn(UNIT.warden, PLAYER, at(world, { x: 30 + Math.cos(i * 2.1) * 1.4, z: 30 + Math.sin(i * 2.1) * 1.4 })).set(stanceOf, 'noAttack')
		world.kill(killed, standing(world, UNIT.warden, PLAYER)[0])
		play(world, HOLD.seconds + 1)
		expect(isDown(held)).toBe(false)
		expect(ledgerOf(world).spared).toBe(1)
		expect(world.state(compactState).killedDown).toBe(1)
	})

	it('is lost when Tarin falls', async () => {
		await onTheIsland()
		world.kill(world.named('tarin')!)
		play(world, 1)
		expect(status(world, OBJ['warden.b1.compact.hold'])).toBe('failed')
		expect(world.winner).not.toBe(world.player(PLAYER).team)
	})

	it.each(['paid', 'refused'] as const)(
		'is won with the stone cut through the fight; Kesh’s fee %s carries',
		async (fee) => {
			await onTheIsland()
			play(world, COMPACT.line + 2)
			throughTheFight(world)
			play(world, COMPACT.line * 2)
			expect(world.state(compactState).cut).toBe(3)
			play(world, 1)
			chose(world, CINE['b1.compact.fee'], 'fee', fee)
			play(world, 0.2)
			ended(world, CINE['b1.compact.fee'])
			play(world, 12)
			ended(world, CINE['b1.compact.outro'])
			play(world, 1)
			expect(status(world, OBJ['warden.b1.compact.hold'])).toBe('done')
			expect(world.winner).toBe(world.player(PLAYER).team)
			expect(compactCarry(world)).toEqual({ compactFee: fee, garrick: true })
		},
		60_000
	)

	it('comes out the same played twice (checkDeterminism, 30 s)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 30 * 30 })
		expect(report.twice).toBeNull()
	})
})
