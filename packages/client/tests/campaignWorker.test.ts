/**
 * A campaign's mission with its simulation in a worker (architecture plan C7a): what the worker's file plays
 * (`serveCampaign`) is what the campaign's scene plays in the page (`startMission`, `playMission`), and a mission won
 * there carries on the same data as one won in the page. The worker here is a channel of messages in one thread: what
 * crosses is what crosses to a real one
 */
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, it } from 'vitest'
import {
	createMap,
	createWorldFromMap,
	gameOver,
	type GameMap,
	missionWon,
	newCampaignProgress,
	workerSession,
	type World,
	type WorldWorkerLike
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import {
	type CampaignMissionCode,
	type CampaignWorkerArgs,
	type MissionWin,
	playMission,
	serveCampaign,
	startMission
} from '#client/app/campaignWorker'

const fixture = fixtureGame()
const PLAYER = 1

interface Carried {
	soldiers: number
	difficulty: string
	fresh: boolean
}

/** A field of the fixture game, the player's and a foe's */
function field(): GameMap {
	const map = createMap({ width: 32, depth: 32, game: fixture.id })
	map.players = [
		{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], start: { x: 10, z: 10 } },
		{ id: 2, name: 'Foe', team: 2, color: [1, 0, 0], start: { x: 22, z: 22 } }
	]
	return map
}

/** The campaign's one mission: three soldiers set up, won at tick 30, carrying how many stand and how it was played */
const missions: CampaignMissionCode<Carried>[] = [
	{
		id: 'm1',
		onStart: (world) => {
			for (let i = 0; i < 3; i++) world.spawn('soldier', PLAYER, { x: 10 + i, z: 10 })
			world.addSystem({
				name: 'test.win',
				update: (w) => {
					if (w.tick !== 30 || w.winner !== null) return
					w.winner = w.player(PLAYER).team
					w.events.emit(gameOver, { winner: w.winner })
				}
			})
		},
		carry: (world, { difficulty, fresh }) => ({
			soldiers: [...world.entities.values()].filter((each) => each.alive && each.owner === PLAYER && each.def.id === 'soldier').length,
			difficulty,
			fresh
		})
	}
]

const start: CampaignWorkerArgs<Carried> = {
	campaign: 'c',
	mission: 'm1',
	progress: { ...newCampaignProgress<Carried>('c', 'm1'), data: { soldiers: 1 } },
	difficulty: 'hard',
	heroesAt: { x: 10, z: 10 },
	code: true
}

const open: (() => void)[] = []
afterEach(() => {
	for (const close of open.splice(0)) close()
})

/** A worker of the campaign, as its file would make it, and the page's end of it */
function worker(served = missions): WorldWorkerLike {
	const { port1, port2 } = new MessageChannel()
	serveCampaign(fixture, { missions: served }, { port: port2 as never })
	open.push(() => (port1.close(), port2.close()))
	return port1 as never
}

/** The mission won in the page's thread, as the campaign's scene plays it there */
async function wonInPage(): Promise<MissionWin<Carried>> {
	const map = field()
	const world: World = await createWorldFromMap({ map: structuredClone(map), rules: fixture, seed: 7 })
	let win: MissionWin<Carried> | undefined
	startMission(world, PLAYER, start)
	await playMission(world, missions[0], start, { map, player: PLAYER, fresh: true }, (won) => (win = won))
	while (!win && world.tick < 200) world.step()
	world.dispose()
	return win!
}

/** The mission won in the worker, as the page hears it */
async function wonInWorker(served = missions): Promise<MissionWin<Carried>> {
	const session = await workerSession(worker(served), { rules: fixture, map: field(), player: PLAYER, seed: 7, args: start })
	open.push(() => session.dispose())
	return new Promise((done) => session.onTold((told) => done(told as MissionWin<Carried>)))
}

describe("a campaign's mission in a worker", () => {
	it('is won with the same data as in the page, and the campaign keeps the same progress of it', async () => {
		const page = await wonInPage()
		const inWorker = await wonInWorker()
		expect(page.carried).toEqual({ soldiers: 3, difficulty: 'hard', fresh: true })
		expect(page.kind).toBe('v12.missionWon')
		expect(page.mission).toBe('m1')
		expect(inWorker).toEqual(page)
		// what the campaign keeps of each, as its scene keeps it (but for when it was finished: the clock's)
		const kept = (win: MissionWin<Carried>) => {
			const progress = missionWon(start.progress, win.mission, win.seconds, win.heroes, undefined, win.carried)
			return { ...progress, done: { m1: { ...progress.done.m1, finished: 0 } } }
		}
		expect(kept(inWorker)).toEqual(kept(page))
		expect(kept(inWorker).data).toEqual({ soldiers: 3, difficulty: 'hard', fresh: true })
	})

	it('is refused where the worker has not the code the page has for the mission', async () => {
		await expect(workerSession(worker([]), { rules: fixture, map: field(), player: PLAYER, seed: 7, args: start })).rejects.toThrow(
			/has code \(onStart, carry\) in the page that its worker has not/
		)
	})

	it('is refused where the page asks the worker for a game that is not a mission', async () => {
		await expect(workerSession(worker(), { rules: fixture, map: field(), player: PLAYER, seed: 7 })).rejects.toThrow(/plays a campaign's missions/)
	})
})
