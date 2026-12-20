import { type FxDef, presetFx } from '@v12-engine/client'
import { EFFECT_COLOURS, EFFECT_NAMES } from './effectNames'

/*
 * The effects the game plays by name (`GameView.fx.defs`): the client's ready-made ones the cinematics' spectacle and
 * the maps' life use (`book-two.md` §7, §4 "Detail"), in the Lowmarch's colours. Fire is the Hearth's gold, water the
 * Reach's grey-green and white, dust the salt mud's, rubble whitewashed stone; no explosion (there is no gunpowder in
 * the Lowmarch, D15), and blood only small (`blood-splatter`, never `blood-burst`)
 */
export const effects: Record<string, FxDef> = presetFx([...EFFECT_NAMES], EFFECT_COLOURS)
