/**
 * What has become of a player's people, said once for all of them: every unit there is, and every one that comes after, stands in that state
 * (a second model of it, `states.ts`; who has none for it looks as always). It is a look alone: nothing in the rules goes by it.
 *
 *     setState(world, 2, 'corrupted')                       // the Coldforge after the demons' gift
 *     setState(world, 2, undefined)                         // … as they were
 *     world.spawn('cinderhart', { at, owner: 2, look: 'laststand' })  // one alone, whatever is said of the others
 *     acting('cinderhart', { state: 'laststand' })          // in a film
 */
import { type Component, defineComponent, type Entity, type GamePack, type PlayerId, type World } from '@v12-engine/engine'

/** The states the art knows, beside how they are most of the time: `scarred` is the Mothveil after their village burnt, `refugee` is the townsfolk's alone */
export type FolkState = 'unburied' | 'corrupted' | 'scarred' | 'laststand' | 'refugee'

export const playerStates: Component<Record<PlayerId, FolkState>> = defineComponent<Record<PlayerId, FolkState>>({
	id: 'folk.playerStates',
	default: () => ({}),
	onSpawn: (one, world) => {
		const state = world.state(playerStates)[one.owner]
		if (state && one.isUnit) one.look ??= state
	}
})

/** From now on a player's units stand in a state, those there are and those to come; `undefined`: as they are most of the time */
export function setState(world: World, player: PlayerId, state: FolkState | undefined): void {
	const all = world.state(playerStates)
	const was = all[player]
	if (state) all[player] = state
	else delete all[player]
	// (who was given a look of its own keeps it)
	const follows = (one: Entity) => one.owner === player && one.isUnit && one.look === was
	for (const one of world.units.values()) if (follows(one)) one.look = state
}

/** The state a player's units stand in, where one was said */
export const stateOf = (world: World, player: PlayerId): FolkState | undefined => world.state(playerStates)[player]

export const playerStatesPack = (): GamePack => ({ id: 'folk.playerStates', components: [playerStates] })
