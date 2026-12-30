/**
 * Somebody simple who plays mission III. A computer keeps their house (it gathers, builds and trains); everyone who can fight goes together,
 * stone after stone, and home when few are left. Heroes cast what they have at whoever is nearest, the Howling Mast is pitched at the first
 * stone, and the herd is let run at the stone that is wanted next
 */
import { type Entity, heroOf, learn, type World } from '@v12-engine/engine'
import { away, isSomeone, order, placeOf, stonesOf } from '../../src/game/lib/index'
import { ENEMY, PLAYER, RIVAL } from '../../src/ids'

/** The way they go about it: the stones on their own bank first */
const ROUND = ['cairn', 'kites', 'giant', 'ford', 'fold']
/** With fewer than this they go home. Out again with so many for the first two stones, and with more for those that are held in earnest */
const FEW = 6
const ENOUGH = { near: 9, far: 18 }

/** Where by a stone the Howling Mast may find room */
const SITES = [
	[-7, -4],
	[-7, 5],
	[7, -4],
	[0, -8]
] as const

const foesBy = (world: World, by: Entity | { x: number; z: number }, radius: number) =>
	world.query({ near: by, radius, owner: [ENEMY, RIVAL], kinds: ['unit'], where: isSomeone, sort: 'nearest' })

export function simplePlayer(world: World) {
	world.computers.seat(PLAYER, { difficulty: 'normal', settings: { folk: { patience: 40, hunts: false } } })
	let home = false
	/** How often a wain has been told to be pitched: where it finds no room, the next place is tried */
	let tries = 0

	function pitches(): void {
		const [stone] = stonesOf(world, PLAYER)
		if (!stone) return
		const at = placeOf(world, stone)
		const [dx, dz] = SITES[tries % SITES.length]
		const site = { x: at.x + dx, z: at.z + dz }
		for (const wain of world.find({ owner: PLAYER, type: 'packwain' })) {
			// (one that is on its way, or going up, is let be)
			if (wain.currentOrder) continue
			if (away(wain.pos, site) > 2.5) order(world, [wain], { type: 'move', point: site })
			else {
				tries++
				order(world, [wain], { type: 'cast', ability: 'pitch', point: { x: Math.round(wain.pos.x), z: Math.round(wain.pos.z) } })
			}
		}
	}

	/** One thing each hero has ready, at the enemy nearest to them */
	function casts(heroes: readonly Entity[], wanted: string | undefined): Entity[] {
		return heroes.filter((hero) => {
			const [foe] = foesBy(world, hero, 8)
			for (const { id, level, cooldown } of hero.abilities) {
				const { target } = world.registry.ability(id)
				if (level < 1 || cooldown > 0 || target === 'passive') continue
				const aim = id !== 'letrun' ? foe?.pos : wanted && placeOf(world, wanted)
				if (!aim) continue
				const at = target === 'unit' ? { target: foe.id } : target === 'point' ? { point: { x: aim.x, z: aim.z } } : {}
				order(world, [hero], { type: 'cast', ability: id, ...at })
				return true
			}
			return hero.currentOrder?.type === 'cast'
		})
	}

	/** Once every two seconds of the game */
	return (): void => {
		pitches()
		const army = world.find({ owner: PLAYER }).filter((one) => isSomeone(one) && !!one.def.attacks?.length && !one.def.harvester)
		const heroes = army.filter((one) => heroOf(one))
		for (const hero of heroes) while (heroOf(hero)?.points && hero.def.hero!.learns.some((id) => learn(world, hero, id)));
		const mine = stonesOf(world, PLAYER)
		const wanted = ROUND.filter((stone) => !mine.includes(stone))
		const enough = wanted[0] === 'cairn' || wanted[0] === 'kites' ? ENOUGH.near : ENOUGH.far
		if (army.length <= FEW) home = true
		else if (army.length >= enough) home = false
		// (nobody goes to the great stones with a handful, but nobody runs out of a fight that has begun either)
		else if (!army.some((one) => foesBy(world, one, 9).length)) home = true
		const goal = placeOf(world, home ? 'camp' : (wanted[0] ?? 'giant'))
		const busy = casts(heroes, home ? undefined : wanted[0])
		order(
			world,
			army.filter((one) => !busy.includes(one) && away(one.pos, goal) > 5),
			{ type: 'attackMove', point: goal }
		)
	}
}
