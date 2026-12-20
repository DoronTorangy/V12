import type { System } from '@v12-engine/engine'

/**
 * The system `{{id}}` ({{comment}}): list it in the rules (`systems: [{{const}}System]`). The phases run in order each
 * tick: `commands`, `decide`, `move`, `resolve`, `cleanup`. What it keeps between ticks goes through `save` and `restore`,
 * so a loaded game goes on. See docs: How do I add a system?
 */
export const {{const}}System: System = {
	name: '{{id}}',
	phase: 'resolve',
	// every so many seconds: leave it out to run every tick
	every: 20,
	update(_world) {
		// what it does to the world
	}
}
