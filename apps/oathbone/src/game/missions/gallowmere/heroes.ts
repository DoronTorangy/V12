/** Ashka and Oma: what they have learnt by when, and that the day is lost with either of them */
import { type Entity, entityDied, learn, type Mission, type ObjectiveDef, setHeroLevel, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import type { Word } from '../../../words/en'
import { byDifficulty } from '../../lib/index'
import { ashkaOf, omaOf } from './places'

const HEROES = { ashka: ashkaOf, oma: omaOf }
type Who = keyof typeof HEROES
const LEARNT: Record<Who, readonly string[]> = { ashka: ['heartfire', 'cinderleap'], oma: ['secondskin', 'firewall'] }
/** How often each gets her breath back, and how much of it */
const BREATHS = { easy: 4, normal: 3, hard: 2 }
const BREATH = 0.45
/** Under so much of her health the player is told */
const LOW = 0.3

export function theHeroes(mission: Mission, needed: readonly ObjectiveDef[]) {
	const breaths = mission.component<Record<Who, number>>({ id: 'breaths', default: () => ({ ashka: 0, oma: 0 }) })
	/** The one goal that is open is the one that is lost */
	const lost = (world: World, reason: Word) => {
		const open = needed.find(({ id }) => world.objectives.has(PLAYER, id) && world.objectives.get(PLAYER, id).status === 'open')
		if (open) world.objectives.fail(PLAYER, open.id, reason)
	}
	const bleeds = mission.timer({
		id: 'bleeds',
		run(world) {
			for (const who of Object.keys(HEROES) as Who[]) {
				const hero = HEROES[who](world)
				if (!hero?.alive || hero.health > hero.maxHealth * LOW) continue
				const had = world.state(breaths)
				if (had[who] >= byDifficulty(world, BREATHS)) continue
				world.setState(breaths, { ...had, [who]: had[who] + 1 })
				hero.health = Math.min(hero.maxHealth, hero.health + hero.maxHealth * BREATH)
				world.hint(PLAYER, `gallowmere.hint.${who}`, { seconds: 8 })
			}
		}
	})
	mission.on(entityDied, (world, { entity }) => {
		if (entity.owner !== PLAYER) return
		if (entity.def.id === 'cinderhart') lost(world, 'gallowmere.defeat.ashka')
		if (entity.def.id === 'glazemother') lost(world, 'gallowmere.defeat.oma')
		if (entity.def.id === 'blackfurnace') lost(world, 'gallowmere.defeat.siege')
	})
	const grown = (world: World, hero: Entity, level: number, who: Who) => {
		setHeroLevel(world, hero, level)
		for (const ability of LEARNT[who]) if (!hero.abilities.some((known) => known.id === ability && known.level > 0)) learn(world, hero, ability)
	}
	return {
		lost,
		/** Both of them are at least at a level by now */
		grow(world: World, level: number): void {
			for (const who of Object.keys(HEROES) as Who[]) {
				const hero = HEROES[who](world)
				if (hero) grown(world, hero, level, who)
			}
		},
		/** Everyone of the player's is patched before what is hard: fired clay does not heal */
		rest(world: World, part: number): void {
			for (const one of world.find({ owner: PLAYER })) {
				if (!one.alive || !one.isUnit) continue
				one.health = Math.min(one.maxHealth, one.health + one.maxHealth * part)
				one.mana = Math.min(one.maxMana, Math.max(one.mana, one.maxMana * part))
			}
		},
		watch: (world: World) => void world.timers.every(0.5, bleeds, {})
	}
}
export type Heroes = ReturnType<typeof theHeroes>
