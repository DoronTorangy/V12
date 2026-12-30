/**
 * A mission that hears nothing of the others'. What a mission says with `mission.on` and `mission.before` is heard in every world of the game,
 * on all maps; through this it is heard only in worlds that this mission was started on:
 *
 *     export const harbor = rules.mission('harbor', (everywhere) => {
 *     	const mission = onItsMap(everywhere)
 *     	mission.before('beforeDamage', (world, blow) => { … })   // only on its own map, also in a game that was loaded
 */
import type { Mission, World } from '@v12-engine/engine'

type Handler = (world: World, event: never) => void

export function onItsMap(mission: Mission): Mission {
	const here = mission.component<boolean>({ id: 'here', default: () => false })
	mission.onStart((world) => void world.setState(here, true))
	const only =
		(run: Handler): Handler =>
		(world, event) => {
			if (world.state(here)) run(world, event)
		}
	const heard = (way: 'on' | 'before' | 'after') => (what: never, run: Handler, options?: never) => {
		;(mission[way] as (what: never, run: Handler, options?: never) => Mission)(what, only(run), options)
		return own
	}
	const own: Mission = { ...mission, on: heard('on'), before: heard('before'), after: heard('after') } as Mission
	return own
}
