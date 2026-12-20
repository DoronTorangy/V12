import { defineComponent, presetScore, type ScoreSettings, type World } from '@v12-engine/engine'
import { ledger } from './systems/ledger'

/*
 * How a mission went, in stars (`campaign.md`, each mission's _Debrief_: "Rating: three stars with…"): each mission
 * works its stars out as it is won (`rate`) from what it kept of the play, and the game's score carries them to the
 * debrief as a stat no screen shows (`warden.stars`), which the campaign's ratings read (`starsOf`)
 */

/** The stars the mission earned, once it is won (0 before) */
export const stars = defineComponent<number>({ id: 'warden.stars', default: () => 0 })

/** Gives the mission its stars: three with everything the design asks, two with most, one with less */
export const rate = (world: World, count: 1 | 2 | 3) => world.setState(stars, count)

/** Stars by how many of a mission's three asks were met: all three, two, fewer */
export const starsFor = (met: readonly boolean[]): 1 | 2 | 3 => {
	const count = met.filter(Boolean).length
	return count >= met.length ? 3 : count >= met.length - 1 ? 2 : 1
}

/** The game's score: the engine's stats, and the mission's stars and the Ledger's two numbers beside them, hidden (the debrief shows them its way) */
export const score: ScoreSettings = presetScore({
	stats: [
		{ id: 'warden.stars', label: 'Stars', hidden: true, kind: 'last', sample: (world) => world.state(stars) },
		{ id: 'warden.named', label: 'Named', hidden: true, kind: 'last', sample: (world) => world.state(ledger).named },
		{ id: 'warden.spared', label: 'Spared', hidden: true, kind: 'last', sample: (world) => world.state(ledger).spared }
	]
})

/** The stars of a mission's outcome, as the debrief is given it: one when it says none */
export const starsOf = (outcome: { stats: { id: string; value: number }[] }): 1 | 2 | 3 => {
	const value = outcome.stats.find((stat) => stat.id === 'warden.stars')?.value ?? 1
	return value >= 3 ? 3 : value >= 2 ? 2 : 1
}
