/**
 * Buildings going up, and being upgraded, with no Babylon: the client's `UnitConstruction`
 * (`render/unitConstruction.ts`) where it is rules. The look a type declares (`ConstructionLook`), how far it is
 * (its construction's progress, or its upgrade's where the look has one for that), the stage it is at, the model of
 * that stage, which of its model's nodes its stages have shown and hidden by now, and whether it needs a skeleton of
 * its own meanwhile (a clip scrubbed along with its progress, nodes shown by stage: a baked copy has neither).
 *
 * How it comes up is the placement's and the shader's (`UnitsView.goUp`): grown from a fifth of its height, risen out
 * of the ground by its own, faded in (dithered), revealed from the ground up behind a glowing edge, or as it will stand.
 * TODO(effects): what a stage plays as it begins, what plays while builders work, as it is done and as it is called
 * off (`fx`, `sound`, `working`, `done`): told to whoever listens (`UnitsOptions.onStage`), not played here.
 */
import type { EntityView } from '#client/client/GameState'
import type { ConstructionLook, ModelDef } from '#client/client/looks'

/** The stage of a building going up at its progress (`ConstructionLook.stages`): the last that has begun, -1 before the first */
export function stageAt(look: Pick<ConstructionLook, 'stages'>, progress: number): number {
	let at = -1
	;(look.stages ?? []).forEach((stage, i) => {
		if (stage.at <= progress + 1e-6) at = i
	})
	return at
}

/** What it looks like going up now: its look, how far it is, whether it is an upgrade */
export interface Rising {
	look: Omit<ConstructionLook, 'upgrade'>
	progress: number
	upgrade: boolean
}

/** What it looks like going up now: its construction, or its upgrade; nothing when it is neither, or its look says nothing */
export function risingOf(entity: Pick<EntityView, 'construction' | 'upgrade'>, declared: ConstructionLook | undefined): Rising | undefined {
	if (!declared) return undefined
	const building = entity.construction
	const upgrade = entity.upgrade?.progress
	if (building !== undefined) return { look: declared, progress: building, upgrade: false }
	if (upgrade !== undefined && declared.upgrade) return { look: declared.upgrade, progress: upgrade, upgrade: true }
	return undefined
}

/** Whether it has a skeleton of its own as it goes up: a clip scrubbed, its nodes shown by stage */
export function risesPosed(rising: Rising | undefined): boolean {
	if (!rising) return false
	const { look } = rising
	return !!look.clip || !!look.stages?.some((stage) => stage.show?.length || stage.hide?.length)
}

/**
 * The nodes of a model as the stages reached left them, by name: shown, or hidden; what a later stage shows is
 * hidden until then. A node not named is as its file has it
 */
export function stageNodes(look: Pick<ConstructionLook, 'stages'>, stage: number): Map<string, boolean> {
	const shown = new Map<string, boolean>()
	const stages = look.stages ?? []
	for (let i = 0; i <= stage; i++) {
		for (const name of stages[i].hide ?? []) shown.set(name, false)
		for (const name of stages[i].show ?? []) shown.set(name, true)
	}
	for (const later of stages.slice(stage + 1)) for (const name of later.show ?? []) if (!shown.has(name)) shown.set(name, false)
	return shown
}

/** The frame of a clip a building going up is held at: along with its progress, never its very end (which a loop would wrap) */
export const scrubbedFrame = (from: number, to: number, progress: number): number => from + (to - from) * Math.min(progress, 0.999)

/** The models of stages named by a path: one for every path and size, so that a unit drawn anew finds it the same */
export class StageModels {
	private readonly made = new Map<string, ModelDef>()

	/** The model of the stage it is at, where that stage names one: nothing for the type's own */
	modelOf(rising: Rising | undefined, own: ModelDef | undefined): ModelDef | undefined {
		if (!rising?.look.stages) return undefined
		const at = stageAt(rising.look, rising.progress)
		const named = at < 0 ? undefined : rising.look.stages[at].model
		if (!named) return undefined
		if (typeof named !== 'string') return named
		const key = `${named}@${own?.scale ?? 1}`
		let made = this.made.get(key)
		if (!made) this.made.set(key, (made = { src: named, scale: own?.scale ?? 1, turn: own?.turn }))
		return made
	}
}

/** Its going up as it was last drawn: the stage it was at, the clip held, how tall it stands */
export interface RisingState {
	stage: number
	upgrade: boolean
	/** How tall what it is drawn with stands, measured once: what it rises by and is revealed over */
	tall?: number
}
