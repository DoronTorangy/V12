/** What comes and when: difficulty, reinforcements, waves, countdowns */
import type { World } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	addTime,
	byDifficulty,
	countdown,
	countdownEnded,
	difficultyOf,
	nextWave,
	reinforce,
	stopCountdown,
	stopWaves,
	timeLeft,
	waveBeaten,
	waveCame,
	wavesAlong
} from '../../src/game/lib/index'
import { ENEMY, PLAYER } from '../../src/ids'
import { play, worldOf } from './world'

/** As the campaign sets it */
const playOn = (world: World, difficulty: string) => void (world.computers.defaults = { difficulty })

const of = (world: World, owner: number) => world.find({ owner }).filter((one) => one.isUnit)

describe('the difficulty', () => {
	it('is normal until it is said, and picks one of three', async () => {
		const world = await worldOf()
		expect(difficultyOf(world)).toBe('normal')
		playOn(world, 'hard')
		expect(byDifficulty(world, { easy: 1, normal: 2, hard: 3 })).toBe(3)
		expect(byDifficulty(world, { normal: 2 })).toBe(2)
		playOn(world, 'nightmare')
		expect(difficultyOf(world)).toBe('normal')
	})
})

describe('reinforcements', () => {
	it("bring the player what was said, and an enemy's by the difficulty; they go where they are told", async () => {
		const world = await worldOf()
		playOn(world, 'hard')
		expect(reinforce(world, { player: PLAYER, units: { shoalguard: 4 }, at: { x: 10, z: 10 } })).toHaveLength(4)
		const raiders = reinforce(world, { player: ENEMY, units: { shardrunner: 5 }, at: { x: 40, z: 50 }, to: 'gate' })
		expect(raiders).toHaveLength(7)
		play(world, 12)
		for (const one of raiders) expect(Math.abs(one.pos.x - 58)).toBeLessThan(6)
	})
})

describe('waves', () => {
	it('come along their path one after the other, and say when each came and when each was beaten', async () => {
		const world = await worldOf()
		const said: string[] = []
		world.events.on(waveCame, ({ wave, last }) => void said.push(`came ${wave}${last ? ', the last' : ''}`))
		world.events.on(waveBeaten, ({ wave }) => void said.push(`beaten ${wave}`))
		wavesAlong(world, { id: 'raid', player: ENEMY, path: 'road', then: 'gate', first: 5, every: 20, waves: [{ shardrunner: 2 }, { shardrunner: 3 }] })
		expect(nextWave(world, 'raid')).toBeCloseTo(5)
		play(world, 6)
		const first = of(world, ENEMY)
		expect(first).toHaveLength(2)
		play(world, 18)
		expect(first.every((one) => one.pos.x > 50)).toBe(true)
		for (const one of first) world.kill(one)
		play(world, 3)
		expect(said).toEqual(['came 1', 'beaten 1', 'came 2, the last'])
		expect(nextWave(world, 'raid')).toBeUndefined()
	})

	it('come no more once stopped', async () => {
		const world = await worldOf()
		wavesAlong(world, { id: 'raid', player: ENEMY, path: 'road', first: 5, every: 20, waves: [{ shardrunner: 2 }] })
		stopWaves(world, 'raid')
		play(world, 8)
		expect(of(world, ENEMY)).toHaveLength(0)
	})
})

describe('a countdown', () => {
	it('is on the screen, may be made longer, and says as it ends', async () => {
		const world = await worldOf()
		let ended = ''
		world.events.on(countdownEnded, ({ id }) => void (ended = id))
		countdown(world, { id: 'kiln', seconds: 5, label: 'The kiln' })
		expect(world.timers.shownTo(PLAYER)).toHaveLength(1)
		play(world, 2)
		addTime(world, 'kiln', 4)
		expect(timeLeft(world, 'kiln')).toBeCloseTo(7, 1)
		play(world, 5)
		expect(ended).toBe('')
		play(world, 3)
		expect(ended).toBe('kiln')
		expect(world.timers.shownTo(PLAYER)).toHaveLength(0)
	})

	it('says nothing when it was stopped', async () => {
		const world = await worldOf()
		let ended = false
		world.events.on(countdownEnded, () => void (ended = true))
		countdown(world, { id: 'kiln', seconds: 2 })
		stopCountdown(world, 'kiln')
		play(world, 3)
		expect(ended).toBe(false)
	})
})
