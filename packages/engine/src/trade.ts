import { exchanged as exchangedEvent, traded as tradedEvent } from '#engine/engineEvents'
import type { PlayerId } from './entity'
import { engineMessage } from './messages'
import { earn, spend } from './player'
import type { BeforeTrade } from './hooks'
import type { World } from './world'

/*
 * Allies helping each other: a player gives some of what they have to an ally, less what the game's rules take
 * (`RuleSettings.economy.tradeTax`), as the classic allies menu does. A command like any other. And a market: a player
 * trades one resource of theirs for another at a rate (`exchange`, the `exchange` effect, `presetMarket`)
 */

/**
 * Gives `amount` of a resource from one player to an ally (`traded`), both told. Nothing to who is not an ally, more
 * than the giver has, or a resource the game does not have; and as the `beforeTrade` hook says: how much arrives, or not
 *
 * @beta
 */
export function give(world: World, from: PlayerId, to: PlayerId, resource: string, amount: number): void {
	if (from === to || !world.players.has(to) || !world.registry.resource(resource)) return
	const receiver = world.player(to)
	if (receiver.neutral || !world.areAllies(from, to)) return world.message(from, engineMessage('notAnAlly'))
	const sent = Math.floor(amount)
	if (sent <= 0) return
	const purse = world.player(from).resources
	if ((purse[resource] ?? 0) < sent) return world.message(from, engineMessage('notEnough', { resource }))
	// the game's say: how much arrives, or none of it
	const trade = { from, to, resource, sent, received: Math.floor(sent * (1 - (world.settings.economy.tradeTax ?? 0))), cancelled: false } as BeforeTrade
	if (world.hooks.has('beforeTrade')) world.hooks.run('beforeTrade', trade)
	if (trade.cancelled) return world.message(from, trade.reason ?? engineMessage('cannotDoThat'))
	const received = Math.max(Math.floor(trade.received), 0)
	purse[resource] = (purse[resource] ?? 0) - sent
	earn(receiver.resources, resource, received)
	world.events.emit(tradedEvent, { from, to, resource, sent, received })
	world.message(from, engineMessage('sent', { amount: sent, resource, player: receiver.name }), 'info')
	world.message(to, engineMessage('received', { amount: received, resource, player: world.player(from).name }), 'info')
}

/**
 * Shares with an ally, or no longer: control of the player's units (`shareControl`), and what the player's team sees
 * (`shareVision`, when the ally is of another team: a team sees as one already). Nothing for who is not an ally
 *
 * @beta
 */
export function shareWith(world: World, player: PlayerId, ally: PlayerId, what: { vision?: boolean; control?: boolean }): void {
	if (player === ally || !world.players.has(ally)) return
	if (world.player(ally).neutral || !world.areAllies(player, ally)) return world.message(player, engineMessage('notAnAlly'))
	const sameTeam = world.player(player).team === world.player(ally).team
	world.sides.share(player, ally, { control: what.control, vision: sameTeam ? undefined : what.vision })
}

/**
 * Trades `amount` of one resource of a player's (`sold`) for another (`bought`) at a rate: `rate` of it for each one
 * sold, rounded down (`exchanged`), the player told. What the `exchange` effect does (a marketplace's ability,
 * `presetMarket`), for a game's own rules. Nothing of a resource the game does not have, of one for itself, or more
 * than the player has. Gives back how much came
 *
 * @beta
 */
export function exchange(world: World, player: PlayerId, sold: string, bought: string, amount: number, rate: number): number {
	if (sold === bought || !world.players.has(player) || !world.registry.resource(sold) || !world.registry.resource(bought)) return 0
	const sent = Math.floor(amount)
	if (sent <= 0 || !(rate > 0)) return 0
	const purse = world.player(player).resources
	if ((purse[sold] ?? 0) < sent) {
		world.message(player, engineMessage('notEnough', { resource: sold }))
		return 0
	}
	// a hair over, so that a rate written as a decimal (100 at 0.29) comes to what it says and not one under
	const received = Math.floor(sent * rate + 1e-9)
	// what was sold counts as spent, as the score has it
	spend(world, player, { [sold]: sent }, 'trade', bought)
	earn(purse, bought, received)
	world.events.emit(exchangedEvent, { player, sold, sent, bought, received })
	world.message(player, engineMessage('exchanged', { amount: sent, resource: sold, received, for: bought }), 'info')
	return received
}
