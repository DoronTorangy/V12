/**
 * Screens as a controller and a view (S46): what a screen knows and can do is a controller with no element in it,
 * made and used here where there is no page at all; its view draws it (`controllerViews.dom.test.tsx`)
 */
import { fake } from '#client/api/testing'
import { heroesInto, type MissionDef, wonMission } from '#client/app/campaign'
import { describe, expect, it, vi } from 'vitest'
import {
	type CampaignProgress,
	type GameMap,
	type GameSession,
	type HeroRecord,
	newCampaignProgress,
	type Registry,
	type Replay,
	type ReplayPlayer
} from '@v12-engine/engine'
import {
	CAMPAIGN_DIFFICULTIES,
	campaignDifficulty,
	type CampaignStore,
	createCampaign,
	createReplayPlayback,
	createReplays,
	createSaves,
	createWatching,
	type SavesController
} from '@v12-engine/client'

const registry = { game: 'road' } as Registry

function saves(own: Partial<Parameters<typeof createSaves>[0]> = {}): SavesController {
	return createSaves({ scenes: ['road-mission'], registry: () => registry, open: () => {}, ...own })
}

describe('the saves of a place', () => {
	it('say why there is nothing to save where no game is played, or one behind a wire', async () => {
		const none = saves()
		expect(none.canSave()).toBe(false)
		expect(await none.save('Before the bridge')).toBeUndefined()
		expect(none.said()).toBe('This game is not played here: there is nothing to save')
		// a session that is not one played in the page has no world to save
		const remote = saves({ playing: { session: () => ({ can: {} }) as GameSession, scene: 'road-mission', args: {}, name: () => 'The crossing' } })
		expect(remote.canSave()).toBe(false)
		expect(remote.defaultName()).toBe('The crossing')
	})

	it('list nothing where the browser keeps nothing, and say a save that is gone is, in the game’s words', async () => {
		const own = saves({ messages: { 'save.gone': 'That save has left us' } })
		await own.refresh()
		expect(own.list()).toEqual([])
		expect(await own.load('nothing')).toBe('That save has left us')
		expect(own.said()).toBe('That save has left us')
	})
})

describe('a campaign between its missions', () => {
	const missions = [
		{ id: 'crossing', name: 'The crossing' },
		{ id: 'homecoming', name: 'Homecoming', description: 'The way back' }
	]
	function campaign(kept?: CampaignProgress, difficulties?: string[]) {
		let stored = kept
		const cleared: string[] = []
		const played: string[] = []
		const store: CampaignStore = {
			load: () => stored,
			save: (progress) => void (stored = progress),
			clear: (id) => {
				cleared.push(id)
				stored = undefined
			}
		}
		const made = createCampaign({
			id: 'road',
			name: 'The Long Road',
			missions,
			store,
			...(difficulties && { difficulties }),
			play: (mission) => void played.push(mission),
			leave: () => void played.push('left'),
			saves: saves()
		})
		return { made, cleared, played, stored: () => stored }
	}

	it('begins at its first mission, with the ones after it locked', () => {
		const { made, played } = campaign()
		expect(made.progress().at).toBe('crossing')
		expect(made.next()).toEqual(missions[0])
		expect([made.reached('crossing'), made.reached('homecoming')]).toEqual([true, false])
		expect(made.complete()).toBe(false)
		expect(made.total()).toBe(0)
		made.play('crossing')
		made.leave()
		expect(played).toEqual(['crossing', 'left'])
	})

	it('goes on from what was won, and forgets it all when started over, there and then', () => {
		const won = { seconds: 247, best: 200, finished: 1 }
		const { made, cleared } = campaign(
			fake<CampaignProgress>({
				format: 1,
				campaign: 'road',
				at: 'homecoming',
				done: { crossing: won },
				heroes: []
			})
		)
		expect(made.next().id).toBe('homecoming')
		expect(made.won('crossing')).toEqual(won)
		expect(made.reached('homecoming')).toBe(true)
		expect(made.total()).toBe(247)
		made.startOver()
		expect(cleared).toEqual(['road'])
		// what it knows changed with it: nothing is drawn again from outside
		expect(made.progress().at).toBe('crossing')
		expect(made.won('crossing')).toBeUndefined()
	})

	it('is played on the difficulty chosen, kept with the progress and through starting over; normal until one is', () => {
		const { made, stored } = campaign()
		expect(made.difficulties).toEqual(CAMPAIGN_DIFFICULTIES)
		expect(made.difficulty()).toBe('normal')
		made.setDifficulty('hard')
		expect(made.difficulty()).toBe('hard')
		expect(stored()?.difficulty).toBe('hard')
		// one it does not offer is not taken
		made.setDifficulty('nightmare')
		expect(made.difficulty()).toBe('hard')
		made.startOver()
		expect(made.difficulty()).toBe('hard')
		// a campaign's own, the first until one is chosen where normal is not among them
		const own = campaign(undefined, ['squire', 'knight', 'lord']).made
		expect(own.difficulty()).toBe('squire')
		expect(campaignDifficulty({ difficulty: 'lord' }, own.difficulties)).toBe('lord')
		expect(campaignDifficulty({ difficulty: 'hard' }, own.difficulties)).toBe('squire')
	})

	it('needs a mission to be one', () => {
		expect(() => createCampaign({ id: 'empty', name: 'Empty', missions: [], play: () => {}, leave: () => {}, saves: saves() })).toThrow(/no missions/)
	})
})

describe('a campaign of chapters and branches (campaign plan CP2)', () => {
	const store = (kept?: CampaignProgress): CampaignStore => {
		let stored = kept
		return { load: () => stored, save: (progress) => void (stored = progress), clear: () => void (stored = undefined) }
	}
	const make = (
		kept: CampaignProgress | undefined,
		missions: Parameters<typeof createCampaign>[0]['missions'],
		chapters?: Parameters<typeof createCampaign>[0]['chapters']
	) => createCampaign({ id: 'road', name: 'The Long Road', missions, chapters, store: store(kept), play: () => {}, leave: () => {}, saves: saves() })
	const progress = (at: string, won: string[], data: Record<string, unknown> = {}): CampaignProgress => ({
		...newCampaignProgress('road', at),
		done: Object.fromEntries(won.map((id) => [id, { seconds: 60, best: 60, finished: 0 }])),
		data
	})
	// the ford: across by the bridge or by the river, then home
	const missions = [
		{ id: 'ford', name: 'The ford', picture: 'ford.png', branches: true },
		{ id: 'bridge', name: 'The bridge' },
		{ id: 'river', name: 'The river' },
		{ id: 'home', name: 'Home', unlock: (kept: CampaignProgress) => !!kept.done.bridge || !!kept.done.river }
	]

	it('reaches the mission a branch led to, not the one after it in the list; and one by its own unlock', () => {
		const start = make(undefined, missions)
		expect(missions.map((mission) => start.reached(mission.id))).toEqual([true, false, false, false])
		// won the ford, which led to the river (`at`): the bridge, next in the list, is not reached
		const across = make(progress('river', ['ford'], { way: 'river' }), missions)
		expect(missions.map((mission) => across.reached(mission.id))).toEqual([true, false, true, false])
		expect(across.next().id).toBe('river')
		const home = make(progress('home', ['ford', 'river']), missions)
		expect(home.reached('home')).toBe(true)
		expect(make(progress('ford', ['ford']), missions).reached('home')).toBe(false)
	})

	it('lists its missions by chapter, those no chapter names in one of their own, one chapter of all where it says none', () => {
		expect(make(undefined, missions).chapters).toEqual([{ id: 'road', name: 'The Long Road', missions: ['ford', 'bridge', 'river', 'home'] }])
		const chaptered = make(undefined, missions, [{ id: 'one', name: 'The crossing', picture: 'one.png', missions: ['ford', 'bridge', 'river'] }])
		expect(chaptered.chapters.map((chapter) => [chapter.name, chapter.missions])).toEqual([
			['The crossing', ['ford', 'bridge', 'river']],
			['The Long Road', ['home']]
		])
		expect(chaptered.missions[0].picture).toBe('ford.png')
	})
})

describe('the replays kept', () => {
	it('play one by its id, and say why a file is not one', async () => {
		const played: unknown[] = []
		const replays = createReplays({ play: (what) => void played.push(what) })
		replays.watch('a1')
		expect(played).toEqual([{ id: 'a1' }])
		await replays.open(new Blob(['not a replay']))
		expect(replays.said()).not.toBe('')
		expect(played).toHaveLength(1)
	})
})

describe('a replay being played', () => {
	const replay = { from: 100, to: 700, tickRate: 20 } as Replay
	function playing() {
		const went: string[] = []
		const player = {
			speed: 1,
			tick: 300,
			behind: 0,
			skipTo: (tick: number) => {
				went.push(`to ${tick}`)
				player.behind = Math.abs(tick - player.tick)
			}
		}
		const playback = createReplayPlayback(player as unknown as ReplayPlayer, replay)
		return { playback, player, went }
	}

	it('says how long it is and where it stands, in seconds of the game', () => {
		const { playback } = playing()
		expect(playback.length).toBe(30)
		expect(playback.seconds()).toBe(10)
		expect(playback.playing()).toBe(true)
		playback.dispose()
	})

	it('is held and let go at the speed it had, and goes faster', () => {
		const { playback, player } = playing()
		playback.setSpeed(4)
		expect([player.speed, playback.speed()]).toEqual([4, 4])
		playback.toggle()
		expect([player.speed, playback.playing()]).toEqual([0, false])
		playback.toggle()
		expect([player.speed, playback.playing()]).toEqual([4, true])
		playback.dispose()
	})

	it('goes to a moment ahead or behind in the same game, and says how far it has come while it catches up (RV76)', () => {
		vi.useFakeTimers()
		const { playback, player, went } = playing()
		playback.seek(20)
		expect(playback.seconds()).toBe(20)
		playback.seek(5)
		expect(went).toEqual(['to 500', 'to 200'])
		// a hundred ticks still to run to it: five seconds of the game, shown as it comes
		expect(playback.catchingUp()).toBe(0)
		player.behind = 25
		vi.advanceTimersByTime(250)
		expect(playback.catchingUp()).toBe(0.75)
		// within half a second of it: kept up
		player.behind = 5
		vi.advanceTimersByTime(250)
		expect(playback.catchingUp()).toBeNull()
		playback.dispose()
		vi.useRealTimers()
	})
})

describe('a game watched', () => {
	it('says what it waits for', () => {
		const watching = createWatching('The Long Road')
		expect([watching.name, watching.note()]).toEqual(['The Long Road', ''])
		watching.say('Connecting to ws://localhost:8788…')
		expect(watching.note()).toBe('Connecting to ws://localhost:8788…')
	})
})

describe('a mission won, and where its campaign goes (campaign plan CP2)', () => {
	const map = () => ({}) as never
	const crossing: MissionDef<{ way?: string }> = {
		id: 'ford',
		name: 'The ford',
		map,
		next: (progress) => (progress.data.way === 'river' ? 'river' : 'bridge')
	}
	const missions: MissionDef<{ way?: string }>[] = [
		crossing,
		{ id: 'bridge', name: 'The bridge', map },
		{ id: 'river', name: 'The river', map },
		{ id: 'home', name: 'Home', map }
	]
	const won = (data: { way?: string }) => ({ ...newCampaignProgress<{ way?: string }>('road', 'ford'), data })

	it('goes where the mission’s next leads, by what it carried, and else to the next in the list', () => {
		expect(wonMission(missions, crossing, won({ way: 'river' }), 90)).toMatchObject({ next: { id: 'river' }, progress: { at: 'river' } })
		expect(wonMission(missions, crossing, won({ way: 'bridge' }), 90).next?.id).toBe('bridge')
		expect(wonMission(missions, missions[2], won({}), 90).next?.id).toBe('home')
		// after the last, or where next says none: the campaign ends there, at the mission it was
		expect(wonMission(missions, missions[3], won({}), 90)).toMatchObject({ next: undefined, progress: { at: 'ford' } })
		expect(wonMission(missions, { ...crossing, next: () => undefined }, won({}), 90).next).toBeUndefined()
	})
})

describe('the heroes a mission takes', () => {
	const hero = (type: string, name?: string) => ({ type, name, level: 3, xp: 0, points: 0, abilities: {} }) as unknown as HeroRecord
	const [orsen, harrow, unnamed] = [hero('knight', 'orsen'), hero('knight', 'harrow'), hero('mage')]
	const objects = [
		{ type: 'knight', name: 'orsen', owner: 1 },
		{ type: 'mage', owner: 1 },
		{ type: 'knight', name: 'harrow', owner: 2 }
	] as GameMap['objects']

	it('are all of them, unless it asks for those its map places', () => {
		expect(heroesInto({}, [orsen, harrow], { objects }, 1)).toEqual({ come: [orsen, harrow], wait: [] })
		expect(heroesInto({ heroes: 'placed' }, [orsen, harrow, unnamed], { objects }, 1)).toEqual({ come: [orsen, unnamed], wait: [harrow] })
	})
})
