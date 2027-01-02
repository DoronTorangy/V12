/**
 * A hero's way through their own side's minions, and standing still when told to. Minions make way for nobody: they have a lane to walk. So a hero looks
 * far ahead and goes round a wave, and where a lane is full from bank to bank slips through between those of their own side rather than stand behind them
 */
import { applyBuff, type BuffDef, type Entity, heroState, moving, type RuleSettings, type System, type World } from '@v12-engine/engine'

const AHEAD = 7
/** The most cells a way round may be longer: about the width of a lane, there and back */
const LONGER = 12

export const heroWays: Partial<RuleSettings['movement']> = {
	lookAhead: (_world, mover) => (mover.has(heroState) ? AHEAD : 3),
	goesAround: (_world, mover, _around, longer, straight) => longer <= (mover.has(heroState) ? LONGER : 1.5 + straight * 0.25)
}

/** Who stands and strikes nobody once told to stop: a hero, until their next order */
export const stands = (_world: World, one: Entity): boolean => one.has(heroState)

/** Seconds a hero is held up before they slip through, how long they then may, and how near those are who hold them up */
const HELD = 0.35
const NEAR = 0.7
export const wayBuffs: BuffDef[] = [{ id: 'rc.slips', name: 'Slips through', duration: 0.6, stacking: 'refresh', phasing: true }]

const isMinion = (one: Entity) => !!one.def.tags?.includes('minion')
const near: Entity[] = []
const slips: System = {
	name: 'rc.slips',
	every: 2,
	update(world) {
		for (const hero of world.units.values()) {
			if (!hero.alive || !hero.has(heroState)) continue
			const way = hero.get(moving)
			if (way?.status !== 'moving' || Math.max(way.slowTime ?? 0, way.stalledTime) < HELD) continue
			world.spatial.query(hero.pos.x, hero.pos.z, hero.def.radius + 1.6, near)
			let held = false
			for (const one of near) {
				if (one === hero || !one.alive) continue
				const apart = Math.sqrt((one.pos.x - hero.pos.x) ** 2 + (one.pos.z - hero.pos.z) ** 2) - one.def.radius - hero.def.radius
				if (apart > NEAR) continue
				if (isMinion(one) && world.areAllies(one.owner, hero.owner)) held = true
			}
			if (held) applyBuff(world, hero, 'rc.slips', undefined, hero)
		}
	}
}
export const waySystems: System[] = [slips]
