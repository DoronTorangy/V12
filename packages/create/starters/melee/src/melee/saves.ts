import type { SaveRules } from '@v12-engine/engine'

/*
 * How melee's saves outlive its patches (`Rules.saves`): the version of what it keeps in a save, and the step
 * from each version to the next, for a save made before a patch that changed what a save holds. Declared, a save made
 * before a change of the rules loads all the same (without it, only a save of the very same rules does).
 */

export const meleeSaves: SaveRules = {
	version: 1,
	migrate: {}
}
