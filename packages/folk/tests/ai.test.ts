/** The computer player of the five races: it builds up, keeps its army together, leaves alone whom a mission's own module leads, and does not cheat */
import { createWorldFromMap, exactMath, type World } from '@v12-engine/engine'
import { type Brain, defineModule } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import { brainIdOf, brains, difficulties, GENERAL, type Opening, PLANS, STEWARD } from '../src/ai/index'
import { HALLS, PLOTS } from '../src/buildings/index'
import { field } from '../src/field'
import { season } from '../src/levels'
import { isUnburied, raise } from '../src/index'
import { RACES, type Race } from '../src/roster'
import { skirmish } from '../src/trial'

const NAMES = Object.keys(RACES) as Race[]
const [ONE, OTHER] = [1, 2]

/** The field with a race at one start and nobody at the other's controls */
async function alone(race: Race): Promise<World> {
	const map = field()
	for (const player of map.players) player.race = race
	return createWorldFromMap({ map, rules: skirmish.toRules(), seed: 5 })
}
const run = (world: World, seconds: number, until?: () => boolean) => {
	for (let i = 0; i < seconds * world.tickRate && !until?.(); i++) world.step()
}
/** A computer at the first start, told where the other one is, as a skirmish tells it */
const seat = (world: World, options: Parameters<World['computers']['seat']>[1]) =>
	world.computers.seat(ONE, { enemyBases: [field().players[1].start!], ...options })!.computer as unknown as Brain

describe('the computer player', () => {
	it.each(NAMES)(
		'of the race %s has workers, a hero and soldiers within five minutes, all of its own race',
		async (race) => {
			const world = await alone(race)
			seat(world, { difficulty: 'hard' })
			run(world, 300)
			const own = world.find({ owner: ONE })
			expect(own.filter((one) => one.def.harvester).length).toBeGreaterThanOrEqual(10)
			expect(own.filter((one) => one.def.hero)).toHaveLength(1)
			// (few, for an opening that goes for the hall's second tier first)
			expect(own.filter((one) => one.isUnit && !one.def.harvester && !one.def.hero).length).toBeGreaterThanOrEqual(3)
			// (or somebody else's dead, who are the Dreadmarrow's now)
			expect(own.every((one) => one.def.race === race || isUnburied(one))).toBe(true)
		},
		120_000
	)

	it.each(NAMES)(
		'of the race %s has the third tier of its hall, two heroes and whom the tiers open within fourteen minutes, left alone',
		async (race) => {
			const world = await alone(race)
			// (it stays at home: it would have won long before)
			seat(world, { difficulty: 'hard', settings: { folk: { strikeAt: Infinity, raids: false } } })
			const own = (test: (id: string) => boolean) => world.find({ owner: ONE }).filter((one) => test(one.def.id)).length
			run(
				world,
				14 * 60,
				() => own((id) => id === HALLS[race][2].id) > 0 && own((id) => (RACES[race].tiers[1] as readonly string[]).includes(id)) > 3
			)
			expect(world.winner).toBeNull()
			expect(own((id) => id === HALLS[race][2].id)).toBe(1)
			expect(own((id) => (RACES[race].tiers[1] as readonly string[]).includes(id))).toBeGreaterThan(3)
			expect(own((id) => (RACES[race].heroes as readonly string[]).includes(id))).toBeGreaterThan(1)
		},
		240_000
	)

	it.each(NAMES)(
		"of the race %s leaves alone whom a mission's own squad holds",
		async (race) => {
			const world = await alone(race)
			const guards = [0, 1, 2].map((i) => world.spawn(RACES[race].tiers[0][1], ONE, { x: 32, z: 90 + i * 2 }).id)
			const post = { x: 60, z: 70 }
			const holds = defineModule({
				id: 'test.stones',
				make: (ai: Brain) => ({
					id: 'test.stones',
					phase: 'decide',
					think: () => void (ai.squads.named('stones') ?? ai.squads.make('stones', guards, { retreatAt: false }).defend(post, 8))
				})
			})
			const brain = brains.find(({ id }) => id === brainIdOf(race))!.with({ id: `test.${race}`, modules: [holds] })
			const ai = seat(world, { brain, difficulty: 'hard' })
			run(world, 40)
			expect(ai.squads.named('stones')?.data.units).toEqual(guards)
			expect(ai.squads.named('host')?.data.units ?? []).not.toEqual(expect.arrayContaining([guards[0]]))
			// (and the general is there still)
			expect(ai.module(GENERAL)?.memory.errand).toBeDefined()
		},
		120_000
	)

	it.each(NAMES)(
		'of the race %s goes over to the opening that answers what it sees: soldiers early, or towers and nobody coming',
		async (race) => {
			const { openings } = PLANS[race]
			const least = (of: (one: Opening) => number) => openings.reduce((best, one) => (of(one) < of(best) ? one : best)).id
			/** What it plays once it saw that, having begun with another opening than the one expected */
			const seeing = async (expected: string, show: (world: World) => void) => {
				const world = await alone(race)
				const ai = seat(world, { difficulty: 'hard' })
				ai.module(STEWARD)!.restore!({ opening: openings.find(({ id }) => id !== expected)!.id })
				run(world, 5)
				expect(ai.module(STEWARD)!.opening.id).not.toBe(expected)
				show(world)
				run(world, 5)
				expect(ai.module(STEWARD)!.opening.id).toBe(expected)
			}
			await seeing(
				least((one) => one.strikeWith),
				(world) => {
					for (let i = 0; i < 5; i++) world.spawn(RACES[race].tiers[0][1], OTHER, { x: 34, z: 94 + i * 1.5 })
				}
			)
			await seeing(
				least((one) => one.expandAt),
				(world) => {
					const { x, z } = field().players[1].start!
					world.spawn(PLOTS[race].tower.id, OTHER, { x: x - 10, z })
					world.spawn(RACES[race].tiers[0][0], ONE, { x: x - 14, z })
				}
			)
		},
		60_000
	)

	it('steps out of fire that lies on the ground', async () => {
		const world = await alone('windhollow')
		seat(world, { difficulty: 'hard' })
		const [x, z] = [30, 90]
		const cleaver = world.spawn('gustcleaver', ONE, { x, z })
		const hurler = world.spawn('cinderhart', OTHER, { x: x + 6, z })
		season(world, hurler)
		run(world, 0.5)
		world.issue({ type: 'order', player: OTHER, entities: [hurler.id], order: { type: 'cast', ability: 'cinderleap', point: { x, z } } })
		run(world, 6, () => cleaver.health < cleaver.maxHealth)
		const fire = { ...hurler.pos }
		// (the ground is alight for four seconds: it does not stand in it for the half of that)
		world.kill(hurler)
		run(world, 1.5)
		expect(exactMath.hypot(cleaver.pos.x - fire.x, cleaver.pos.z - fire.z)).toBeGreaterThan(2.2)
	}, 60_000)

	it('has the hurt of the Coldforge mended by its workers once they are home', async () => {
		const world = await alone('coldforge')
		seat(world, { difficulty: 'hard' })
		run(world, 5)
		const home = world.find({ owner: ONE, type: 'ashhall' })[0].pos
		const runner = world.spawn('shardrunner', ONE, { x: home.x + 6, z: home.z })
		world.damage(runner, 200, undefined, { damageType: 'true' })
		run(world, 30)
		expect(runner.health).toBeGreaterThan(runner.maxHealth - 80)
	}, 60_000)

	it('leaves a fight it is losing with what it has left, and remembers how much beat it', async () => {
		const world = await alone('windhollow')
		// (as bold as can be, so that it goes at once and finds out)
		const ai = seat(world, { difficulty: 'hard', settings: { folk: { strikeAt: 0, patience: 0, hunts: false, raids: false } } })
		for (let i = 0; i < 16; i++) world.spawn('gustcleaver', ONE, { x: 30 + (i % 4) * 1.5, z: 88 + Math.floor(i / 4) * 1.5 })
		for (let i = 0; i < 14; i++) world.spawn('shoalguard', OTHER, { x: 96 - (i % 7) * 2, z: 34 + Math.floor(i / 7) * 2 })
		for (let i = 0; i < 8; i++) world.spawn('barbcaster', OTHER, { x: 98 - i * 2, z: 31 })
		const said = (word: string) => ai.decisions.list().filter(({ line }) => line.startsWith(word)).length
		run(world, 150, () => said('withdraw') > 0)
		expect(said('strike')).toBeGreaterThan(0)
		expect(said('withdraw')).toBe(1)
		const left = () => world.find({ owner: ONE, type: 'gustcleaver' }).length
		expect(left()).toBeGreaterThanOrEqual(4)
		expect(ai.module(GENERAL)!.memory.beaten?.by).toBeGreaterThan(0)
	}, 120_000)

	it('sends a few out to find the last building of an enemy whose base is razed, and ends the game', async () => {
		const world = await alone('windhollow')
		seat(world, { difficulty: 'hard', settings: { folk: { strikeAt: 0, patience: 0, hunts: false, raids: false } } })
		for (let i = 0; i < 16; i++) world.spawn('gustcleaver', ONE, { x: 36 + (i % 4) * 1.5, z: 86 + Math.floor(i / 4) * 1.5 })
		// (in the corner farthest from both, where nobody has reason to go)
		world.spawn(PLOTS.windhollow.supply.id, OTHER, { x: 112, z: 112 })
		run(world, 300, () => world.winner !== null)
		expect(world.winner).toBe(ONE)
	}, 120_000)

	it('strikes with all of its army together, not with whoever is at hand', async () => {
		const world = await alone('windhollow')
		const ai = seat(world, { difficulty: 'hard', settings: { folk: { strikeAt: 0, patience: 0, hunts: false, raids: false } } })
		// (four at the gate, and eight on their way there)
		for (let i = 0; i < 4; i++) world.spawn('gustcleaver', ONE, { x: 34, z: 88 + i * 1.5 })
		for (let i = 0; i < 8; i++) world.spawn('gustcleaver', ONE, { x: 6, z: 118 - i * 1.5 })
		const strike = () => ai.decisions.list().find(({ line }) => line.startsWith('strike'))?.line
		run(world, 90, () => strike() !== undefined)
		expect(Number(strike()?.match(/with (\d+) units/)?.[1])).toBeGreaterThanOrEqual(9)
	}, 120_000)

	it('sees no more than a player on any difficulty, and is paid more on the last one alone', () => {
		const paid = Object.entries(difficulties).filter(([, { handicap }]) => handicap)
		expect(paid).toEqual([['merciless', expect.objectContaining({ handicap: { income: 1.25 } })]])
		for (const profile of Object.values(difficulties)) expect(JSON.stringify(profile)).not.toMatch(/vision|reveal|omniscient/)
	})

	it('of the Dreadmarrow spends the dead before the living: they walk ahead on their own, and are no part of its army', async () => {
		const world = await alone('dreadmarrow')
		const brain = seat(world, { difficulty: 'hard' })
		run(world, 5)
		const home = field().players[0].start!
		const fallen = Array.from({ length: 5 }, (_, i) => world.spawn('shoalguard', { at: { x: home.x + 6 + i, z: home.z - 8 }, owner: OTHER }))
		const up = fallen.map((one) => raise(world, one, ONE))
		const there = field().players[1].start!
		const away = () => Math.min(...up.filter((one) => one.alive).map((one) => exactMath.hypot(one.pos.x - there.x, one.pos.z - there.z)))
		const before = away()
		run(world, 15)
		expect(brain.squads.named('risen')?.length).toBeGreaterThan(0)
		expect(
			brain.squads
				.named('host')
				?.units()
				.some((one) => up.some(({ id }) => id === one.id)) ?? false
		).toBe(false)
		expect(away()).toBeLessThan(before - 15)
	}, 120_000)

	it('of the Dreadmarrow strikes from two sides: some go round while the host walks up to them', async () => {
		const world = await alone('dreadmarrow')
		const brain = seat(world, { difficulty: 'hard' })
		const home = field().players[0].start!
		for (let i = 0; i < 18; i++)
			world.spawn(i % 3 ? 'fleshhook' : 'spitejaw', { at: { x: home.x + 4 + (i % 6), z: home.z - 6 - Math.floor(i / 6) }, owner: ONE })
		world.spawn('aldrec', { at: { x: home.x + 4, z: home.z - 10 }, owner: ONE })
		run(world, 240, () => !!brain.squads.named('flank'))
		const flank = brain.squads.named('flank')
		expect(flank?.length).toBeGreaterThanOrEqual(3)
		// (heroes and engines stay where the host is)
		expect(flank!.units().some((one) => one.type === 'aldrec')).toBe(false)
	}, 240_000)
})
