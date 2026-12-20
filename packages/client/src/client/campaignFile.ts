import { Invalid, isObject, list, object, optional, string, text } from '@v12-engine/engine'
import type { CampaignChapter } from './screens/campaign'

/*
 * A campaign as a file (campaign plan EQ8): `campaign.json` beside the game's code, what the editor's Campaign panel
 * writes. Its chapters, and its missions with their maps, pictures, briefing, loading screen and debrief: what is data.
 * What is code (a mission's `start`, `carry`, `unlock`, `next`, a debrief's rating) stays code, given by mission id to
 * `defineCampaign({ file, missions })`, which lays the file over it.
 */

/**
 * A mission's briefing as the file has it: its words, a picture by its path in `images/`, a voice by a sound's name,
 * what it asks; or a cinematic of the game's by its id (`MissionDef.briefing`)
 *
 * @beta
 */
export type CampaignFileBriefing = { text: string; picture?: string; voice?: string; objectives?: string[] } | { cinematic: string }

/**
 * A mission as `campaign.json` has it: what `MissionDef` has that is data. `map` is the name of a map file of the game's
 * (`maps/<name>.vgmap.json`), as the editor opens it
 *
 * @beta
 */
export interface CampaignFileMission {
	/** The mission's id, as `MissionDef.id` and the saves name it */
	id: string
	/** The mission's name, shown on the campaign's menu */
	name: string
	/** The map it is played on, by the name of its file: `homestead` for `maps/homestead.vgmap.json` */
	map: string
	/** What it is about, for the campaign's menu */
	description?: string
	/** Its picture on the campaign's menu, by its path in `images/` */
	picture?: string
	/** Its briefing screen's words, picture and voice, as `MissionDef.briefing` shows them */
	briefing?: CampaignFileBriefing
	/** Its loading screen: words, and a picture by its path in `images/` under them. The map's when left out */
	loading?: { text?: string; picture?: string }
	/** What the player is told once it is won: its rating is the code's (`MissionDef.debrief.rating`) */
	debrief?: { text?: string }
	/** The difficulty it is played on, whatever the campaign's: a first mission that teaches, always easy */
	difficulty?: string
}

/**
 * A campaign as its file has it (`campaign.json`, `CAMPAIGN_FILE`): its name, the words of its menu, its difficulties,
 * its chapters and its missions in order
 *
 * @beta
 */
export interface CampaignFile {
	/** The campaign's id, which its scene ids and saved progress are named by */
	id: string
	/** The campaign's name, shown on its menu */
	name: string
	/** Its menu's words and background (CSS), as `CampaignDef.menu` declares them */
	menu?: { title?: string; subtitle?: string; background?: string }
	/** The difficulties its menu offers, by name (`CampaignDef.difficulties`) */
	difficulties?: string[]
	/** Its missions grouped in chapters for the menu, each with a heading and a picture; one list when left out */
	chapters?: CampaignChapter[]
	/** Its missions in play order */
	missions: CampaignFileMission[]
}

/**
 * The name of a campaign's file among the game's files: at the top of the game's folder, or in a folder of it
 *
 * @beta
 */
export const CAMPAIGN_FILE = 'campaign.json'

/** A list of short words: a chapter's missions, a briefing's objectives, the difficulties */
const words = (value: unknown, path: string): string[] => list(value, path).map((each, index) => string(each, `${path}[${index}]`))

/** A briefing: of words, or a cinematic */
const briefing = (value: unknown, path: string): CampaignFileBriefing => {
	if (isObject(value) && 'cinematic' in value) return object({ cinematic: string })(value, path)
	const read = object({ text: optional(text), picture: optional(string), voice: optional(string), objectives: optional(words) })(value, path)
	return { ...read, text: read.text ?? '' }
}

const missionFields = {
	id: string,
	name: string,
	map: string,
	description: optional(text),
	picture: optional(string),
	briefing: optional(briefing),
	loading: optional(object({ text: optional(text), picture: optional(string) })),
	debrief: optional(object({ text: optional(text) })),
	difficulty: optional(string)
}

const chapterFields = { id: string, name: string, picture: optional(string), missions: words }

/**
 * A `campaign.json`, checked: what is not of a campaign dropped, what is wrong thrown (`Invalid`, saying where). Two
 * missions or chapters of one id, or a chapter naming a mission there is not, are wrong
 *
 * @beta
 */
export function readCampaignFile(data: unknown): CampaignFile {
	const read = object({
		id: string,
		name: string,
		menu: optional(object({ title: optional(string), subtitle: optional(string), background: optional(text) })),
		difficulties: optional(words),
		chapters: optional((value, path) => list(value, path).map((each, index) => object(chapterFields)(each, `${path}[${index}]`))),
		missions: (value, path) => list(value, path).map((each, index) => object(missionFields)(each, `${path}[${index}]`))
	})(data, 'campaign')
	const ids = new Set<string>()
	for (const mission of read.missions) {
		if (ids.has(mission.id)) throw new Invalid(`campaign.missions has two missions "${mission.id}"`)
		ids.add(mission.id)
	}
	const chapters = new Set<string>()
	for (const chapter of read.chapters ?? []) {
		if (chapters.has(chapter.id)) throw new Invalid(`campaign.chapters has two chapters "${chapter.id}"`)
		chapters.add(chapter.id)
		const stranger = chapter.missions.find((mission) => !ids.has(mission))
		if (stranger) throw new Invalid(`campaign.chapters "${chapter.id}" names the mission "${stranger}", which the campaign has not got`)
	}
	return read
}

/** A mission's fields in the order its file writes them */
const MISSION_ORDER = ['id', 'name', 'map', 'description', 'picture', 'briefing', 'loading', 'debrief', 'difficulty'] as const

/** An object without its fields left out or empty: what a file writes of it */
const tidy = <T extends object>(value: T): T | undefined => {
	const out = Object.fromEntries(
		Object.entries(value).filter(([, each]) => each !== undefined && each !== '' && !(Array.isArray(each) && !each.length))
	) as T
	return Object.keys(out).length ? out : undefined
}

/**
 * A campaign as its file writes it: its fields and each mission's in order, what is left out or empty not there, a
 * line at the end. Read back by `readCampaignFile` as it was
 *
 * @beta
 */
export function campaignFileText(file: CampaignFile): string {
	const missions = file.missions.map((mission) => {
		const out: Record<string, unknown> = {}
		for (const key of MISSION_ORDER) {
			const value = mission[key]
			// (a briefing, a loading screen or a debrief that says nothing is none)
			const kept = isObject(value) ? tidy(value) : value === '' ? undefined : value
			if (kept !== undefined) out[key] = kept
		}
		return out
	})
	const written = {
		id: file.id,
		name: file.name,
		...(file.menu && tidy(file.menu) && { menu: tidy(file.menu) }),
		...(file.difficulties?.length && { difficulties: file.difficulties }),
		...(file.chapters?.length && {
			chapters: file.chapters.map(({ id, name, picture, missions: listed }) => ({ id, name, ...(picture && { picture }), missions: listed }))
		}),
		missions
	}
	// a short list of words on one line: a chapter's missions, the objectives
	return `${JSON.stringify(written, null, '\t').replace(/\[\n\s+("[^"\n]*"(?:,\n\s+"[^"\n]*")*)\n\s+\]/g, (_, items: string) => `[${items.replace(/,\n\s+/g, ', ')}]`)}\n`
}
