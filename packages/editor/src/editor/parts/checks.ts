import { type GameMap, type MapDoodad, type MapProblem, missionRulesOf } from '@v12-engine/engine'
import type { GameView } from '@v12-engine/client'
import type { ModelFacts } from '@v12-engine/client'
import { checkLooks } from '@v12-engine/client/common'
import { BUDGET } from '#editor/editor/assets/panel'
import type { EditorClient } from '#editor/editor/EditorClient'
import { CinematicCatalog } from '#editor/editor/cinematicCatalog'
import { prefabFileProblems } from '#editor/editor/map/prefabs'

/** What the project's models are by size, for a check of the heavy ones: a model's path in `models/`, and its size in bytes */
export interface ModelSize {
	src: string
	size: number
}

/** The rule of the problem that a heavy model of the map has no lighter levels: what silences it for a map or a game */
export const HEAVY_MODEL_RULE = 'heavy-model'

/**
 * The doodads of a map whose model is over the size budget (`BUDGET.bytes`) and has no lighter levels beside it
 * (`<model>.lod1.glb`): drawn at full size at any distance, as many as the map has. One problem for each model, at its
 * first doodad, saying how many stand
 */
export function heavyModelProblems(doodads: readonly MapDoodad[], models: readonly ModelSize[]): MapProblem[] {
	const sizes = new Map(models.map((model) => [model.src, model.size]))
	const levelled = new Set(models.map((model) => model.src))
	const problems: MapProblem[] = []
	const first = new Map<string, { doodad: MapDoodad; count: number }>()
	for (const doodad of doodads) {
		const size = sizes.get(doodad.model)
		if (size === undefined || size <= BUDGET.bytes) continue
		if (levelled.has(doodad.model.replace(/\.glb$/i, '.lod1.glb'))) continue
		const seen = first.get(doodad.model)
		if (seen) seen.count++
		else first.set(doodad.model, { doodad, count: 1 })
	}
	for (const [src, { doodad, count }] of first) {
		const megabytes = ((sizes.get(src) ?? 0) / (1024 * 1024)).toFixed(1)
		problems.push({
			message: `${src} is ${megabytes} MB and has no lighter levels, so ${count === 1 ? 'its' : `all ${count} of its`} doodad${count === 1 ? ' is' : 's are'} drawn in full from any distance: make them in Assets (Make lighter levels)`,
			at: doodad,
			rule: HEAVY_MODEL_RULE,
			about: { doodad: doodad.id }
		})
	}
	return problems
}

/** The rule of the problem that a look names a clip, a part or a node its model does not have: what silences it for a map or a game */
export const LOOK_MODEL_RULE = 'look-model'

/**
 * The shared models' facts (their clips and named parts), as the project listed them, by their path under `models/`
 * (what `checkLooks` takes)
 */
export function modelFactsOfAssets(models: readonly { path: string; animations?: string[]; parts?: string[] }[]): Record<string, ModelFacts> {
	const facts: Record<string, ModelFacts> = {}
	for (const model of models)
		if (model.animations || model.parts)
			facts[model.path.slice('models/'.length)] = { animations: model.animations ?? [], ...(model.parts && { parts: model.parts }) }
	return facts
}

/**
 * What the game's looks name that their models do not have (`checkLooks`), as the problems of a map are: one for each,
 * silenced by `look-model`
 */
export function lookModelProblems(view: Parameters<typeof checkLooks>[0], facts: Record<string, ModelFacts>): MapProblem[] {
	return checkLooks(view, facts).map((problem) => ({ message: problem.message, rule: LOOK_MODEL_RULE }))
}

/**
 * What the checks part reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type ChecksHost = Pick<
	EditorClient,
	| 'project'
	| 'changed'
	| 'changes'
	| 'doc'
	| 'files'
	| 'lanes'
	| 'framing'
	| 'map'
	| 'options'
	| 'pack'
	| 'panels'
	| 'prefabFiles'
	| 'registry'
	| 'selection'
	| 'view'
>

/**
 * What is wrong with the map: the checks of the engine and the game, and the files it names that are not there.
 *
 * A part of the editor, as it gives it (`editor.checks`)
 *
 * @beta
 */
export class EditorChecks {
	/** What is wrong with the map, as it was when it was last checked */
	checked?: { version: number; at: number; problems: MapProblem[] }
	/** Every model there is a file of, the game's and the shared ones: known while developing */
	private knownModels?: Set<string>
	/** What the shared models hold (clips, parts), for the game's looks to be checked against */
	private modelFacts: Record<string, ModelFacts> = {}
	/** The models' sizes, to say which are heavy and have no lighter levels */
	private modelSizes: ModelSize[] = []
	/** The sounds and the music there are files of, by name (`sounds/…` without its ending), once the project said */
	private knownSounds?: Set<string>

	/** The game's cinematics, read and kept for what is checked of them */
	readonly cinematics: CinematicCatalog

	constructor(private readonly host: ChecksHost) {
		this.cinematics = new CinematicCatalog(host, () => {
			this.checked = undefined
			host.changes.mark('status', 'files')
		})
	}

	/** Disposes of the cinematics read for the checks */
	dispose(): void {
		this.cinematics.dispose()
	}

	/** As the editor opens: what models and sounds there are files of, to say which the map names and are not there */
	start(): void {
		const { options } = this.host
		this.cinematics.start()
		// what models there are, to say which doodads have none
		if (this.host.project.has())
			void this.host.project.listAssets(options.view.files?.assets).then(
				({ own, shared }) => {
					const models = [...own, ...shared].filter((asset) => asset.kind === 'model')
					this.knownModels = new Set(models.map((asset) => asset.path.slice('models/'.length)))
					this.modelFacts = modelFactsOfAssets(models)
					this.modelSizes = models.map((asset) => ({ src: asset.path.slice('models/'.length), size: asset.size }))
					// a sound is named by its path under sounds/, with its ending or without
					this.knownSounds = new Set(
						[...own, ...shared]
							.filter((asset) => asset.kind === 'sound' || asset.kind === 'music')
							.flatMap((asset) => {
								const name = asset.path.replace(/^sounds\//, '')
								return [name, name.replace(/\.[^./]+$/, '')]
							})
					)
					this.checked = undefined
				},
				() => undefined
			)
	}

	/** The problems found in the open map, worked out again when the map changed, at most twice a second */
	get problems(): MapProblem[] {
		const { version } = this.host.doc
		const now = performance.now()
		const checked = this.checked
		if (checked && (checked.version === version || now - checked.at < 500)) return checked.problems
		const problems = this.host.doc.info.problems()
		// the files the map names, which the client knows of and the engine does not: as the engine's are, silenced by rule
		const files: MapProblem[] = []
		const known = this.knownModels
		if (known) {
			for (const doodad of this.host.map.doodads) {
				if (!known.has(doodad.model) && !this.host.pack[`models/${doodad.model}`])
					files.push({ message: `There is no model ${doodad.model}`, at: doodad, rule: 'missing-file', about: { doodad: doodad.id } })
			}
			files.push(...heavyModelProblems(this.host.map.doodads, this.modelSizes))
		}
		// the game's looks: a clip, a part or a node that its model does not have
		files.push(...lookModelProblems(this.host.options.view, this.modelFacts))
		const sounds = this.knownSounds
		if (sounds) {
			const heard = (name: string) => sounds.has(name) || !!this.host.pack[`sounds/${name}`]
			for (const emitter of this.host.map.environment?.sounds ?? [])
				if (!heard(emitter.sound)) files.push({ message: `There is no sound ${emitter.sound}`, at: emitter, rule: 'missing-file' })
			for (const track of this.host.map.environment?.music ?? [])
				if (!heard(`music/${track}`) && !heard(track)) files.push({ message: `There is no music ${track}`, rule: 'missing-file' })
		}
		// the game's cinematics: the names they use that the map has not (a unit renamed), files that do not read
		files.push(...this.cinematics.problems())
		// the rules' cinematics: one neither the view defines nor there is a file of
		files.push(...ruleCinematicProblems(this.host.map, this.host.options.view, this.cinematics.ids()))
		// the prefabs' instances: behind their prefab, a prefab with no file, parts gone
		files.push(...this.host.doc.prefabs.prefabProblems(this.host.prefabFiles))
		// the prefabs' files: one that holds itself, a variant of one there is no file of, a prefab inside another that has none
		files.push(...prefabFileProblems(this.host.prefabFiles))
		const silenced = new Set([...(this.host.registry.module?.editor?.silence ?? []), ...(this.host.map.silence ?? [])])
		problems.push(...files.filter((problem) => !silenced.has(problem.rule!)))
		this.checked = { version, at: now, problems }
		// once more when it has settled, if this was before it had
		if (checked?.version !== version) setTimeout(() => this.host.changes.mark('status'), 520)
		return problems
	}

	/**
	 * Shows what a problem is about: selects it (an object, a camp, a region, a point, a path, a doodad) and looks at
	 * it; a player's is looked at, where they start
	 */
	showProblem(problem: MapProblem): void {
		// one of a panel's (a clip of a cinematic): the panel opened at it
		if (problem.reveal) void this.host.panels.reveal(problem.reveal.panel, problem.reveal.entry)
		const about = problem.about
		if (about && !('player' in about)) this.host.selection.showTarget(about, false)
		if (problem.at) this.host.framing.focusOn(problem.at)
	}

	/** Silences a rule of the checks for this map (`GameMap.silence`), or speaks it again: a step of the history */
	silence(rule: string, silenced = true): void {
		const now = new Set(this.host.map.silence ?? [])
		if (silenced) now.add(rule)
		else now.delete(rule)
		this.host.doc.info.setMapInfo({ silence: [...now].sort() }, silenced ? `Silence ${rule}` : `Check ${rule} again`)
		this.checked = undefined
		this.host.changed()
	}
}

/** The rules of the map that play a cinematic the game has not: not among the view's (`GameView.cinematics.defs`), no file of it */
function ruleCinematicProblems(map: GameMap, view: GameView, files: readonly string[]): MapProblem[] {
	const known = new Set([...Object.keys(view.cinematics?.defs ?? {}), ...files])
	const problems: MapProblem[] = []
	for (const rule of missionRulesOf(map))
		for (const action of rule.do)
			if ('cinematic' in action && !known.has(action.cinematic.id))
				problems.push({
					message: `The rule "${rule.id}" plays a cinematic "${action.cinematic.id}" the game has not`,
					error: true,
					rule: 'rule-name',
					reveal: { panel: 'rules', entry: rule.id }
				})
	return problems
}
