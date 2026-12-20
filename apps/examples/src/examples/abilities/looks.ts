/**
 * The abilities examples on the client's side: how their casters, targets and abilities look, and each example's card
 * (a button casting each of its family's abilities). Each family's looks are its own file (`./damageLooks.ts`…)
 */
import type { CategoryLooks, ExampleLook } from '../../shell/look'
import type { AbilityLook, GameView, UnitLook } from '@v12-engine/client'
import { areasLooks } from './areasLooks'
import { buffsLooks } from './buffsLooks'
import { changingLooks } from './changingLooks'
import { controlLooks } from './controlLooks'
import { damageLooks } from './damageLooks'
import { withLooks } from './lookKit'
import { missilesLooks } from './missilesLooks'
import { movesLooks } from './movesLooks'
import { recastsLooks } from './recastsLooks'
import { resourcesLooks } from './resourcesLooks'
import { summonsLooks } from './summonsLooks'
import { triggersLooks } from './triggersLooks'
import { visionLooks } from './visionLooks'

/** A family's looks: its units' and abilities', and its example's card */
export interface FamilyLooks {
	units: Record<string, UnitLook>
	abilities: Record<string, AbilityLook>
	examples: Record<string, ExampleLook>
}

const all: FamilyLooks[] = [
	damageLooks,
	missilesLooks,
	areasLooks,
	controlLooks,
	buffsLooks,
	movesLooks,
	summonsLooks,
	triggersLooks,
	recastsLooks,
	resourcesLooks,
	visionLooks,
	changingLooks
]

export const category: CategoryLooks = {
	looks: Object.assign({}, ...all.map((each) => each.examples)),
	view: (view: GameView<any>) =>
		withLooks(view, Object.assign({}, ...all.map((each) => each.units)), Object.assign({}, ...all.map((each) => each.abilities)))
}
