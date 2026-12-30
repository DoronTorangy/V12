/** Somebody who plays the moth wood with care: out of the light where there is a way, a fight only with those who found them */
import type { Entity, Vec2, World } from '@v12-engine/engine'
import { away, hunted, order } from '../../src/game/lib/index'
import { type Keeper, keepersOf, mine } from '../../src/game/missions/mothwood/places'
import { ENEMY, PLAYER } from '../../src/ids'
import { sneaking } from './sneak'
import { play } from './world'

/** How each quest of the player's stands, by its short name */
export const quests = (world: World) => Object.fromEntries(world.objectives.of(PLAYER).map(({ id, status }) => [id.split('.').at(-1), status]))
const point = (world: World, name: string): Vec2 => world.map.point(name)
const chased = (world: World) => world.index.with(hunted).size > 0

/** Somebody careful, who has read the hints */
export function careful(world: World) {
	const sneak = sneaking(world)
	const sylie = () => world.named('sylie')!
	const own = () => mine(world).filter((one) => one.def.id !== 'silkspinner')
	const going = () => !!sylie()?.alive && world.winner === null
	const ready = (ability: string, mana: number) =>
		sylie().abilities.some(({ id, cooldown }) => id === ability && cooldown <= 0) && sylie().mana >= mana
	const cast = (ability: string, at?: Vec2) =>
		world.issue({ type: 'order', player: PLAYER, entities: [sylie().id], order: { type: 'cast', ability, ...(at && { point: at }) } })
	const worst = () => own().reduce((least, one) => Math.min(least, one.health / one.maxHealth), 1)
	const casts = () => {
		if (!going()) return
		const foes = world.query({ near: sylie(), radius: 3.6, owner: ENEMY, kinds: ['unit'] })
		const failing = own().filter((one) => away(one.pos, sylie().pos) < 9 && one.health < one.maxHealth * 0.4).length
		if (foes.length && (failing > 2 || sylie().health < sylie().maxHealth * 0.35) && ready('moonrise', 150)) cast('moonrise')
		else if (foes.length > 1 && ready('moonfall', 70)) cast('moonfall')
		else if (sylie().health < sylie().maxHealth * 0.5 && ready('moonwell', 65)) cast('moonwell', sylie().pos)
	}
	/** Badly hurt she steps back behind her own, away from whoever is nearest */
	const keepsHer = (foe: Entity | undefined) => {
		const her = sylie()
		if (!foe || her.health > her.maxHealth * 0.45) return
		const far = away(her.pos, foe.pos) || 1
		order(world, [her], {
			type: 'move',
			point: { x: her.pos.x + ((her.pos.x - foe.pos.x) / far) * 7, z: her.pos.z + ((her.pos.z - foe.pos.z) / far) * 7 }
		})
	}
	const fights = () => {
		for (let s = 0; s < 90 && going() && chased(world); s += 2) {
			const [foe] = world.query({ near: sylie(), radius: 13, owner: ENEMY, kinds: ['unit'] })
			if (foe) order(world, own(), { type: 'attackMove', point: foe.pos })
			keepsHer(foe)
			casts()
			play(world, 2)
		}
		if (going() && worst() < 0.7 && ready('moonwell', 65)) {
			order(world, own(), { type: 'move', point: sylie().pos })
			cast('moonwell', sylie().pos)
		}
		if (going()) play(world, 45, () => !going() || worst() > 0.8 || chased(world))
	}
	/** Stands where nobody looks until all are well again and her spells are ready */
	const rests = () => {
		const well = () => worst() > 0.9 && sylie().mana > sylie().maxMana * 0.8
		for (let s = 0; s < 90 && going() && !well(); s += 2) {
			if (chased(world)) fights()
			else play(world, 2)
		}
	}
	const putOut = (lamp: Entity) => {
		const bow = own().find(({ def }) => def.id === 'duskneedle')
		if (!bow) return false
		order(world, [bow], { type: 'attack', target: lamp.id })
		play(world, 14, () => !lamp.alive || chased(world))
		order(world, own(), { type: 'move', point: sylie().pos })
		return !lamp.alive
	}
	const step = (to: Vec2) => {
		order(world, own(), { type: 'move', point: to })
		play(world, 0.5)
	}
	/** To a place; `runs` where one is safe once there, whoever is after them */
	const goes = (to: Vec2, near = 3, runs = false) => {
		let waited = 0
		/** Whoever has waited long enough goes through with it */
		let dares = 0
		for (let s = 0; s < 240 && going() && away(sylie().pos, to) > near; s += 0.5) {
			if (chased(world) && !runs) {
				fights()
				continue
			}
			const way = sneak.way(sylie().pos, to)
			if (!way) return
			const next = way[Math.min(5, way.length - 1)] ?? to
			const light = sneak.lightOn(next)
			if (waited > 14) dares = 12
			if (!light || runs || dares > 0 || sneak.lightOn(sylie().pos)) {
				dares -= 0.5
				if (runs) casts()
				step(next)
				if (!light) waited = 0
				continue
			}
			// somebody's light is on the way: a lamp is put out, a lampkeeper let pass
			waited += 0.5
			if (!light.isUnit && putOut(light)) play(world, 4)
			else step(sylie().pos)
		}
	}
	return {
		going,
		goes,
		frees(name: Keeper) {
			const { pos } = world.named(name)!
			const beside = { x: pos.x, z: pos.z - 2.2 }
			goes(beside, 1)
			for (let s = 0; s < 60 && going() && world.named(name)?.alive; s++) {
				if (chased(world)) {
					fights()
					goes(beside, 1)
				}
				play(world, 1)
			}
			rests()
		},
		takesTheCourt() {
			for (let s = 0; s < 240 && going() && quests(world).take === 'open'; s += 2) {
				order(world, own(), { type: 'attackMove', point: point(world, s < 60 ? 'courtWest' : 'courtMiddle') })
				casts()
				play(world, 2)
			}
		},
		/** A computer keeps the house meanwhile: it gathers and builds. They train whoever there is gold for */
		holdsTheLamp() {
			const { pos } = world.named('moonlamp')!
			world.computers.seat(PLAYER, { difficulty: 'normal', settings: { folk: { patience: 40, hunts: false } } })
			for (let s = 0; s < 1000 && going(); s += 2) {
				for (const { id } of world.find({ owner: PLAYER, type: 'needlehouse' }))
					if (s % 10 === 0) world.issue({ type: 'train', player: PLAYER, building: id, unitType: s % 20 ? 'duskneedle' : 'gloomstitch' })
				order(
					world,
					keepersOf(world).filter((one) => away(one.pos, pos) > 4),
					{ type: 'move', point: { x: pos.x, z: pos.z - 2 } }
				)
				order(
					world,
					own().filter((one) => one.def.id !== 'lampkeeper' && one !== sylie() && !one.currentOrder),
					{ type: 'attackMove', point: { x: pos.x, z: pos.z + 2 } }
				)
				// she fights beside the lamp and nowhere else, and is behind the hall while she is hurt
				const her = sylie()
				const hall = world.find({ owner: PLAYER, type: 'silkhollow' })[0]?.pos ?? pos
				const hurt = her.health < her.maxHealth * (away(her.pos, pos) > 6 ? 0.8 : 0.5)
				if (hurt) order(world, [her], { type: 'move', point: { x: hall.x, z: hall.z + 4 } })
				else if (away(her.pos, pos) > 6 || !her.currentOrder) order(world, [her], { type: 'attackMove', point: { x: pos.x, z: pos.z + 1 } })
				casts()
				play(world, 2)
			}
		}
	}
}
