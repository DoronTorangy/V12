import { pauseAsked as pauseAskedEvent, playerSurrendered } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import { type BeforePause, type BeforeSurrender, type Uncancelled } from './hooks'
import { engineMessage } from './messages'
import { defeat } from './systems/victory'
import type { World } from './world'

/*
 * Giving up, and asking for a pause (S53). Giving up is the defeat there already is, reached another way: the player
 * is out, told so, and the others are told who gave up. A pause is asked of whoever runs the world (a server: its host
 * stops stepping it), as the world cannot stop itself and still hear that it is to go on; how many each player has
 * used is kept in the world, so in a save, and the game's hooks decide (`beforeSurrender`, `beforePause`).
 */

/** How many pauses each player has used, by player */
export const pauses = defineComponent<{ used: Record<number, number> }>({ id: 'core.pauses', default: () => ({ used: {} }) })

/**
 * How many pauses a player has left (`RuleSettings.talk.pauses.each`, less what they used)
 *
 * @beta
 */
export function pausesLeft(world: World, player: PlayerId): number {
	return Math.max(0, world.settings.talk.pauses.each - (world.state(pauses).used[player] ?? 0))
}

/** Whether a player may give up or pause: one in the game, not out of it, in a game not over */
function playing(world: World, player: PlayerId): boolean {
	const who = world.player(player)
	return !who.neutral && !who.creeps && !who.defeated && world.winner === null
}

/**
 * A player gives up: out of the game as if beaten, once the game's `beforeSurrender` lets them. The rest of their
 * side plays on; a side with nobody left loses, as the game's own way to win says (`lastTeamStanding` counts one who
 * gave up as one who was in the game)
 *
 * @beta
 */
export function surrender(world: World, player: PlayerId): void {
	if (!playing(world, player)) return
	const asked: Uncancelled<BeforeSurrender> = { player, cancelled: false }
	if (world.hooks.has('beforeSurrender')) world.hooks.run('beforeSurrender', asked)
	if (asked.cancelled) return world.message(player, asked.reason ?? engineMessage('cannotDoThat'))
	const who = world.player(player)
	// in the game, for the rule of the last side standing: one who never had a building is counted too
	who.established = true
	world.events.emit(playerSurrendered, { player })
	defeat(world, player)
	for (const other of world.players.values()) {
		if (other.id !== player && !other.neutral) world.message(other.id, engineMessage('surrendered', { player: who.name }), 'info')
	}
}

/**
 * A player asks for the game to be paused: one of their pauses (`RuleSettings.talk.pauses.each`), for at most
 * `RuleSettings.talk.pauses.seconds`, once the game's `beforePause` lets them. Whoever runs the world pauses it on the event
 * (`pauseAsked`): a server does; a game played in the page pauses with its menu instead
 *
 * @internal
 */
export function askPause(world: World, player: PlayerId): void {
	if (!playing(world, player)) return
	const left = pausesLeft(world, player)
	if (left <= 0) return world.message(player, engineMessage('noPausesLeft'))
	const asked: Uncancelled<BeforePause> = { player, left, seconds: world.settings.talk.pauses.seconds, cancelled: false }
	if (world.hooks.has('beforePause')) world.hooks.run('beforePause', asked)
	if (asked.cancelled) return world.message(player, asked.reason ?? engineMessage('cannotDoThat'))
	const { used } = world.state(pauses)
	world.setState(pauses, { used: { ...used, [player]: (used[player] ?? 0) + 1 } })
	world.events.emit(pauseAskedEvent, { player, seconds: Math.max(0, asked.seconds), left: left - 1 })
}
