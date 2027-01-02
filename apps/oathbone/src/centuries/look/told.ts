/** What every part of the interface asks of the match: who plays what, and who is at this screen */
import type { HudClient } from '@v12-engine/client'
import type { Striker } from '../deaths'
import { HEROES } from '../heroes/index'
import { type Side, SIDES } from '../numbers'
import type { HeroTold, MatchTold } from '../report'

declare module '@v12-engine/client' {
	interface HudModelSlots {
		match: MatchTold | undefined
	}
}

export type Part = { client: HudClient }
export const face = (hero: string) => `/images/folk/${hero}.webp`
export const nameOf = (hero: string) => HEROES.find(({ unit }) => unit.id === hero)?.unit.name ?? hero
export const told = (client: HudClient) => client.ui.slot('match')
export const mine = (client: HudClient) => told(client)?.heroes.find(({ player }) => player === client.session.playerId)
export const sideOfPlayer = (player: number): Side =>
	(SIDES.sworn.seats as readonly number[]).includes(player) || player === SIDES.sworn.keeper ? 'sworn' : 'forsworn'
export const other = (side: Side): Side => (side === 'sworn' ? 'forsworn' : 'sworn')

/** One of a player, whatever else the match says of them: a stable thing to make a row of */
export const heroAt = (client: HudClient, player: number): HeroTold | undefined => told(client)?.heroes.find((hero) => hero.player === player)

export const isHero = (client: HudClient, one: Striker) =>
	!!told(client)?.heroes.some(({ hero, player }) => hero === one.type && player === one.player)
export const nameIn = (client: HudClient, type: string) => {
	const { registry } = client.session
	return registry.units.has(type) ? registry.unit(type).name : nameOf(type)
}

/** Minutes and seconds */
export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
export const ROADS: Record<string, string> = { salt: 'Salt Road', gallows: 'Gallows Road', ash: 'Ash Road' }
export const BONE_NAMES = { salt: 'Salt Bone', ember: 'Ember Bone', storm: 'Storm Bone', dusk: 'Dusk Bone' }
