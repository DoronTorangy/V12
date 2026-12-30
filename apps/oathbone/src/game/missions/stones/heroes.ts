/** Torrun and Ilka: what they have learnt by when; whose death loses the day, and who is carried back */
import { entityDied, heroesOf, learn, type Mission, type ObjectiveDef, reviveHero, setHeroLevel, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import type { Word } from '../../../words/en'
import { byDifficulty } from '../../lib/index'
import { CAMP, FORD, ilkaOf, torrunOf } from './places'

const HEROES = { torrun: torrunOf, ilka: ilkaOf }

/** One of them is at least at a level by now and knows an ability, and the player is told of it: one at a time, as it is needed */
export function teach(world: World, who: keyof typeof HEROES, ability: string, level: number, hint?: Word): void {
	const hero = HEROES[who](world)
	if (!hero) return
	setHeroLevel(world, hero, level)
	if (!hero.abilities.some((known) => known.id === ability && known.level > 0)) learn(world, hero, ability)
	if (hint) world.hint(PLAYER, hint, { seconds: 14 })
}

/** Everyone of the player's gets their breath back before what is hard */
export function rest(world: World, part: number): void {
	for (const one of world.find({ owner: PLAYER })) {
		if (!one.alive || !one.isUnit) continue
		world.heal(one, one.maxHealth * part)
		one.mana = Math.max(one.mana, one.maxMana * part)
	}
}

/** Until Ilka, whom somebody has carried back, is on her feet */
const DOWN = { easy: 12, normal: 20, hard: 30 }
/** How often Torrun gets his breath back in the flight */
const BREATHS = { easy: 3, normal: 3, hard: 2 }

export function theFallen(mission: Mission, needed: readonly ObjectiveDef[], isTurned: (world: World) => boolean) {
	const up = mission.timer<{ hero: number }>({
		id: 'up',
		run(world, { hero }) {
			// (`world.get` knows only the living)
			const one = heroesOf(world, PLAYER).find(({ id }) => id === hero)
			if (!one || one.alive) return
			// (the camp is no place to wake up in once the dead are)
			reviveHero(world, one, isTurned(world) ? { x: FORD.x, z: FORD.z - 12 } : { x: CAMP.x, z: CAMP.z + 14 })
			one.health = one.maxHealth * 0.6
		}
	})
	/** How often he has got his breath back since the turn */
	const breaths = mission.component<number>({ id: 'breaths', default: () => 0 })
	/** With so many of them on the field he is lost before anybody has seen that he bleeds: he is given time, and the player is told */
	const bleeds = mission.timer({
		id: 'bleeds',
		run(world) {
			const torrun = torrunOf(world)
			if (!torrun?.alive || torrun.health > torrun.maxHealth * 0.35) return
			const had = world.state(breaths)
			if (had >= byDifficulty(world, BREATHS)) return
			world.setState(breaths, had + 1)
			world.heal(torrun, torrun.maxHealth * 0.45)
			world.hint(PLAYER, 'stones.hint.torrun', { seconds: 8 })
		}
	})
	/** The one goal that is open is the one that is lost */
	const lost = (world: World, reason: Word) => {
		const open = needed.find(({ id }) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open')
		if (open) world.objectives.fail(PLAYER, open.id, reason)
	}
	mission.on(entityDied, (world, { entity }) => {
		if (entity.owner !== PLAYER) return
		if (entity.def.id === 'stormshepherd') lost(world, 'stones.defeat.torrun')
		if (entity.def.id === 'skyquiver') world.timers.after(byDifficulty(world, DOWN), up, { hero: entity.id })
	})
	return { lost, watch: (world: World) => void world.timers.every(0.5, bleeds, {}) }
}
export type Fallen = ReturnType<typeof theFallen>
