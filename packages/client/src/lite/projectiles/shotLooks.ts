/**
 * What a unit shoots with one of its attacks, with no Babylon behind it: the client's `attackLooks.ts` as far as a
 * shot goes (`shotWhileBuffed`, `attackShotOf`, `shotEffect`: that file imports the client's `Animator`, which
 * imports Babylon's groups). Held to the client's by a test.
 */
import type { FxDef, FxParams } from '#client/client/fx/types'
import type { ShotDef, ShotFx, UnitLook } from '#client/client/looks'
import { attackLookOf } from '../units/attackLooks'

/** A shot's look as it is now: its own, with what a buff the shooter carries changes laid over it (`ShotDef.whileBuff`) */
export function shotWhileBuffed(shot: ShotDef | undefined, buffs: readonly string[] = []): ShotDef | undefined {
	if (!shot?.whileBuff || !buffs.length) return shot
	const changes = Object.entries(shot.whileBuff).find(([buff]) => buffs.includes(buff))?.[1]
	return changes ? { ...shot, ...changes } : shot
}

/** What a unit shoots with one of its attacks: its attack's shot over its own field by field, each as a buff it carries changes it */
export function attackShotOf(visual: Pick<UnitLook, 'attacks' | 'shot'>, weapon = 0, buffs: readonly string[] = []): ShotDef | undefined {
	const look = attackLookOf(visual, weapon, buffs)
	const own = shotWhileBuffed(visual.shot, buffs)
	if (!look?.shot) return own
	return shotWhileBuffed(own ? { ...own, ...look.shot, whileBuff: look.shot.whileBuff ?? own.whileBuff } : look.shot, buffs)
}

/** An effect of a look in one shape (`ShotFx`): what plays, its knobs, how big */
export const shotEffect = (effect: ShotFx): { fx: string | FxDef; params?: FxParams; scale?: number } =>
	typeof effect === 'object' && 'fx' in effect ? effect : { fx: effect }

/** The model files a unit's shots are drawn with, whichever attack sends them and whatever it carries (`ShotDef.model`) */
export function shotModelsOf(visual: Pick<UnitLook, 'attacks' | 'shot'> | undefined): string[] {
	const shots = [visual?.shot, ...(visual?.attacks ?? []).map((attack) => attack.shot)]
	return shots
		.flatMap((shot) => [shot?.model, ...Object.values(shot?.whileBuff ?? {}).map((changes) => changes.model)])
		.filter((src) => src !== undefined)
}
