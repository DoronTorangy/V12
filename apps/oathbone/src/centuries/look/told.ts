/** What every part of the interface asks of the match: who plays what, and who is at this screen */
import type { HudClient } from '@v12-engine/client'
import { HEROES } from '../heroes/index'
import type { MatchTold } from '../report'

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
