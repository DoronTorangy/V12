import { createSignal } from 'solid-js'
import { listMaps, loadMap } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { EditorSceneInfo } from '#editor/editor/options'
import type { ProjectFacts, ProjectMapFacts } from '#editor/editor/project'
import { cinematicEntry } from '#editor/editor/cinematicCatalog'

/**
 * What the overview reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type OverviewHost = Pick<
	EditorClient,
	| 'campaign'
	| 'cinematics'
	| 'file'
	| 'files'
	| 'game'
	| 'mapFiles'
	| 'mapId'
	| 'mayDiscard'
	| 'open'
	| 'options'
	| 'panels'
	| 'project'
	| 'runtime'
	| 'say'
	| 'scenes'
	| 'tabs'
>

/**
 * A map of the game: a file of the project, or one kept in this browser (`stored`, its id there)
 *
 * @beta
 */
export interface OverviewMap extends Partial<Omit<ProjectMapFacts, 'name'>> {
	/** The map's name, as the Project panel lists it */
	name: string
	/** The id of the copy of the map kept in this browser, where there is one */
	stored?: string
}

/**
 * A cinematic of the game (a file of its `cinematics/`)
 *
 * @beta
 */
export interface OverviewCinematic {
	/** The cinematic's id, from its file name */
	id: string
	/** What the cinematic is called */
	name: string
	/** The cinematic's file in the project */
	file: string
}

/**
 * The game's campaign, as the Project panel says it
 *
 * @beta
 */
export interface OverviewCampaign {
	/** The campaign's id */
	id: string
	/** What the campaign is called */
	name: string
	/** The campaign's file in the project */
	file: string
	/** The campaign's missions, each with its id, its name and the map it plays */
	missions: { id: string; name: string; map?: string }[]
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * The game as a whole (E2E plan EDF4): the scenes of its app, its maps, cinematics and campaign, what the project is
 * and what its code imports; each opened where it is made (a tab of the editor, a panel), in the game, or in the code
 * editor. What the Project panel shows, in code: `load` reads what comes from the project, again each time it is called
 *
 * A part of the editor, as it gives it (`editor.overview`)
 *
 * @beta
 */
export class EditorOverview {
	private readonly factsRead = createSignal<ProjectFacts | undefined>(undefined)
	private readonly scenesRead = createSignal<readonly EditorSceneInfo[]>([])
	private readonly mapsRead = createSignal<readonly OverviewMap[]>([])
	private readonly loadedYet = createSignal(false)
	/** The last `load` asked: one that an earlier answers after is not taken */
	private asked = 0

	/** @internal */
	constructor(private readonly host: OverviewHost) {}

	/** What the project is: none until `load`, and without a project. A signal */
	facts(): ProjectFacts | undefined {
		return this.factsRead[0]()
	}

	/** The game's maps, as `load` last read them. A signal */
	maps(): readonly OverviewMap[] {
		return this.mapsRead[0]()
	}

	/** Whether `load` has answered once. A signal */
	loaded(): boolean {
		return this.loadedYet[0]()
	}

	/** Every scene of the app the editor is a scene of, as `load` last read them: none in an editor that is no scene of one. A signal */
	scenes(): readonly EditorSceneInfo[] {
		return this.scenesRead[0]()
	}

	/** The game's cinematics, as the editor has read them */
	cinematics(): OverviewCinematic[] {
		return this.host.cinematics.ids().map((id) => ({
			id,
			name: this.host.cinematics.defs().get(id)?.name ?? id,
			file: `${this.host.project.folder(this.host.game)}/cinematics/${id}.json`
		}))
	}

	/** The game's campaign, as its file says it: none until `load`, or for a game without one */
	campaign(): OverviewCampaign | undefined {
		const file = this.host.campaign.file()
		return (
			file && {
				id: file.id,
				name: file.name,
				file: this.campaignFile(),
				missions: file.missions.map((mission) => ({ id: mission.id, name: mission.name, map: mission.map }))
			}
		)
	}

	/** Reads what comes from the project: what it is, its maps, the campaign. What cannot be read is said */
	async load(): Promise<void> {
		const asked = ++this.asked
		const { project, game, runtime } = this.host
		const has = project.has()
		const [facts, maps, scenes] = await Promise.all([
			has ? project.facts().catch((error: unknown) => void this.host.say(message(error))) : undefined,
			has ? project.mapFacts(game).catch((error: unknown): OverviewMap[] => (this.host.say(message(error)), [])) : [],
			this.host.scenes.list?.().catch((error: unknown): readonly EditorSceneInfo[] => (this.host.say(message(error)), [])) ?? [],
			this.host.campaign.load().catch(() => undefined)
		])
		if (asked !== this.asked) return
		const stored = listMaps(runtime.storage).map((map): OverviewMap => ({
			name: map.name,
			stored: map.id,
			width: map.width,
			depth: map.depth,
			preview: map.preview,
			version: String(map.saved)
		}))
		this.factsRead[1](facts ?? undefined)
		this.scenesRead[1](scenes)
		this.mapsRead[1]([...maps, ...stored])
		this.loadedYet[1](true)
	}

	// ---- opened in the editor, or in the game

	/** Opens a scene in the app: the editor is left, once what is not saved has been asked about. Whether it was */
	async playScene(id: string): Promise<boolean> {
		const goTo = this.host.options.goTo
		if (!goTo || id === this.host.scenes.editor || !this.scenes().some((scene) => scene.id === id)) return false
		if (!(await this.host.mayDiscard())) return false
		goTo(id)
		return true
	}

	/** Opens in the editor what a scene shows (`EditorSceneInfo`): its map in a tab, its cinematic in the Cinematic panel. Whether it shows anything */
	async editScene(id: string): Promise<boolean> {
		const scene = this.scenes().find((each) => each.id === id)
		if (scene?.map !== undefined) return this.openMap(scene.map)
		if (scene?.cinematic !== undefined) return this.openCinematic(scene.cinematic)
		return false
	}

	/**
	 * Opens a map in a tab of its own, by its name in `maps`: the map open now pinned as a tab first, so it is kept as it
	 * is (changes and all). Whether it was opened (it is, already, where it is the map open)
	 */
	async openMap(name: string): Promise<boolean> {
		const map = this.maps().find((each) => each.name === name)
		if (map?.stored === undefined && this.host.file === name) return true
		if (map?.stored !== undefined && this.host.mapId === map.stored) return true
		this.host.tabs.pin()
		try {
			let opened: boolean
			if (map?.stored !== undefined) {
				const loaded = await loadMap(map.stored, this.host.runtime.storage)
				if (!loaded) throw new Error('it could not be read')
				opened = this.host.open(loaded, map.stored)
			} else opened = await this.host.mapFiles.openFile(name)
			if (opened) this.host.tabs.pin()
			return opened
		} catch (error) {
			this.host.say(`The map ${name} could not be opened: ${message(error)}`)
			return false
		}
	}

	/** Opens a cinematic in the Cinematic panel. Whether the game has it */
	openCinematic(id: string): boolean {
		if (!this.host.cinematics.ids().includes(id)) {
			this.host.say(`The game has no cinematic ${id}`)
			return false
		}
		void this.host.panels.reveal('cinematic', cinematicEntry.cinematic(id))
		return true
	}

	/** Opens the Campaign panel */
	openCampaign(): void {
		this.host.panels.open('campaign')
	}

	// ---- in the code editor

	/** Opens a place of the project in the code editor (one of `facts`) */
	openCode(place: { file?: string; line?: number }): Promise<void> {
		return place.file ? this.host.project.openInEditor(place.file, place.line) : Promise.resolve()
	}

	/** Opens where a scene is made in the code editor: where its id is said, else where the project starts its app (`facts().app`, `appScenes` naming none) */
	async openSceneCode(id: string): Promise<void> {
		try {
			await this.host.project.openDefinition(this.host.game, id)
		} catch (error) {
			const app = this.facts()?.app
			if (app) await this.openCode(app)
			else this.host.say(message(error))
		}
	}

	/** Opens a map's file in the code editor */
	openMapCode(name: string): Promise<void> {
		return this.host.project.openInEditor(`${this.host.project.folder(this.host.game)}/maps/${name}.vgmap.json`)
	}

	/** Opens a cinematic's file in the code editor */
	openCinematicCode(id: string): Promise<void> {
		return this.host.project.openInEditor(`${this.host.project.folder(this.host.game)}/cinematics/${id}.json`)
	}

	/** Opens the campaign's file in the code editor: at a mission, by its id */
	async openCampaignCode(mission?: string): Promise<void> {
		const text = mission ? await this.host.files.read(this.host.campaign.path()).catch(() => undefined) : undefined
		const at = mission && text ? text.search(new RegExp(`"id"\\s*:\\s*"${mission.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`)) : -1
		await this.host.project.openInEditor(this.campaignFile(), at >= 0 ? text!.slice(0, at).split('\n').length : undefined)
	}

	private campaignFile(): string {
		return `${this.host.project.folder(this.host.game)}/${this.host.campaign.path()}`
	}
}
