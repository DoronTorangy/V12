import type { AbilityDef, BuffDef, GamePack, Targeting, UnitTypeDef } from '@v12-engine/engine'

/** Everything a hero brings into the rules: who they are, what they can do, and what of it is done in code */
export interface HeroPart extends Pick<GamePack, 'listeners' | 'hooks' | 'systems' | 'components'> {
	unit: UnitTypeDef
	/** What the computer buys for them */
	build: 'attack' | 'magic' | 'sturdy'
	abilities: AbilityDef[]
	buffs: BuffDef[]
	/** Ways of aiming of their own */
	targetings?: Targeting[]
	/** What they set down or call */
	units?: UnitTypeDef[]
	/** Of those, the ones drawn as one of the folk is, by id: a unit's own id is the mode's, its model is not */
	looksAs?: Record<string, string>
}
