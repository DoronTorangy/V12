/**
 * How heroes and waves get about, and standing still when told to. Nobody makes way for anybody here: a minion has a lane to walk, a beast a camp to keep.
 * So a hero looks far ahead and goes round whoever stands there, at full speed, and a wave marches in its rows. Nobody walks through anybody: a wave that
 * fills a gap holds a hero up, but for one hemmed in by minions of their own side, who slips out between them after a while
 */
import { applyBuff, type BuffDef, type Entity, hasBuff, heroState, moving, type RuleSettings, type System, type World } from '@v12-engine/engine'
import { SWING } from './numbers'

const AHEAD = 7
/** The most cells a way round may be longer: about the width of a lane, there and back */
const LONGER = 12

const isMinion = (one: Entity): boolean => !!one.def.tags?.includes('minion')
const isHero = (_world: World, one: Entity): boolean => one.has(heroState)

export const heroWays: Partial<RuleSettings['movement']> = {
	lookAhead: (_world, mover) => (mover.has(heroState) ? AHEAD : 3),
	goesAround: (_world, mover, _around, longer, straight) => longer <= (mover.has(heroState) ? LONGER : 1.5 + straight * 0.25),
	// round others at full speed, and not slowed by who is merely near
	nimble: (_world, mover) => mover.has(heroState) || isMinion(mover),
	// sent off the map or into the rock, a hero goes to the nearest place to it
	toNearest: isHero,
	// a wave keeps its rows and its pace, past every bend of its lane
	marches: (_world, mover) => isMinion(mover)
}

/** Who stands and strikes nobody once told to stop: a hero, until their next order */
export const stands = isHero

/** How a hero strikes: straight at whom they go for, and a blow all but struck is struck (`SWING`) */
export const heroBlows: Partial<RuleSettings['combat']> = {
	stopStands: stands,
	straightIn: isHero,
	swingCommit: (_world, one, windup) => (one.has(heroState) ? Math.min(windup * SWING.part, SWING.most) : 0),
	swingSlack: (_world, one) => (one.has(heroState) ? SWING.reach : 0.75)
}

/** Seconds a hero is held still before they slip through, and how near those are who hold them up */
const HELD = 0.6
const NEAR = 0.3
const SLIPS = 'rc.slips'
export const wayBuffs: BuffDef[] = [{ id: SLIPS, name: 'Slips through', duration: 0.6, stacking: 'refresh', phasing: true }]

const near: Entity[] = []
const slips: System = {
	name: SLIPS,
	every: 2,
	update(world) {
		for (const hero of world.index.with(heroState)) {
			if (!hero.alive || hero.hidden) continue
			const way = hero.get(moving)
			if (way?.status !== 'moving') continue
			// (not let go of in the midst of one of them)
			const slipping = hasBuff(hero, SLIPS)
			if (!slipping && Math.max(way.slowTime ?? 0, way.stalledTime) < HELD) continue
			world.spatial.query(hero.pos.x, hero.pos.z, hero.def.radius + NEAR + 1, near)
			let held = false
			for (const one of near) {
				if (one === hero || !one.alive || !isMinion(one) || !world.areAllies(one.owner, hero.owner)) continue
				if (Math.sqrt((one.pos.x - hero.pos.x) ** 2 + (one.pos.z - hero.pos.z) ** 2) - one.def.radius - hero.def.radius <= (slipping ? 0 : NEAR))
					held = true
			}
			if (held) applyBuff(world, hero, SLIPS, undefined, hero)
		}
	}
}
export const waySystems: System[] = [slips]
