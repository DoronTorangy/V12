import { createSignal, lazy } from 'solid-js'
import { appBase, Assets, isAddress } from '#client/client/assets'
import { type CampaignWorkerArgs, isMissionWin, type MissionWin, playMission, startMission } from './campaignWorker'
import { asGameScene } from './gameSceneShape'
import { APP_COMPONENTS, prepareGame } from '#client/client/prepare'
import {
	type CampaignProgress,
	createRegistry,
	type Game,
	type GameMap,
	type HeroRecord,
	isGame,
	missionWon,
	newCampaignProgress,
	type PlayerId,
	type Registry,
	type Vec2,
	type World,
	WorkerSession
} from '@v12-engine/engine'
import type { GameView } from '#client/client/view'
import { type LoadedGame, readyGame } from '#client/client/game'
import type { LoadingLook } from '#client/ui/GameMount.tsx'
import { readCampaignFile } from '#client/client/campaignFile'
import type { BriefingProps, DebriefProps } from './MissionScreens'
import type { ClientRuntime } from '#client/client/runtime'
import type { Own } from '#client/client/own'
import type { Scene, GameScene, GoTo, SceneArgs } from './types'
import { useWords } from '#client/ui/words'
// the client's menu, fetched as it is first shown: it is made of the kit's fields, which a game's first screen has no need of
const CampaignMenu = lazy(() => import('./CampaignMenu').then((module) => ({ default: module.CampaignMenu })))
// and the screens between the missions, the same
const BriefingScreen = lazy(() => import('./MissionScreens').then((module) => ({ default: module.BriefingScreen })))
const DebriefScreen = lazy(() => import('./MissionScreens').then((module) => ({ default: module.DebriefScreen })))
import { browserSaves } from '#client/client/saves'
import {
	browserCampaigns,
	CAMPAIGN_DIFFICULTIES,
	campaignDifficulty,
	type CampaignChapter,
	type CampaignController,
	type CampaignStore,
	createCampaign,
	createSaves
} from '#client/client/screens/index'
import type { GameShare } from '#client/client/screens/share'
import { drawPiece } from '#client/ui/kit/index'
import { lazyScene } from './lazy'

/**
 * A mission of a campaign: its map, who plays it, what is set up on it, and what it carries on to the next (`carry`).
 * `D` is the campaign's own data (`CampaignDef<D>`): what the missions carry and read back
 *
 * @beta
 */
export interface MissionDef<D extends object = Record<string, unknown>> {
	/** The mission's id, which `MissionOutcome`, saves and the briefing's `mission` argument name it by */
	id: string
	/** The mission's name, shown on the campaign's menu and its loading screen */
	name: string
	/** What it is about, for the campaign's menu */
	description?: string
	/** Its picture on the campaign's menu, by its path in `images/` */
	picture?: string
	/**
	 * Whether it can be played yet, by how far the campaign is (`progress.done`, `progress.data`: what the missions
	 * carried). The first, one won, the one the campaign is at, or the one after a mission won when left out
	 */
	unlock?: (progress: CampaignProgress<D>) => boolean
	/**
	 * The mission after it, once it is won, by id: a branch, by what was chosen or carried (`progress.data`, as it is
	 * with what this mission carried) or how it went (`outcome.seconds`). Nothing for none: the campaign ends there. The
	 * next in the list when left out
	 */
	next?: (progress: CampaignProgress<D>, outcome: { seconds: number }) => string | undefined
	/**
	 * What the player is told before it (campaign plan CP4): words, a picture (`images/`), a voice read out (a sound's
	 * name), what it asks; or a cinematic of the game's played as it starts, the world held. Straight into the mission
	 * when left out. Retry skips it
	 */
	briefing?: MissionBriefing
	/**
	 * Its loading screen: a picture by its path in `images/` (`picture`, under its words, as the map's preview is) or a
	 * background of its own. The map's words (`GameMap.loading`) over its picture (`preview`) when left out
	 */
	loading?: LoadingLook & { picture?: string }
	/** What the player is told once it is won, with how it went and a rating: straight on when left out */
	debrief?: MissionDebrief
	/**
	 * The difficulty it is played on, by name, whatever the campaign's (`CampaignDef.difficulties`): a first mission that
	 * teaches, always easy. The campaign's when left out
	 */
	difficulty?: string
	/**
	 * The map it is played on: a new copy each time, as a game changes it. A promise where the map is fetched as the
	 * mission opens (`LazyMaps`): its loading screen is then the mission's own (`loading`), its map not being there yet
	 */
	map: () => GameMap | Promise<GameMap>
	/** Who the player at the screen is. The first player with a start when left out */
	player?: (map: GameMap) => PlayerId
	/**
	 * What the mission sets up once the world is made: its objectives, the computer players, the cinematic it opens
	 * on. `fresh` is false for a game loaded from a save, which has all of that already
	 */
	onStart?: (world: World, context: MissionContext<D>) => void | Promise<void>
	/** Where heroes carried in come in, when the map places none for them. The player's start when left out */
	heroesAt?: Vec2
	/**
	 * Which of the heroes carried come into it: `all`, or only those the map has a place for (`placed`: a hero of the
	 * player's of the same name or type), for a mission told of others than the one before. Those left out wait with what
	 * they have, and are carried on once it is won. `all` when left out
	 */
	heroes?: 'all' | 'placed'
	/**
	 * What goes on to the next mission besides the heroes, once this one is won (asked once, as the game is over and
	 * before the progress is kept): of the campaign's data (`D`), the keys it gives over the ones kept, the rest kept as
	 * they were. Plain data: the units that come along (`carryUnits`), research (`carryResearch`), gold
	 * (`carryResources`), the choices made. The next mission reads it in `start` (`context.progress.data`)
	 */
	carry?: (world: World, context: MissionContext<D>) => Partial<D>
}

/**
 * A mission's briefing (`MissionDef.briefing`): its words, a picture by its path in `images/`, a voice by a sound's
 * name, what it asks; or a cinematic of the game's by its id, played as the mission starts
 *
 * @beta
 */
export type MissionBriefing = { text: string; picture?: string; voice?: string; objectives?: string[] } | { cinematic: string }

/**
 * How a mission won went, as its debrief has it: its seconds, and the player's stats (`ScoreSettings.stats`)
 *
 * @beta
 */
export interface MissionOutcome {
	seconds: number
	stats: { id: string; name: string; value: number }[]
}

/**
 * A mission's debrief (`MissionDef.debrief`): its words, and a rating of one to three stars by how it went
 *
 * @beta
 */
export interface MissionDebrief {
	text?: string
	rating?: (outcome: MissionOutcome) => 1 | 2 | 3
}

/**
 * What a mission's `start` and `carry` are given: the map, the player at the screen, the campaign's progress as the
 * mission began (`progress.data`: what the missions before carried), whether the game is new or loaded from a save,
 * and the difficulty chosen for the campaign (`CampaignDef.difficulties`)
 *
 * @beta
 */
export interface MissionContext<D extends object = Record<string, unknown>> {
	/** The mission's map, as the campaign's `maps` gave it, a new copy for this play */
	map: GameMap
	/** The player the screen plays as on that map */
	player: PlayerId
	/** The campaign's progress as the mission began, with what the missions before carried in `data` */
	progress: CampaignProgress<D>
	/** Whether the game is new, not loaded from a save, so the mission sets up its starting state */
	fresh: boolean
	/**
	 * The difficulty the campaign is played on, by name: the computers the mission seats play on it where their seat
	 * says none (`world.computers.defaults`, over the map's `MapPlayer.data.ai.difficulty`); the mission's own rules may
	 * read it too (more raiders on hard). Of a game loaded from a save, the one it was saved on
	 */
	difficulty: string
}

/**
 * A campaign: missions played one after the other, the heroes carried from one to the next, and what else each mission
 * carries (`MissionDef.carry`) kept as its own data, of the type `D`
 *
 * @beta
 */
export interface CampaignDef<D extends object = Record<string, unknown>> {
	/** The campaign's id, which prefixes its scene ids (`<id>`, `<id>-mission`) and keys its saved progress */
	id: string
	/** The campaign's name, shown on its menu and loading screens */
	name: string
	/**
	 * The game (`createGame`) its missions are played by: its rules, and its view, fetched as its menu opens
	 * (`Game.view(() => import('./view'))`: its looks and the client that draws them are not part of the start screen's
	 * code), a mission's code on its way while the player chooses. Or one loaded already (`LoadedGame`)
	 */
	game: Game<unknown> | LoadedGame
	/** The missions in play order; a mission's `next` can send the campaign elsewhere in the list */
	missions: MissionDef<D>[]
	/** Its missions in chapters, as its menu shows them, each with a heading and a picture: one list when left out */
	chapters?: CampaignChapter[]
	/**
	 * The menu it opens on. Each way takes more of it over than the last:
	 * - **declared**: its title, the words under it, a background (CSS): the campaign's name on stone when left out
	 * - **in code**: where its progress is kept (`store`), and each mission's own (`MissionDef`)
	 * - **a component** in the place of the client's (`CampaignMenu`, which it can wrap), given what the menu shows
	 *   and what its buttons do (`CampaignMenuProps`: the campaign's controller, and its words)
	 * - **an element** of the game's own (`mount`), given the same
	 */
	menu?: { title?: string; subtitle?: string; background?: string } & Own<CampaignMenuProps>
	/**
	 * The screens between its missions, each the game's own in the client's place: a component (`BriefingScreen`,
	 * `DebriefScreen` of `@v12-engine/client/app` to wrap) or an element of its own (`mount`), given what the client's is
	 * (`BriefingProps`, `DebriefProps`: the words, the picture, the objectives, the stars, what its buttons do). The
	 * client's own when left out
	 */
	screens?: { briefing?: Own<BriefingProps>; debrief?: Own<DebriefProps> }
	/** Where its progress is kept. This browser when left out */
	store?: CampaignStore
	/**
	 * The difficulties the player chooses from in its menu, by name: the engine's (`easy`, `normal`, `hard`, `insane`) or
	 * the game's own (`Rules.ai.difficulties`). Easy, normal and hard when left out; normal (or the first) until one
	 * is chosen. Kept with the progress, and given to each mission (`MissionContext.difficulty`) and its computers
	 */
	difficulties?: string[]
	/**
	 * Whether its missions may be watched from other pages: a panel in each shares the game through a relay, and a scene
	 * (`<id>-watch`) watches it, from one mission to the next. Not when left out
	 */
	watch?: boolean
	/** Whether its missions have the debug tools (the debug panel, cheats): while the app is being developed, when left out (`ClientRuntime.dev`) */
	debug?: boolean
	/**
	 * Whether its missions are played in the app's worker (`StartAppOptions.worker`, whose file calls `serveCampaign`)
	 * where the app gives one: yes when left out. False plays them in the page whatever the app gives. A campaign that
	 * may be watched (`watch`) shares a world of the page's, and says false: it is refused in a worker
	 */
	worker?: boolean
}

/**
 * A mission as a campaign's code gives it beside its file (`CampaignFromFile.missions`): by its id, what data cannot say
 * (`start`, `carry`, `unlock`, `next`, `player`, `heroesAt`, a debrief's `rating`), and anything else of `MissionDef`,
 * which the file's mission of that id says over
 *
 * @beta
 */
export type MissionCode<D extends object = Record<string, unknown>> = Partial<MissionDef<D>> & { id: string }

/**
 * A campaign of a file (campaign plan EQ8): its `campaign.json` (`file`, as imported: checked as it is read) with what
 * is code beside it. What the file says is over the code's: its id, name, menu words, difficulties, chapters, and each
 * mission's fields, the missions in its order. A mission of the code's that the file has not got comes after, with a
 * name and a map of its own
 *
 * @beta
 */
export interface CampaignFromFile<D extends object = Record<string, unknown>> extends Omit<CampaignDef<D>, 'id' | 'name' | 'missions'> {
	/** The campaign's file, `campaign.json`: as imported (`import campaignFile from './campaign.json'`), or read already */
	file: unknown
	/** Its id and name where the file has none: the file's are over them */
	id?: string
	/** The campaign's name where the file has none; the file's name is over it */
	name?: string
	/** A map by the name the file gives it (a mission's `map`): a new copy each time, as a game changes it */
	maps: (name: string) => GameMap | Promise<GameMap>
	/** What is code of its missions, by id */
	missions?: MissionCode<D>[]
}

/**
 * A campaign made of its file and its code (`CampaignFromFile`): the file's over the code's, field by field; a
 * mission's debrief merged (the file's words, the code's rating). What `defineCampaign({ file })` plays. Throws where
 * the file does not read, or a mission of the code's that the file has not got has no name or map
 *
 * @beta
 */
export function campaignFromFile<D extends object = Record<string, unknown>>(def: CampaignFromFile<D>): CampaignDef<D> {
	const { file: data, maps, missions: code = [], ...rest } = def
	const file = readCampaignFile(data)
	const codeOf = (id: string) => code.find((mission) => mission.id === id)
	const fromFile = file.missions.map((mission): MissionDef<D> => {
		const own = codeOf(mission.id)
		const debrief = own?.debrief || mission.debrief ? { ...own?.debrief, ...mission.debrief } : undefined
		return {
			...own,
			id: mission.id,
			name: mission.name,
			map: () => maps(mission.map),
			...(mission.description !== undefined && { description: mission.description }),
			...(mission.picture !== undefined && { picture: mission.picture }),
			...(mission.briefing && { briefing: mission.briefing }),
			...(mission.loading && { loading: mission.loading }),
			...(debrief && { debrief }),
			...(mission.difficulty !== undefined && { difficulty: mission.difficulty })
		}
	})
	const named = new Set(file.missions.map((mission) => mission.id))
	const after = code
		.filter((mission) => !named.has(mission.id))
		.map((mission): MissionDef<D> => {
			if (!mission.name || !mission.map)
				throw new Error(`The campaign ${file.id} has the mission ${mission.id} in its code, not in its file, and no name or map for it`)
			return mission as MissionDef<D>
		})
	return {
		...rest,
		id: file.id,
		name: file.name,
		...((file.menu || rest.menu) && { menu: { ...rest.menu, ...file.menu } }),
		...(file.difficulties?.length && { difficulties: file.difficulties }),
		...(file.chapters && { chapters: file.chapters }),
		missions: [...fromFile, ...after]
	}
}

/**
 * What a campaign's menu is given: the campaign between its missions (`CampaignController`: how far it is, playing a
 * mission, starting over, its saved games), and its words as they were declared
 *
 * @beta
 */
export interface CampaignMenuProps {
	/** The controller of the campaign: its progress, playing a mission, starting over and its saved games */
	campaign: CampaignController
	/** The menu's title as the campaign declared it; the campaign's name when left out */
	title?: string
	/** The words under the title as the campaign declared them; none when left out */
	subtitle?: string
	/** A CSS background for the menu; stone when left out */
	background?: string
	/** The file of a picture of a mission or a chapter, by its path in `images/`: the campaign's own folder's, or a shared one */
	picture?: (path: string) => string
}

/**
 * A mission won, and where the campaign goes from it: the mission its `next` leads to (by the progress with what it
 * carried), or the next in the list; the progress at that one. None after the last, or where `next` says none
 *
 * @internal
 */
export function wonMission<D extends object>(
	missions: readonly MissionDef<D>[],
	playing: MissionDef<D>,
	progress: CampaignProgress<D>,
	seconds: number
): { next: MissionDef<D> | undefined; progress: CampaignProgress<D> } {
	const id = playing.next ? playing.next(progress, { seconds }) : missions[missions.indexOf(playing) + 1]?.id
	const next = missions.find((mission) => mission.id === id)
	return { next, progress: next ? { ...progress, at: next.id } : progress }
}

/**
 * The heroes carried, as a mission takes them (`MissionDef.heroes`): those who come into it, and those who wait for a
 * mission of theirs
 *
 * @internal
 */
export function heroesInto(
	mission: Pick<MissionDef, 'heroes'>,
	carried: readonly HeroRecord[],
	map: Pick<GameMap, 'objects'>,
	player: PlayerId
): { come: HeroRecord[]; wait: HeroRecord[] } {
	if (mission.heroes !== 'placed') return { come: [...carried], wait: [] }
	const own = map.objects.filter(({ owner }) => owner === player)
	const placed = (hero: HeroRecord) => own.some((object) => sameHero(hero, object))
	return { come: carried.filter(placed), wait: carried.filter((hero) => !placed(hero)) }
}

/** Whether two are the same hero: by name where both have one, else by type */
const sameHero = (one: { name?: string; type: string }, other: { name?: string; type: string }) =>
	one.name && other.name ? one.name === other.name : one.type === other.type

/** A picture as a loading screen's background: darkened under its words */
const shade = (url: string) => `linear-gradient(rgb(0 0 0 / 0.55), rgb(0 0 0 / 0.75)), center / cover url("${url}")`

/** The first player with a start, else the first player */
const firstPlayer = (map: GameMap): PlayerId => (map.players.find((player) => player.start) ?? map.players[0])?.id ?? 0

/**
 * What a campaign's mission scene is opened with: the mission, by its id (its first not won yet when left out)
 *
 * @beta
 */
export interface CampaignMissionArgs {
	/** The id of the mission to open; the first one not won yet when left out */
	mission?: string
}

/**
 * Its scenes: the menu (`<id>`), the missions (`<id>-mission`, opened with `{ mission }`: `CampaignMissionArgs`), and watching them
 * from another page (`<id>-watch`), for a campaign that may be watched
 *
 * @beta
 */
export interface CampaignScenes {
	/** The campaign's menu scene (`<id>`) */
	menu: Scene
	/** The scene that plays a mission (`<id>-mission`), opened with `CampaignMissionArgs` */
	mission: GameScene
	/** The briefing before a mission (`<id>-briefing`, opened with `{ mission }`) */
	briefing: Scene<CampaignMissionArgs>
	/** The debrief after one won (`<id>-debrief`, opened with `{ mission, seconds, stats }`) */
	debrief: Scene<CampaignMissionArgs & Partial<MissionOutcome>>
	/** The scene that watches a mission from another page (`<id>-watch`); only for a campaign that may be watched */
	watch?: Scene
	/** Every scene of the campaign (menu, mission, briefing, debrief and watch), to add to the app's scenes */
	scenes: Scene[]
}

/**
 * A campaign put together: a menu with the mission it is at and the missions won with their times, and a scene that
 * plays any of its missions. A mission won is kept at once, with its time and the heroes it ends with; its end has
 * the next mission and a retry, a mission lost has a retry, and both go back to the menu. A mission starts with the
 * heroes carried out of the one before, in place of the ones its map has for them. Of a file (`campaign.json`, what the
 * editor's Campaign panel writes) with its code beside it (`CampaignFromFile`): the file's over the code's
 *
 * @public
 */
export function defineCampaign<D extends object = Record<string, unknown>>(given: CampaignDef<D> | CampaignFromFile<D>): CampaignScenes {
	// a campaign of a file: the file over the code beside it
	const def: CampaignDef<D> = 'file' in given ? campaignFromFile(given) : given
	// where its progress is kept: the game's store, else the browser's under the app's name (asked as a scene opens)
	const storeOf = (runtime: ClientRuntime) => def.store ?? browserCampaigns(runtime.storage)
	const first = def.missions[0]?.id
	if (!first) throw new Error(`The campaign ${def.id} has no missions`)
	const missionScene = `${def.id}-mission`
	// the store keeps plain data: the campaign's own is what its missions carried, of the type it says
	const progressOf = (store: CampaignStore) => (store.load(def.id) ?? newCampaignProgress(def.id, first)) as CampaignProgress<D>
	const missionOf = (id: string | undefined) => def.missions.find((mission) => mission.id === id)
	// (the mission's scene, made below: played only once the app runs)
	const play = (goTo: GoTo, id: string) => goTo(mission, { mission: id })
	/** On to a mission: its briefing first, where it has one in words (a cinematic one plays as it starts) */
	const goOn = (goTo: GoTo, id: string) => {
		const briefing = missionOf(id)?.briefing
		if (briefing && 'text' in briefing) goTo(briefingScene, { mission: id })
		else play(goTo, id)
	}
	/** The game as its saves are checked against, with what the app keeps in its worlds; made the first time a list of them asks */
	let rules: Registry | undefined
	const gameRules = isGame(def.game) ? def.game.toRules() : def.game.rules
	const registry = () => (rules ??= createRegistry(gameRules, APP_COMPONENTS))
	/** Its look: fetched once, the first time the menu or a mission asks (`Game.view`); kept once it is here */
	let looks: GameView | undefined = isGame(def.game) ? undefined : def.game.view
	let fetching: Promise<GameView> | undefined
	const viewOf = (): Promise<GameView> => {
		if (looks) return Promise.resolve(looks)
		fetching ??= readyGame(def.game).then(
			({ view }) => (looks = view),
			(error: unknown) => {
				// tried again the next time it is asked for
				fetching = undefined
				throw error
			}
		)
		return fetching
	}

	const menu: Scene = {
		id: def.id,
		name: def.name,
		open(element, { goTo, runtime }) {
			const { component, mount, ...declared } = def.menu ?? {}
			// the look on its way while the player chooses: a mission opens sooner, and the saves word what the game says
			if (!looks) viewOf().catch(() => {})
			// what the menu knows and can do, with no element in it: the game's own menu is given the same
			const campaign = createCampaign({
				id: def.id,
				name: def.name,
				missions: def.missions.map(({ id, name, description, picture, unlock, next }) => ({
					id,
					name,
					description,
					picture,
					...(unlock && { unlock: unlock as (progress: CampaignProgress) => boolean }),
					branches: !!next
				})),
				...(def.chapters && { chapters: def.chapters }),
				...(def.difficulties && { difficulties: def.difficulties }),
				store: storeOf(runtime),
				play: (mission) => goOn(goTo, mission),
				leave: () => goTo(),
				saves: createSaves({
					store: runtime.stores.saves ?? browserSaves(runtime.storage),
					scenes: [missionScene],
					registry,
					// the game's words once its look is here (asked as a save is shown), the client's before
					get messages() {
						return looks?.hud?.messages
					},
					open: (scene, args, from) => goTo(scene, { ...(args as SceneArgs), from })
				})
			})
			// its pictures: of the campaign's own folder once its look is here (with its manifest), the shared ones before
			const [assets, setAssets] = createSignal<Assets>()
			void viewOf().then(
				(view) => view.files?.assets && setAssets(new Assets(view.files.assets)),
				() => {}
			)
			const picture = (path: string) => assets()?.imageUrl(path) ?? (isAddress(path) ? path : `${appBase()}images/${path}`)
			// an element of the game's own, a component in the place of the client's, or the client's menu
			return drawPiece(element, { component, mount }, { campaign, picture, ...declared }, CampaignMenu)
		}
	}

	const mission: GameScene<CampaignMissionArgs> = asGameScene<CampaignMissionArgs>({
		id: missionScene,
		name: def.name,
		exit: { label: 'ui.campaign.menu', scene: menu },
		saves: { name: (args) => missionOf(args.mission)?.name ?? def.name },
		// its own loading screen, else the map's words over its picture
		loading: (args) => {
			const playing = missionOf(args.mission) ?? def.missions[0]
			if (playing.loading) {
				const { picture: shown, ...look } = playing.loading
				return shown && !look.background ? { ...look, background: shade(pictureOf(shown)) } : look
			}
			const map = playing.map()
			if (map instanceof Promise) return undefined
			return map.loading || map.preview
				? {
						...(map.loading && { text: map.loading }),
						...(map.preview && { background: shade(map.preview) })
					}
				: undefined
		},
		async load({ canvas, overlay, args, navigation, goTo, runtime, client: asked, progress: fetched }) {
			const store = storeOf(runtime)
			const progress = progressOf(store)
			const playing = missionOf(args.mission) ?? missionOf(progress.at) ?? def.missions[0]
			// the mission's own difficulty, else the one chosen for the campaign
			const chosen = playing.difficulty ?? campaignDifficulty(progress, def.difficulties?.length ? def.difficulties : CAMPAIGN_DIFFICULTIES)
			const index = def.missions.indexOf(playing)
			/** The mission after it: the next in the list, or where its `next` leads once it is won */
			let next = playing.next ? undefined : def.missions[index + 1]
			/** How it went, once it is won: for its debrief */
			let outcome: MissionOutcome | undefined
			const map = await playing.map()
			const player = (playing.player ?? firstPlayer)(map)
			const heroes = heroesInto(playing, progress.heroes, map, player)
			const debug = def.debug ?? runtime.dev
			const own = await viewOf()
			let share: GameShare | undefined
			// (fetched only by a campaign that may be watched: the page of one that may not carries none of it)
			const sharing = def.watch ? await Promise.all([import('#client/client/screens/share'), import('./watch')]) : undefined
			// the simulation in the app's worker, where it gives one (`serveCampaign` in its file): the mission's code runs there
			const worker = def.worker === false ? undefined : runtime.simulation?.()
			if (worker && sharing)
				throw new Error(
					`The campaign ${def.id} may be watched (watch), which shares a world of the page's: its missions are played in the page (worker: false), not in the app's worker`
				)
			// what the mission is, as plain data: the same in the page and in a worker
			const start: CampaignWorkerArgs<D> = {
				campaign: def.id,
				mission: playing.id,
				progress: { ...progress, heroes: heroes.come },
				difficulty: chosen,
				heroesAt: playing.heroesAt ?? map.players.find((other) => other.id === player)?.start ?? { x: map.width / 2, z: map.depth / 2 },
				...(playing.briefing && 'cinematic' in playing.briefing && { cinematic: playing.briefing.cinematic }),
				code: !!(playing.onStart || playing.carry)
			}
			// won: kept at once, whether or not the player goes on, with what the mission carries on
			const won = (win: MissionWin<D>) => {
				outcome = { seconds: win.seconds, stats: win.stats }
				const waited = heroes.wait.filter((hero) => !win.heroes.some((other) => sameHero(hero, other)))
				const after = wonMission(
					def.missions,
					playing,
					missionWon(progressOf(store), playing.id, win.seconds, [...win.heroes, ...waited], undefined, win.carried),
					win.seconds
				)
				next = after.next
				store.save(after.progress)
			}
			const prepared = await prepareGame({
				progress: fetched,
				navigation,
				game: { id: gameRules.id, rules: gameRules, view: own },
				map,
				from: args.from,
				player,
				debug,
				// a new game of the mission, with the heroes carried in and the campaign's difficulty for the computers it seats;
				// from a save, as it was. In the app's worker, all of it is there (`serveCampaign`), told what the mission is
				...(worker
					? { worker, workerArgs: start }
					: {
							onStart: (world: World) => startMission(world, player, start),
							async beforePlay(world: World, { fresh }: { fresh: boolean }) {
								await playMission(world, playing, start, { map, player, fresh }, won)
								// shared for watching for as long as the mission lasts, when the campaign may be watched
								if (sharing) share = new sharing[0].GameShare({ world, player, key: def.id, name: def.name, storage: runtime.storage })
							}
						})
			})
			// a mission won in the worker: told as plain data, kept as one won in the page
			if (prepared.session instanceof WorkerSession)
				prepared.session.onTold((told) => {
					if (isMissionWin<D>(told) && told.mission === playing.id) won(told)
				})
			const retry = () => play(goTo, playing.id)
			/** On from the mission won: its debrief, where it has one, else the next (its briefing first), else the menu */
			const onward = () => {
				if (playing.debrief && outcome) goTo(debrief, { mission: playing.id, ...outcome })
				else if (next) goOn(goTo, next.id)
				else goTo(menu)
			}
			const view: GameView = {
				...own,
				hud: {
					...own.hud,
					widgets: [...(own.hud?.widgets ?? []), ...(share ? [sharing![1].sharePanel(share)] : [])],
					outcome: {
						...own.hud?.outcome,
						standard: false,
						buttons: [
							...(own.hud?.outcome?.buttons ?? []),
							// (where a branch leads is known once it is won: the words are read as the outcome shows, in the
							// game's language; the client's own are keys, which the outcome says)
							{
								get label() {
									const { words } = client
									return playing.debrief
										? 'ui.campaign.debrief'
										: next
											? words.text('ui.campaign.next', { mission: words.text(next.name) })
											: 'ui.campaign.won'
								},
								when: 'victory' as const,
								run: onward
							},
							{ label: 'ui.campaign.retry', run: retry },
							{ label: 'ui.campaign.menu', run: () => goTo(menu) }
						]
					}
				}
			}
			// the client that draws the game (and Babylon with it) fetched as the scene opens: not part of the start screen's code
			const { assembleClient } = await import('#client/client/run')
			const client = await assembleClient(prepared, { ...asked, canvas, overlay, view, runtime })
			if (share) client.onDispose(() => share!.dispose())
			return client
		}
	})

	/** Its pictures and voices: of the campaign's own folder once its look is here, else the shared ones */
	let assets: Assets | undefined
	const filesOf = () => (assets ??= new Assets(looks?.files?.assets))
	const pictureOf = (path: string) => (isAddress(path) ? path : filesOf().imageUrl(path))

	const briefingScene: Scene<CampaignMissionArgs> = {
		id: `${def.id}-briefing`,
		name: `${def.name}: briefing`,
		names: [menu],
		open(element, { args, goTo }) {
			const playing = missionOf(args.mission) ?? def.missions[0]
			const briefing = playing.briefing && 'text' in playing.briefing ? playing.briefing : { text: playing.description ?? '' }
			const props: BriefingProps = {
				campaign: def.name,
				mission: playing.name,
				text: briefing.text,
				...(briefing.picture && { picture: pictureOf(briefing.picture) }),
				...(briefing.voice && { voice: filesOf().soundUrl(briefing.voice) }),
				...(briefing.objectives && { objectives: briefing.objectives }),
				begin: () => play(goTo, playing.id),
				back: () => goTo(menu)
			}
			return drawPiece(element, def.screens?.briefing, props, BriefingScreen)
		}
	}

	const debrief: Scene<CampaignMissionArgs & Partial<MissionOutcome>> = {
		id: `${def.id}-debrief`,
		name: `${def.name}: debrief`,
		names: [menu],
		open(element, { args, goTo, runtime }) {
			// the app's words, where the scene is drawn: the way on is said in the language chosen
			const words = useWords()
			const playing = missionOf(args.mission) ?? def.missions[0]
			const outcome: MissionOutcome = { seconds: args.seconds ?? 0, stats: args.stats ?? [] }
			// where the campaign is now: the mission won led there (`next`)
			const progress = progressOf(storeOf(runtime))
			const after = progress.at !== playing.id ? missionOf(progress.at) : undefined
			const props: DebriefProps = {
				campaign: def.name,
				mission: playing.name,
				...(playing.debrief?.text && { text: playing.debrief.text }),
				seconds: outcome.seconds,
				stats: outcome.stats,
				...(playing.debrief?.rating && { rating: playing.debrief.rating(outcome) }),
				get next() {
					return after ? words.text('ui.campaign.next', { mission: words.text(after.name) }) : words.text('ui.campaign.won')
				},
				goOn: () => (after ? goOn(goTo, after.id) : goTo(menu)),
				back: () => goTo(menu)
			}
			return drawPiece(element, def.screens?.debrief, props, DebriefScreen)
		}
	}

	const watchId = `${def.id}-watch`
	const watchName = `Watch ${def.name}`
	const watch = def.watch
		? lazyScene(watchId, watchName, () =>
				import('./watch').then((module) => module.watchScene({ id: watchId, name: watchName, key: def.id, rules: gameRules, view: viewOf }))
			)
		: undefined
	const scenes: Scene[] = [menu, mission, briefingScene as Scene, debrief as Scene, ...(watch ? [watch] : [])]
	return { menu, mission, briefing: briefingScene, debrief, watch, scenes }
}
