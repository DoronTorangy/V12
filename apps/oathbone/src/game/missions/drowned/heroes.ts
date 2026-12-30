/** Orsen and Harrow: what they have learnt by when, who falls and gets up again, and what loses the mission */
import {
	applyBuff,
	entityDied,
	heroOf,
	learn,
	type Mission,
	type ObjectiveDef,
	removeBuff,
	reviveHero,
	setHeroLevel,
	type World
} from '@v12-engine/engine'
import { ALLY, PLAYER } from '../../../ids'
import { byDifficulty } from '../../lib/index'
import { rules } from '../../rules'
import { harrowOf, orsenOf } from './places'
import { inTheSea } from './sea'

/** Orsen is at least at a level by now, and knows an ability: one is taught at a time, as it is needed. The points left over are the player's */
export function teach(world: World, ability: string, level: number): void {
	const orsen = orsenOf(world)
	if (!orsen) return
	setHeroLevel(world, orsen, level)
	if (!orsen.abilities.some((known) => known.id === ability && known.level > 0)) learn(world, orsen, ability)
	world.hint(PLAYER, `drowned.hint.${ability}`, { seconds: 10 })
}

/** He has his back to his ship and is no danger to anyone any more, and will not go down */
rules.buff({
	id: 'last-hand',
	name: 'Last hand',
	description: 'The last of a crew. He does not go down',
	stats: { armor: 40, attackDamage: -60 },
	minHealth: 1
})

/** Harrow stands at his wreck, with raiders round him: seen from the headland, and not before */
export function holdsOut(world: World): void {
	const { x, z, facing } = world.map.point('harrow')
	applyBuff(world, world.spawn('whalebane', ALLY, { x, z }, { facing, name: 'harrow' }), 'last-hand')
}

/** Harrow goes with Orsen from now on, no less than Orsen is himself */
export function joins(world: World): void {
	const [harrow, orsen] = [harrowOf(world), orsenOf(world)]
	if (!harrow || !orsen) return
	setHeroLevel(world, harrow, heroOf(orsen)?.level ?? 1)
	for (const ability of ['reelin', 'runthrough']) learn(world, harrow, ability)
	removeBuff(world, harrow, 'last-hand')
	world.setOwner(harrow, PLAYER)
	world.heal(harrow, harrow.maxHealth)
	world.hint(PLAYER, 'drowned.hint.reelin', { seconds: 12 })
}

/** Everyone of the player's gets their breath back: at a bloodpool, before a hard fight */
export function rest(world: World, part = 1): void {
	for (const one of world.find({ owner: PLAYER })) {
		if (!one.alive) continue
		world.heal(one, one.maxHealth * part)
		one.mana = Math.max(one.mana, one.maxMana * part)
	}
}

const DOWN = { easy: 10, normal: 18, hard: 30 }

export function theFallen(mission: Mission, needed: ObjectiveDef) {
	/** Harrow has been under before: he gets up, by Orsen */
	const up = mission.timer<{ hero: number }>({
		id: 'up',
		run(world, { hero }) {
			const [one, orsen] = [world.get(hero), orsenOf(world)]
			if (!one || one.alive || !orsen?.alive) return
			reviveHero(world, one, orsen.pos)
			one.health = one.maxHealth * 0.6
		}
	})
	const lost = (world: World, reason: string) => world.objectives.has(PLAYER, needed.id) && world.objectives.fail(PLAYER, needed.id, reason)

	mission.on(entityDied, (world, { entity }) => {
		const sea = inTheSea(world, entity)
		if (entity.def.id === 'tidesworn') lost(world, sea ? 'drowned.defeat.sea' : 'drowned.defeat.orsen')
		if (entity.def.id === 'harborshell') lost(world, sea ? 'drowned.defeat.patience.sea' : 'drowned.defeat.patience')
		if (entity.def.id === 'whalebane' && entity.owner === PLAYER) world.timers.after(byDifficulty(world, DOWN), up, { hero: entity.id })
	})
	return { lost }
}
export type Fallen = ReturnType<typeof theFallen>
