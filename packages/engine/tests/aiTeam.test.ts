/**
 * Team play (AI plan C5): two computers of a team sending their waves together at a time one proposed; a person's
 * danger ping bringing a squad; an ally's hall hit in sight defended; a computer that cannot meet a raid asking, and
 * another of its team answering; the team's board kept in a save and in no player's snapshot; the lines a computer
 * says. A game played twice and from a save by two allied computers against a third is the example's, on melee
 */
import { chatted } from '@v12-engine/engine'
import { type AiOptions, Team } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import { type ComputerSystem, createWorld, dist, LocalSession, loadWorld, saveWorld, type World } from '@v12-engine/engine'
import { aiTeams } from '@v12-engine/engine/ai'
import type { Rules } from '@v12-engine/engine'
import { type Brain, meleeBrain } from '@v12-engine/engine/ai'
import { brainOf, fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

/** The fixture game, with the melee brain for its computers, and pings a computer ally hears (push attacks, hold defends) */
const fixture: Rules = {
	...fixtureGame(),
	brains: [meleeBrain],
	ai: {},
	settings: { talk: { pings: { kinds: ['look', 'danger', 'retreat', 'hold', 'push'] } } }
}
const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** A third player, on the enemy's team */
const ALLY = 3

const colour = (r: number, g: number, b: number) => [r, g, b] as [number, number, number]
const players = [
	{ id: NEUTRAL, name: 'Neutral', team: 0, color: colour(1, 1, 0), neutral: true },
	{ id: PLAYER, name: 'Player', team: 1, color: colour(0, 0, 1), resources: { gold: 0, lumber: 0 } },
	{ id: ENEMY, name: 'Enemy', team: 2, color: colour(1, 0, 0), resources: { gold: 0, lumber: 0 } },
	{ id: ALLY, name: 'Ally', team: 2, color: colour(0, 1, 0), resources: { gold: 0, lumber: 0 } }
]

/** The computer's hall at (100, 100), its ally's at (100, 36), the player's far off at (20, 64) */
async function worldOf(): Promise<World> {
	const world = await createWorld({ terrain: flatTerrain(128), rules: { ...fixture, maxPlayers: 4 }, seed: 5, players })
	world.spawn('hall', ENEMY, { x: 100, z: 100 })
	world.spawn('hall', ALLY, { x: 100, z: 36 })
	world.spawn('hall', PLAYER, { x: 20, z: 64 })
	run(world, 1)
	return world
}

function row(world: World, owner: number, count: number, from: { x: number; z: number }, type = 'soldier'): number[] {
	const ids: number[] = []
	for (let i = 0; i < count; i++) ids.push(world.spawn(type, owner, { x: from.x + (i % 4) * 1.5, z: from.z + Math.floor(i / 4) * 1.5 }).id)
	return ids
}

function seat(world: World, player: number, options: AiOptions = {}): Brain {
	const system = world.computers.seat(player, {
		enemyBases: [{ x: 20, z: 64 }],
		...options,
		settings: { ...options.settings, army: { firstAttack: 10_000, ...options.settings?.army } },
		brain: meleeBrain
	}) as ComputerSystem<Brain>
	return system.computer
}

const lines = (ai: Brain) => ai.decisions.list().map((decision) => decision.line)
const tickOf = (ai: Brain, start: string) => ai.decisions.list().find((decision) => decision.line.startsWith(start))?.tick

describe('team play', () => {
	it('sends the waves of two computers of a team together, at the time the first proposed', async () => {
		const world = await worldOf()
		row(world, ENEMY, 6, { x: 92, z: 108 })
		row(world, ALLY, 6, { x: 92, z: 44 })
		// on their own the two would go fifteen seconds apart
		const enemy = seat(world, ENEMY, { settings: { army: { firstAttack: 5, waveSize: 6 }, team: { together: true, gatherFor: 20 } } })
		const ally = seat(world, ALLY, { settings: { army: { firstAttack: 20, waveSize: 6 }, team: { together: true, gatherFor: 20 } } })
		run(world, 40, () => tickOf(enemy, 'sends wave') !== undefined && tickOf(ally, 'sends wave') !== undefined)
		expect(lines(enemy).some((line) => /^proposes an attack together on \(20, 64\) in 20 s$/.test(line))).toBe(true)
		expect(lines(ally)).toContain(`joins player ${ENEMY}'s attack on (20, 64)`)
		const first = tickOf(enemy, 'sends wave')!
		const second = tickOf(ally, 'sends wave')!
		expect(Math.abs(first - second) / world.tickRate).toBeLessThanOrEqual(10)
		expect(lines(ally).find((line) => line.startsWith('sends wave'))).toMatch(/together with its team/)
		// they waited for it: not before the time proposed
		expect(Math.min(first, second) / world.tickRate).toBeGreaterThanOrEqual(20)
		expect(enemy.report().team).toMatchObject({ team: 2, computers: [ENEMY, ALLY] })
	}, 30_000)

	it('answers a person’s danger ping with a squad, and an ally’s hall hit in sight', async () => {
		const world = await worldOf()
		const guards = row(world, ENEMY, 6, { x: 94, z: 92 })
		const enemy = seat(world, ENEMY)
		run(world, 2)
		// the ally is a person: a ping of danger by their hall
		world.issue({ type: 'ping', player: ALLY, point: { x: 100, z: 44 }, kind: 'danger' })
		run(world, 3, () => !!enemy.squads.named('help'))
		const help = enemy.squads.named('help')!
		expect(help.current).toMatchObject({ kind: 'defend', data: { at: { x: 100, z: 44 } } })
		// nothing seen there: a few, not the whole army
		expect(help.length).toBe(3)
		expect(help.data.units.every((id) => guards.includes(id))).toBe(true)
		expect(lines(enemy)).toContain(`asks for help at (100, 44) for player ${ALLY} (ping, strength 0)`)
		expect(enemy.report().team!.requests).toMatchObject([{ kind: 'help', from: ALLY, by: 'ping', answered: [ENEMY] }])
		// later, raiders at the ally's hall: seen hitting it, they are fought there
		const raiders = row(world, PLAYER, 3, { x: 104, z: 30 })
		world.issue({ type: 'attack', player: PLAYER, entities: raiders, point: { x: 100, z: 36 } })
		run(world, 60, () => raiders.every((id) => !world.get(id)?.alive))
		expect(raiders.every((id) => !world.get(id)?.alive)).toBe(true)
		expect(enemy.knowledge.events.damage().some((hit) => hit.owner === ALLY)).toBe(true)
		// made up to what was seen there
		expect(lines(enemy).some((line) => /^squad help (reinforced|.*more seen there)/.test(line)) || help.length > 3).toBe(true)
	}, 60_000)

	it('puts what a person’s ping asks on the board, as the rules mean each kind (indicators-plan P4)', async () => {
		const world = await worldOf()
		const enemy = seat(world, ENEMY)
		run(world, 2)
		world.issue({ type: 'ping', player: ALLY, point: { x: 60, z: 60 }, kind: 'push' })
		world.issue({ type: 'ping', player: ALLY, point: { x: 20, z: 90 }, kind: 'hold' })
		world.issue({ type: 'ping', player: ALLY, point: { x: 100, z: 44 }, kind: 'retreat' })
		world.issue({ type: 'ping', player: ALLY, point: { x: 30, z: 30 }, kind: 'look' })
		run(world, 3)
		const requests = enemy.report().team!.requests.map((request) => `${request.kind}@${request.at}`)
		expect(requests).toEqual(['attack@60,60', 'defend@20,90', 'rally@100,44'])
		expect(lines(enemy)).toContain(`hears player ${ALLY}'s look at (30, 30)`)
	}, 30_000)

	it('does what a person’s push, retreat and hold ask: a squad to fight there, its squads home, one to hold (AI3)', async () => {
		const world = await worldOf()
		const army = row(world, ENEMY, 8, { x: 92, z: 92 })
		const enemy = seat(world, ENEMY)
		run(world, 2)
		// a push where nothing of theirs is seen: a few go to fight there
		world.issue({ type: 'ping', player: ALLY, point: { x: 70, z: 70 }, kind: 'push' })
		run(world, 3, () => !!enemy.squads.named('push'))
		const push = enemy.squads.named('push')!
		expect(push.current).toMatchObject({ kind: 'attack', data: { at: { x: 70, z: 70 } } })
		expect(push.data.units.every((id) => army.includes(id))).toBe(true)
		expect(lines(enemy)).toContain(`pushes at (70, 70) with ${push.length}, at player ${ALLY}'s ping`)
		// a retreat: what is out comes home, and the push is over
		world.issue({ type: 'ping', player: ALLY, point: { x: 70, z: 70 }, kind: 'retreat' })
		run(world, 2)
		expect(lines(enemy).some((line) => line.startsWith(`falls back home at player ${ALLY}'s ping: `) && line.includes('push'))).toBe(true)
		const pushed = push.data.units
		// on their way home, and nobody sent out again to push
		expect(pushed.every((id) => world.get(id)?.currentOrder?.type === 'move')).toBe(true)
		run(world, 3)
		expect(enemy.squads.named('push')).toBeUndefined()
		expect(enemy.report().team!.requests.find((request) => request.kind === 'rally')).toMatchObject({ answered: [ENEMY] })
		// then a hold by the ally's hall: a squad holds it
		world.issue({ type: 'ping', player: ALLY, point: { x: 100, z: 44 }, kind: 'hold' })
		run(world, 3, () => !!enemy.squads.named('hold'))
		expect(enemy.squads.named('hold')!.current).toMatchObject({ kind: 'defend', data: { at: { x: 100, z: 44 } } })
		expect(lines(enemy)).toContain(`holds at (100, 44) with ${enemy.squads.named('hold')!.length}, at player ${ALLY}'s ping`)
	}, 30_000)

	it('asks its team for help with a raid it cannot meet, and an ally’s computer comes', async () => {
		const world = await worldOf()
		const helpers = row(world, ALLY, 6, { x: 92, z: 44 })
		const enemy = seat(world, ENEMY)
		const ally = seat(world, ALLY)
		run(world, 2)
		// four of theirs at its hall, nothing of its own to meet them
		const raid = row(world, PLAYER, 4, { x: 94, z: 94 })
		world.issue({ type: 'order', player: PLAYER, entities: raid, order: { type: 'hold' } })
		run(world, 4, () => !!ally.squads.named('help'))
		expect(lines(enemy).some((line) => /^asks for help at \(100, 100\) \(raid, strength \d+\)$/.test(line))).toBe(true)
		const help = ally.squads.named('help')!
		expect(help.data.units.every((id) => helpers.includes(id))).toBe(true)
		expect(lines(ally).some((line) => line.startsWith(`answers player ${ENEMY}'s call for help at (100, 100) with`))).toBe(true)
		run(world, 60, () => raid.every((id) => !world.get(id)?.alive))
		expect(raid.every((id) => !world.get(id)?.alive)).toBe(true)
		expect(help.data.units.some((id) => dist(world.get(id)!.pos, { x: 100, z: 100 }) < 20)).toBe(true)
	}, 60_000)

	it('keeps the team’s board in a save and out of every player’s picture', async () => {
		const world = await worldOf()
		const enemy = seat(world, ENEMY)
		run(world, 2)
		world.issue({ type: 'ping', player: ALLY, point: { x: 100, z: 44 }, kind: 'danger' })
		run(world, 2)
		const board = world.state(aiTeams)['2']
		expect(board.requests).toMatchObject([{ kind: 'help', from: ALLY, at: { x: 100, z: 44 } }])
		expect(enemy.area(Team).requests()).toHaveLength(1)
		// in no snapshot of any player, whatever they are
		for (const player of [PLAYER, ENEMY, ALLY]) {
			const session = new LocalSession(world, player)
			const seen = JSON.stringify(session.snapshot())
			expect(seen).not.toContain('core.ai.teams')
			expect(seen).not.toContain('"requests"')
			session.dispose()
		}
		const loaded = await loadWorld(saveWorld(world), { rules: { ...fixture, maxPlayers: 4 } })
		expect(loaded.state(aiTeams)['2'].requests).toEqual(board.requests)
		const again = brainOf(loaded, ENEMY)!
		expect(again.area(Team).requests()).toEqual(enemy.area(Team).requests())
	})

	it('says its lines to its side where told to, and nothing where not', async () => {
		const world = await worldOf()
		row(world, ENEMY, 4, { x: 92, z: 108 })
		const said: string[] = []
		world.events.on(chatted, ({ player, text }) => player === ENEMY && said.push(text))
		seat(world, ENEMY, { settings: { army: { firstAttack: 3, waveSize: 4 }, team: { say: true, lines: { attacking: 'For the camp!' } } } })
		run(world, 8)
		expect(said).toEqual(['For the camp!'])
		const quiet = await worldOf()
		row(quiet, ENEMY, 4, { x: 92, z: 108 })
		const none: string[] = []
		quiet.events.on(chatted, ({ text }) => none.push(text))
		seat(quiet, ENEMY, { settings: { army: { firstAttack: 3, waveSize: 4 }, team: { lines: { attacking: 'For the camp!' } } } })
		run(quiet, 8)
		expect(none).toEqual([])
	})
})
