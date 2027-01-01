import type { AbilityDef, BuffDef, GamePack, UnitTypeDef } from '@v12-engine/engine'

/** Everything a hero brings into the rules: who they are, what they can do, and what of it is done in code */
export interface HeroPart extends Pick<GamePack, 'listeners' | 'hooks' | 'systems' | 'components'> {
	unit: UnitTypeDef
	abilities: AbilityDef[]
	buffs: BuffDef[]
	/** What they set down or call */
	units?: UnitTypeDef[]
}
