import { type Accessor, createSignal } from 'solid-js'
import { type CampaignProgress, errorFields, newCampaignProgress, readCampaignProgress } from '@v12-engine/engine'
import { clientLog } from '#client/client/log'
import { type KeptStorage, pageStorage } from '#client/client/storage'
import type { SavesController } from './saves'

/**
 * Where a campaign's progress is kept between games
 *
 * @beta
 */
export interface CampaignStore {
	/** Reads the progress kept for the campaign with that id, or undefined when none is kept */
	load(campaign: string): CampaignProgress | undefined
	/** Keeps the progress of a campaign, replacing what was kept for it */
	save(progress: CampaignProgress): void
	/** Forgets the progress kept for the campaign with that id */
	clear(campaign: string): void
}

/**
 * Progress kept in this browser (`localStorage`), a campaign a key, under the app's name (`storage`, its runtime's; the
 * page's when left out). Nothing kept where the browser keeps nothing
 *
 * @beta
 */
export const browserCampaigns = (storage: KeptStorage = pageStorage): CampaignStore => ({
	load(campaign) {
		try {
			const text = storage.read(`campaign:${campaign}`)
			return text ? readCampaignProgress(JSON.parse(text)) : undefined
		} catch (error) {
			clientLog.warn('client', `the progress of the campaign ${campaign} could not be read`, { campaign, error: errorFields(error) })
			return undefined
		}
	},
	save(progress) {
		try {
			localStorage.setItem(storage.key(`campaign:${progress.campaign}`), JSON.stringify(progress))
		} catch (error) {
			clientLog.warn('client', 'the progress of the campaign could not be kept', { error: errorFields(error) })
		}
	},
	clear(campaign) {
		try {
			storage.keep(`campaign:${campaign}`, null)
		} catch {
			// nothing was kept to take away
		}
	}
})

/**
 * A mission as a campaign's menu knows it: its words and picture, and how it is reached (`MissionDef.unlock`, `next`)
 *
 * @beta
 */
export interface CampaignMissionInfo {
	/** The mission's id, as the campaign names it (`MissionDef.id`) */
	id: string
	/** The mission's name on the menu */
	name: string
	/** A line about the mission on the menu, under its name */
	description?: string
	/** Its picture on the menu, by its path in `images/` */
	picture?: string
	/** Whether it can be played, by how far the campaign is: in the place of the usual (see `CampaignController.reached`) */
	unlock?: (progress: CampaignProgress) => boolean
	/** Whether it says which mission comes after it (`MissionDef.next`): then the one after it in the list is not reached by it */
	branches?: boolean
}

/**
 * A chapter of a campaign: its missions under a heading of its own on the menu, with a picture (`CampaignDef.chapters`)
 *
 * @beta
 */
export interface CampaignChapter {
	/** The chapter's id, unique in its campaign */
	id: string
	/** The chapter's heading on the menu */
	name: string
	/** Its picture on the menu, by its path in `images/` */
	picture?: string
	/** Its missions, by id, in order */
	missions: readonly string[]
}

/**
 * What a campaign's controller is made from
 *
 * @beta
 */
export interface CampaignControllerOptions {
	/** The campaign's id: the key its progress is kept under */
	id: string
	/** The campaign's name on the menu */
	name: string
	/** The campaign's missions, in order */
	missions: readonly CampaignMissionInfo[]
	/** Its missions in chapters, as the menu shows them: one of all its missions when left out */
	chapters?: readonly CampaignChapter[]
	/** The difficulties offered, by name, the first the one played when none was chosen: easy, normal and hard when left out */
	difficulties?: readonly string[]
	/** Where its progress is kept. This browser when left out */
	store?: CampaignStore
	/** Plays a mission */
	play: (mission: string) => void
	/** Out of the campaign: back to the scenes */
	leave: () => void
	/** The games of the campaign saved in this browser */
	saves: SavesController
}

/**
 * A campaign between its missions: how far it is, which mission is next, and what there is to do. What a campaign's
 * menu shows (`CampaignDef.menu`)
 *
 * @beta
 */
export interface CampaignController {
	/** The campaign's id */
	readonly id: string
	/** The campaign's name on the menu */
	readonly name: string
	/** The campaign's missions, in order */
	readonly missions: readonly CampaignMissionInfo[]
	/**
	 * Its missions in chapters, in order (`CampaignDef.chapters`): those no chapter names in one of their own at the end,
	 * named as the campaign; one chapter of them all for a campaign that has none
	 */
	readonly chapters: readonly CampaignChapter[]
	/** How far it is: the mission it is at, the ones won with their times, the heroes carried */
	readonly progress: Accessor<CampaignProgress>
	/** The mission to go on with: the one it is at, the last one once every one is won */
	next(): CampaignMissionInfo
	/** What a mission was won with, when it was: its time, and the best */
	won(mission: string): CampaignProgress['done'][string] | undefined
	/**
	 * Whether a mission can be played: as its `unlock` says; else the first, one won, the one the campaign is at (where
	 * the last won led: `MissionDef.next`), and one after a mission won that says nothing of what comes after it
	 */
	reached(mission: string): boolean
	/** Whether every mission is won */
	complete(): boolean
	/** The difficulties it offers, by name (`CampaignDef.difficulties`) */
	readonly difficulties: readonly string[]
	/** The difficulty its missions' computers play on: the one chosen (kept in the progress), else normal where offered, else the first */
	difficulty(): string
	/** Chooses the difficulty, kept at once with the progress: the missions played from now on have it */
	setDifficulty(difficulty: string): void
	/** The seconds the missions won took, together */
	total(): number
	/** Plays a mission */
	play(mission: string): void
	/** Starts the campaign over: what was won and carried is forgotten */
	startOver(): void
	/** Out of the campaign */
	leave(): void
	/** The games of the campaign saved in this browser: listed, loaded, deleted */
	readonly saves: SavesController
}

/**
 * The difficulties a campaign offers where it says none (`CampaignDef.difficulties`)
 *
 * @beta
 */
export const CAMPAIGN_DIFFICULTIES: readonly string[] = ['easy', 'normal', 'hard']

/**
 * The difficulty a campaign's missions are played on: the one its progress has, where offered; else normal, where
 * offered; else the first offered
 *
 * @beta
 */
export function campaignDifficulty(progress: Pick<CampaignProgress, 'difficulty'>, difficulties: readonly string[] = CAMPAIGN_DIFFICULTIES): string {
	if (progress.difficulty !== undefined && difficulties.includes(progress.difficulty)) return progress.difficulty
	return difficulties.includes('normal') ? 'normal' : (difficulties[0] ?? 'normal')
}

/**
 * A campaign between its missions (see `CampaignController`)
 *
 * @beta
 */
export function createCampaign(options: CampaignControllerOptions): CampaignController {
	const store = options.store ?? browserCampaigns()
	const { missions } = options
	const first = missions[0]?.id
	if (!first) throw new Error(`The campaign ${options.id} has no missions`)
	const read = () => store.load(options.id) ?? newCampaignProgress(options.id, first)
	const [progress, setProgress] = createSignal(read())
	const won = (mission: string) => progress().done[mission]
	const listed = new Set((options.chapters ?? []).flatMap((chapter) => chapter.missions))
	const rest = missions.filter((mission) => !listed.has(mission.id)).map((mission) => mission.id)
	const chapters: CampaignChapter[] = options.chapters?.length
		? [...options.chapters, ...(rest.length ? [{ id: `${options.id}-rest`, name: options.name, missions: rest }] : [])]
		: [{ id: options.id, name: options.name, missions: missions.map((mission) => mission.id) }]
	const difficulties = options.difficulties?.length ? options.difficulties : CAMPAIGN_DIFFICULTIES
	return {
		id: options.id,
		name: options.name,
		missions,
		chapters,
		progress,
		next: () => missions.find((mission) => mission.id === progress().at) ?? missions[0],
		won,
		reached(mission) {
			const index = missions.findIndex((each) => each.id === mission)
			if (index < 0) return false
			const own = missions[index]
			if (own.unlock) return own.unlock(progress())
			if (index === 0 || won(mission) || progress().at === mission) return true
			const before = missions[index - 1]
			return !before.branches && !!won(before.id)
		},
		complete: () => missions.every((mission) => won(mission.id)),
		difficulties,
		difficulty: () => campaignDifficulty(progress(), difficulties),
		setDifficulty(difficulty) {
			if (!difficulties.includes(difficulty)) return
			const next = { ...progress(), difficulty }
			store.save(next)
			setProgress(next)
		},
		total: () => missions.reduce((sum, mission) => sum + (won(mission.id)?.seconds ?? 0), 0),
		play: (mission) => options.play(mission),
		startOver() {
			// the difficulty chosen stays: what was won and carried is what goes
			const { difficulty } = progress()
			store.clear(options.id)
			const fresh = read()
			if (difficulty !== undefined) store.save(((fresh.difficulty = difficulty), fresh))
			setProgress(fresh)
		},
		leave: () => options.leave(),
		saves: options.saves
	}
}
