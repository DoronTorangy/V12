/** Ashka and Fusewick: what they say, what they have learnt by when, and what loses the day */
import { entityDied, heroesOf, type LineDef, learn, type Mission, type ObjectiveDef, reviveHero, setHeroLevel, type World } from '@v12-engine/engine'
import type { Speaker } from '../../../cast'
import { PLAYER } from '../../../ids'
import type { Word } from '../../../words/en'
import { byDifficulty } from '../../lib/index'
import { ashkaOf, fusewickOf } from './places'

/** A line, by who says it; short ones are over sooner */
export const says = (speaker: Speaker, text: Word, seconds = 3): LineDef => ({ speaker, text, seconds })
/** One line on the field, for which nothing waits */
export const calls = (world: World, speaker: Speaker, text: Word, seconds = 3): void => void world.dialog.say(PLAYER, { speaker, text, seconds })

const HEROES = { ashka: ashkaOf, fusewick: fusewickOf }

/** One of them is at least at a level by now and knows an ability */
export function teach(world: World, who: keyof typeof HEROES, ability: string, level: number): void {
	const hero = HEROES[who](world)
	if (!hero) return
	setHeroLevel(world, hero, level)
	if (!hero.abilities.some((known) => known.id === ability && known.level > 0)) learn(world, hero, ability)
}

/** Everyone of the player's is whole again, in part, before a hard fight. (Set, not healed: no healing takes on fired clay, `folk/races.ts`) */
export function rest(world: World, part: number): void {
	for (const one of world.find({ owner: PLAYER })) {
		if (!one.alive || !one.isUnit) continue
		one.health = Math.min(one.maxHealth, one.health + one.maxHealth * part)
		one.mana = Math.max(one.mana, one.maxMana * part)
	}
}

/** Until Fusewick, who is carried back to the camp, is on their feet */
const DOWN = { easy: 15, normal: 25, hard: 40 }
const HALLS = new Set(['ashhall', 'ironhearth', 'blackfurnace'])

export function theFallen(mission: Mission, needed: readonly ObjectiveDef[]) {
	const up = mission.timer<{ hero: number }>({
		id: 'up',
		run(world, { hero }) {
			// (`world.get` knows only the living)
			const one = heroesOf(world, PLAYER).find(({ id }) => id === hero)
			if (!one || one.alive) return
			reviveHero(world, one, world.map.point('road-end'))
			one.health = one.maxHealth * 0.6
		}
	})
	/** The one goal that is open is the one that is lost */
	const lost = (world: World, reason: Word) => {
		const open = needed.find(({ id }) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open')
		if (open) world.objectives.fail(PLAYER, open.id, reason)
	}
	mission.on(entityDied, (world, { entity }) => {
		if (entity.owner !== PLAYER) return
		if (entity.def.id === 'cinderhart') lost(world, 'wood.defeat.ashka')
		if (entity.def.id === 'fusewick') world.timers.after(byDifficulty(world, DOWN), up, { hero: entity.id })
		if (HALLS.has(entity.def.id) && !world.find({ owner: PLAYER }).some((one) => one.alive && one !== entity && HALLS.has(one.def.id)))
			lost(world, 'wood.defeat.camp')
	})
	return { lost }
}
export type Fallen = ReturnType<typeof theFallen>
