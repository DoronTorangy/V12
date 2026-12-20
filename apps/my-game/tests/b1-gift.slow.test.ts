/** I.6 The Queen's Gift, tested with no page: agents open sluices, the midnight tide floods their fields, one taken alive */
import { stance, type World } from '@v12-engine/engine'
import { checkDeterminism, order } from '@v12-engine/engine/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { GIFT, giftCarry, GIFT_NAMES, giftState } from '../src/game/missions/b1/gift'
import { HOLD, isCaptive } from '../src/game/systems/downed'
import { isSluiceOpen, setSluice } from '../src/game/systems/dykes'
import { CINE, OBJ } from '../src/ids'
import { mapNamed } from '../src/maps'
import { ENEMY, PLAYER, UNIT } from '../src/rules'
import { ended, mission, play, problemsOf, standing, status } from './mission'

const MAP = 'b1-06-queensgift'
let world: World
afterEach(() => world?.dispose())

async function theNight(): Promise<World> {
	world = await mission(MAP)
	ended(world, CINE['b1.gift.intro'])
	play(world, 1)
	return world
}

/** A field's middle cell: whether the sea is on it */
const fieldWet = (world: World, name: string) => {
	const shape = world.map.regions.find((region) => region.name === name)!.shape as { x: number; z: number }
	return world.terrain.water[Math.floor(shape.z) * world.terrain.width + Math.floor(shape.x)] !== 0
}

describe('I.6 The Queen’s Gift', () => {
	it('is a map with every name it reads, nothing wrong with it or the rules', () => {
		expect(problemsOf(MAP)).toEqual([])
		const map = mapNamed(MAP)
		const names = new Set([...map.regions, ...map.points, ...map.paths, ...map.objects].map((each) => each.name))
		for (const name of GIFT_NAMES) expect(names.has(name), name).toBe(true)
	})

	it('starts with three sluices open, and an agent opens another in ten seconds of the wheel', async () => {
		await theNight()
		const open = () => Array.from({ length: 12 }, (_, i) => world.named(`sluice${String(i + 1).padStart(2, '0')}`)!).filter(isSluiceOpen).length
		expect(open()).toBe(GIFT.openAtStart.length)
		play(world, 30)
		expect(open()).toBeGreaterThan(GIFT.openAtStart.length)
	})

	it('floods at midnight only the fields whose sluice stands open', async () => {
		await theNight()
		play(world, GIFT.midnight - 2)
		// one shut at the last moment, by a hand on its wheel
		setSluice(world, world.named('sluice12')!, false)
		play(world, 4)
		expect(fieldWet(world, 'fields02')).toBe(true)
		expect(fieldWet(world, 'fields12')).toBe(false)
		expect(world.state(giftState).flooded).toContain('fields02')
		expect(world.state(giftState).flooded).not.toContain('fields12')
	}, 60_000)

	it('has Sera shut an open sluice at once, and a Warden in twenty seconds', async () => {
		await theNight()
		const sluice = world.named('sluice02')!
		const sera = world.named('sera')!
		world.place(sera, { x: sluice.pos.x, z: sluice.pos.z + 2 })
		play(world, 0.5)
		order(world, [sera], { type: 'cast', ability: 'shutSluiceAtOnce', target: sluice.id, point: sluice.pos })
		play(world, 1.5)
		expect(isSluiceOpen(sluice)).toBe(false)
		const other = world.named('sluice06')!
		const warden = standing(world, UNIT.warden, PLAYER)[0]
		world.place(warden, { x: other.pos.x, z: other.pos.z + 2 })
		play(world, 0.5)
		order(world, [warden], { type: 'cast', ability: 'shutSluice', target: other.id, point: other.pos })
		play(world, 10)
		expect(isSluiceOpen(other)).toBe(true)
		play(world, 12)
		expect(isSluiceOpen(other)).toBe(false)
	})

	it('takes an agent alive when three stand round him: the optional, and his purse (proof)', async () => {
		await theNight()
		const agent = world.named('agent03')!
		world.issue({ type: 'order', player: ENEMY, entities: [agent.id], order: { type: 'hold' } })
		const wardens = standing(world, UNIT.warden, PLAYER).slice(0, 3)
		wardens.forEach((warden, i) => {
			warden.set(stance, 'noAttack')
			world.place(warden, { x: agent.pos.x + Math.cos(i * 2.1) * 1.3, z: agent.pos.z + Math.sin(i * 2.1) * 1.3 })
		})
		play(world, HOLD.seconds + 1)
		expect(isCaptive(agent)).toBe(true)
		expect(status(world, OBJ['warden.b1.gift.alive'])).toBe('done')
		expect(giftCarry(world)).toEqual({ proof: true, agentAlive: true })
	})

	it('fails the envoy’s objective when the player harms him', async () => {
		await theNight()
		const pell = world.named('pell')!
		const warden = standing(world, UNIT.warden, PLAYER)[0]
		world.damage(pell, 10, warden)
		play(world, 0.5)
		expect(status(world, OBJ['warden.b1.gift.envoy'])).toBe('failed')
	})

	it('is won at midnight with the envoy walked to his galley untouched, after the outro', async () => {
		await theNight()
		play(world, GIFT.midnight + 2)
		play(world, 10)
		world.place(world.named('pell')!, world.map.point('gangplank'))
		play(world, 12)
		ended(world, CINE['b1.gift.outro'])
		play(world, 1)
		expect(status(world, OBJ['warden.b1.gift.envoy'])).toBe('done')
		expect(world.winner).toBe(world.player(PLAYER).team)
	}, 60_000)

	it('comes out the same played twice (checkDeterminism, 30 s)', async () => {
		const report = await checkDeterminism(() => mission(MAP), { ticks: 30 * 30 })
		expect(report.twice).toBeNull()
	})
})
