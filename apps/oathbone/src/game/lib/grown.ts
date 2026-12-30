/**
 * How far the campaign's heroes have come. Those who come back bring what they had by themselves (`defineCampaign`: level, experience,
 * abilities, what they carry). But most chapters are another people's, with heroes nobody has led yet: they start at the level and
 * experience the player's heroes ended the chapter before with, their points not yet spent
 */
import { heroesOf, heroOf, setHeroLevel, type World } from '@v12-engine/engine'
import { PLAYER } from '../../ids'

export interface Grown {
	level: number
	xp: number
}

/** The furthest any of the player's heroes has come in this world */
export const furthest = (world: World): Grown =>
	heroesOf(world, PLAYER).reduce<Grown>(
		(most, hero) => {
			const { level, xp } = heroOf(hero)!
			return { level: Math.max(most.level, level), xp: Math.max(most.xp, xp) }
		},
		{ level: 1, xp: 0 }
	)

/** What the chapters before this one, in their order, left the player's heroes at: of the nearest that was won */
export const grownBefore = (chapter: string, order: readonly string[], grown: Readonly<Record<string, Grown>> = {}): Grown | undefined =>
	order
		.slice(0, order.indexOf(chapter))
		.reverse()
		.map((each) => grown[each])
		.find(Boolean)

/** Every hero of the player's is at least so far */
export function growTo(world: World, { level, xp }: Grown): void {
	for (const hero of heroesOf(world, PLAYER)) {
		setHeroLevel(world, hero, level)
		const state = heroOf(hero)!
		state.xp = Math.max(state.xp, xp)
	}
}
