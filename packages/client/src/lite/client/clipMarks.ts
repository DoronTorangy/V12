/**
 * What a mark of a clip does on a unit as the units' view reaches it (`UnitsOptions.onMark`): the client's `playMark`
 * (`client/render/unitMarks.ts`) on the lite client's parts. Those listening to the unit's marks (`kit.onMark`) are told
 * first; then the game's look has its say (`UnitLook.onMark`: `true` says it is done with); then
 * - `hit` sounds the blow of the swing that claimed it (`UnitsOptions.claimBlow`, the audio's `claimBlow`), once, on the
 *   screen's blow rather than the simulation's clock
 * - `foot` sounds the type's footstep (`EntitySounds.foot`)
 * - `fx:<name>` plays the game's effect of that name on the unit, `sound:<name>` a sound of the game's at it
 * - any other name is the look's alone
 */
import type { EntityView } from '#client/client/GameState'
import type { UnitLook } from '#client/client/looks'

/** How loud a footstep is, under a blow: there are many (the client's `FOOT_VOLUME`) */
const FOOT_VOLUME = 0.35
/** How loud the blow of a swing is, as the simulation's timing of it was heard (the client's `BLOW_VOLUME`) */
const BLOW_VOLUME = 0.6

/** What a mark is played with: the lite client's */
export interface ClipMarkHost {
	/** Who is told the marks of an entity's clips (`kit.onMark`), by its id */
	readonly listeners: ReadonlyMap<number, ReadonlySet<(mark: string, clip: string) => void>>
	entity(id: number): EntityView | undefined
	/** The look an entity is drawn with, for its own say of its marks */
	lookOf(entity: EntityView): Pick<UnitLook, 'onMark'> | undefined
	/** The audio's: whether the blow is the mark's to sound (once), what it and a footstep sound like, and a sound played */
	audio?: {
		takeBlow(id: number): boolean
		blowOf(entity: EntityView): string | undefined
		soundsOf(entity: EntityView): { foot?: string }
		sounds: { play(name: string | undefined, at?: { x: number; z: number }, volume?: number): unknown }
		/** A blow as the game mixes it (`SoundSet.mixFor`) */
		playFrom?(kind: 'hit', sound: string, source: EntityView, at: { x: number; z: number }, volume: number): unknown
	}
	/** The world's effects: one played on the unit */
	fx?: { play(name: string, options: { on: number }): unknown }
}

export function playClipMark(host: ClipMarkHost, id: number, name: string, clip: string): void {
	host.listeners.get(id)?.forEach((each) => each(name, clip))
	const entity = host.entity(id)
	if (!entity) return
	if (host.lookOf(entity)?.onMark?.(entity, { name, clip }) === true) return
	const { audio } = host
	if (name === 'hit') {
		if (!audio?.takeBlow(id)) return
		const blow = audio.blowOf(entity)
		if (blow && audio.playFrom) audio.playFrom('hit', blow, entity, entity.pos, BLOW_VOLUME)
		else if (blow) audio.sounds.play(blow, entity.pos, BLOW_VOLUME)
	} else if (name === 'foot') {
		const foot = audio?.soundsOf(entity).foot
		if (foot) audio!.sounds.play(foot, entity.pos, FOOT_VOLUME)
	} else if (name.startsWith('fx:')) host.fx?.play(name.slice(3), { on: id })
	else if (name.startsWith('sound:')) audio?.sounds.play(name.slice(6), entity.pos)
}
