/*
 * A campaign's missions with their simulation in a worker (architecture plan C7a). What a mission does on its world
 * (the heroes carried in, the difficulty, its own start, a briefing that is a cinematic, what it carries on as it is
 * won) is the same code in the page and in a worker: `startMission` and `playMission` here, which the campaign's scene
 * runs on a world of the page's, and `serveCampaign` runs in the worker's file. The page sends the worker what the
 * mission is (`CampaignWorkerArgs`) and hears back a mission won (`MissionWin`), as plain data both ways. Nothing of the
 * client but types: a worker that imports this loads no Solid, no Babylon, no HUD.
 */
import {
	carryIn,
	carryOut,
	type CampaignProgress,
	gameOver,
	type GameMap,
	type HeroRecord,
	playCinematic,
	type PlayerId,
	type Rules,
	type ServeWorldOptions,
	serveWorld,
	type Vec2,
	type World
} from '@v12-engine/engine'
import type { MissionContext, MissionDef, MissionOutcome } from './campaign'

/**
 * A mission's code, as a campaign's worker has it (`serveCampaign`): by its id, what runs on its world. A `MissionDef`
 * or a campaign's `MissionCode` is one
 *
 * @beta
 */
export type CampaignMissionCode<D extends object = Record<string, unknown>> = Pick<MissionDef<D>, 'id' | 'onStart' | 'carry'>

/**
 * What the campaign's scene sends its worker of the mission to play (`WorkerGame.args`): plain data
 *
 * @beta
 */
export interface CampaignWorkerArgs<D extends object = Record<string, unknown>> {
	/** The campaign, by id */
	campaign: string
	/** The mission, by id */
	mission: string
	/** The campaign's progress as the mission begins: the heroes and the data the missions before carried */
	progress: CampaignProgress<D>
	/** The difficulty the mission is played on: the mission's own, else the campaign's (a game loaded keeps the one it was saved on) */
	difficulty: string
	/** Where the heroes carried in come in, where the map places none for them */
	heroesAt: Vec2
	/** The cinematic the mission opens on, its briefing, played as a new game starts with the world held */
	cinematic?: string
	/** Whether the page's mission has code that runs on its world (`onStart`, `carry`): the worker's must have it too */
	code: boolean
}

/**
 * A mission won, as its world says it: what the campaign keeps of it (`missionWon`) and its debrief shows. Plain data:
 * what a worker tells the page (`WorkerSession.onTold`)
 *
 * @beta
 */
export interface MissionWin<D extends object = Record<string, unknown>> {
	/** Tells it from anything else a worker tells */
	kind: 'v12.missionWon'
	/** The mission won, by id */
	mission: string
	/** The game's seconds as it was won */
	seconds: number
	/** The player's stats (`ScoreSettings.stats`), for the debrief and its rating */
	stats: MissionOutcome['stats']
	/** The heroes carried out of it (`carryOut`) */
	heroes: HeroRecord[]
	/** What the mission's `carry` gave, where it has one */
	carried?: Partial<D>
}

/**
 * Whether what a worker told is a mission won
 *
 * @internal
 */
export const isMissionWin = <D extends object>(told: unknown): told is MissionWin<D> =>
	typeof told === 'object' && told !== null && (told as { kind?: unknown }).kind === 'v12.missionWon'

/**
 * What a mission does once its world is made, a new game only: the heroes carried in, the computers on the difficulty
 *
 * @internal
 */
export function startMission(world: World, player: PlayerId, start: Pick<CampaignWorkerArgs<object>, 'progress' | 'heroesAt' | 'difficulty'>): void {
	carryIn(world, start.progress.heroes, player, start.heroesAt)
	world.computers.defaults = { ...world.computers.defaults, difficulty: start.difficulty }
}

/**
 * What a mission does before it is played, new or loaded (`fresh`): its own start, its cinematic briefing, and what it
 * keeps once it is won (`won`, told once, as the game is over with the player's side the winner)
 *
 * @internal
 */
export async function playMission<D extends object>(
	world: World,
	mission: CampaignMissionCode<D> | undefined,
	start: Pick<CampaignWorkerArgs<D>, 'mission' | 'progress' | 'difficulty' | 'cinematic'>,
	seat: { map: GameMap; player: PlayerId; fresh: boolean },
	won: (win: MissionWin<D>) => void
): Promise<void> {
	const { map, player, fresh } = seat
	// a game loaded from a save is played on the difficulty it was saved on
	const difficulty = fresh ? start.difficulty : (world.computers.defaults.difficulty ?? start.difficulty)
	const context: MissionContext<D> = { map, player, progress: start.progress, fresh, difficulty }
	await mission?.onStart?.(world, context)
	// a briefing that is a cinematic: played as a new game starts, the world held for it
	if (fresh && start.cinematic) playCinematic(world, start.cinematic, { hold: true })
	world.events.on(gameOver, ({ winner }) => {
		if (winner !== world.player(player).team) return
		const carried = mission?.carry?.(world, context)
		won({
			kind: 'v12.missionWon',
			mission: start.mission,
			seconds: Math.round(world.time),
			stats: world.score.stats().map((stat) => ({ id: stat.id, name: stat.label ?? stat.id, value: world.score.get(player, stat.id) })),
			heroes: carryOut(world, player),
			...(carried && { carried })
		})
	})
}

/**
 * What the worker's file of a campaign is given besides its missions: where it hears, a new version of the game for
 * the dev server's hot reload, what the page is told as a mission starts (`ServeWorldOptions`)
 *
 * @beta
 */
export type ServeCampaignOptions = Pick<ServeWorldOptions, 'port' | 'reload' | 'about'>

/**
 * What a campaign's worker file does (`StartAppOptions.worker`): plays the mission the campaign's scene asks for (its
 * id, the progress, the difficulty: `CampaignWorkerArgs`) with the game's rules, runs the mission's code on its world
 * there (its `onStart`, a cinematic briefing, its `carry` as it is won), and tells the page the mission won as plain
 * data (`MissionWin`), which the page keeps. The missions are the campaign's code, by id: the list given to
 * `defineCampaign` (`missions`), imported from a module with nothing of the page in it
 *
 *     // sim.worker.ts, with serveCampaign of `@v12-engine/client/campaign-worker`
 *     serveCampaign(game.toRules(), { missions: MISSION_CODE })
 *
 * A worker served this way plays the campaign's missions only: the app's other games (free play, the editor's Play
 * here) are played in the page
 *
 * @beta
 */
export function serveCampaign<D extends object = Record<string, unknown>>(
	rules: Rules,
	campaign: { missions: readonly CampaignMissionCode<D>[] },
	options: ServeCampaignOptions = {}
): void {
	const asked = (args: unknown): CampaignWorkerArgs<D> => {
		const start = args as CampaignWorkerArgs<D> | undefined
		if (!start || typeof start !== 'object' || typeof start.mission !== 'string')
			throw new Error("This worker plays a campaign's missions (serveCampaign): a game of another scene is played in the page")
		return start
	}
	const codeOf = (start: CampaignWorkerArgs<D>) => {
		const code = campaign.missions.find((mission) => mission.id === start.mission)
		// the page's mission has code the worker has not: said, not played without it
		if (start.code && !code?.onStart && !code?.carry)
			throw new Error(
				`The campaign ${start.campaign}'s mission ${start.mission} has code (onStart, carry) in the page that its worker has not: give the worker the same missions (serveCampaign(rules, { missions }))`
			)
		return code
	}
	serveWorld(rules, {
		...options,
		onStart: (world, { player, args }) => {
			const start = asked(args)
			codeOf(start)
			startMission(world, player, start)
		},
		beforePlay: (world, { player, map, args, fresh, tell }) => {
			const start = asked(args)
			if (!map) throw new Error(`The campaign ${start.campaign}'s mission ${start.mission} is played on its map: the page sends it`)
			return playMission(world, codeOf(start), start, { map, player, fresh }, tell)
		}
	})
}
