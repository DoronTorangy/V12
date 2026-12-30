/**
 * Bram Herdfather and his herd, in the pens the kilns made for them: they were to haul glaze up the mountain. With the watch beaten Bram
 * fights for the player, and the herd goes where he goes, grazing. Whenever he says so, once it has its breath, it runs to a
 * place on the map in one broad front and over whoever is on the way, buildings too, and then comes back to him
 */
import {
	applyBuff,
	defineEffect,
	type Entity,
	exactMath,
	grantAbility,
	heroOf,
	type Mission,
	removeBuff,
	type Vec2,
	waitUntil,
	type World
} from '@v12-engine/engine'
import { season } from 'folk'
import { ENEMY, PLAYER, RIVAL } from '../../../ids'
import { away, order, placeOf, reinforce } from '../../lib/index'
import { rules } from '../../rules'
import { film, heroOfType, near } from './places'

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** The herd runs to the spot this is cast at */
		letRun: object
	}
}

const BEASTS = 10
/** Beasts abreast, how far from one another, how far past the spot they run */
const FRONT = 5
const GAP = 1.9
const PAST = 7
/** How far a horn reaches, what it does to one who stands in the way, and to a wall */
const HORNS = 1.7
const HURTS = { unit: 110, building: 90 }
/** They run about this many cells a second: how long a run may take, before it is over whoever is left where */
const PACE = 10

rules.unit({
	id: 'herdram',
	name: 'Herd ram',
	description: 'Belongs to nobody. Walks with Bram',
	kind: 'unit',
	race: 'windhollow',
	radius: 0.75,
	tags: ['thing', 'large'],
	stats: { health: 700, armor: 3, moveSpeed: 4.4 },
	sight: 6,
	// nobody hunts them, and nobody commands them
	ignored: true
})
rules.buff({
	id: 'penned',
	name: 'Penned',
	description: 'Behind iron, and waiting',
	duration: Infinity,
	invulnerable: true,
	untargetable: true,
	root: true,
	disarm: true
})
rules.buff({ id: 'running', name: 'Running', duration: Infinity, invulnerable: true, percent: { moveSpeed: 1.35 } })
rules.ability({
	id: 'letrun',
	name: 'Let Them Run',
	description:
		'The herd runs to a place anywhere on the field, over everything on the way: 110 to each of them it meets, for every ram. Then it comes back to him',
	target: 'point',
	range: 150,
	castTime: 0.8,
	cooldown: 70,
	hotkey: 'E',
	effects: [{ type: 'letRun' }]
})

interface Herd {
	beasts: number[]
	/** While they run: where each is going, until when, and whom each has gone over */
	run: { goals: Vec2[]; until: number; over: number[][] } | null
}

export function theHerd(mission: Mission) {
	const quest = mission.objective({ id: 'herd', text: 'quest.windsteads.herd', detail: 'quest.windsteads.herd.detail', required: false })
	const herd = mission.component<Herd>({ id: 'herd', default: () => ({ beasts: [], run: null }) })
	const watch = mission.component<number[]>({ id: 'watch', default: () => [] })

	const beastsOf = (world: World): Entity[] =>
		world
			.state(herd)
			.beasts.flatMap((id) => world.get(id) ?? [])
			.filter((one) => one.alive)
	const free = (world: World) => !!heroOfType(world, 'herdfather')

	/** Over whoever is at its horns, each of them once in a run */
	function tramples(world: World, beast: Entity, over: number[], bram?: Entity): void {
		const met = world.query({
			near: beast,
			radius: HORNS,
			owner: [ENEMY, RIVAL],
			kinds: ['unit', 'building'],
			where: (one) => !over.includes(one.id) && !one.def.invulnerable
		})
		for (const one of met) {
			over.push(one.id)
			world.damage(one, HURTS[one.isUnit ? 'unit' : 'building'], bram, { damageType: 'physical' })
			world.fx('ram-hits', { at: { x: one.pos.x, z: one.pos.z } })
			if (one.isUnit && !one.def.flying && one.alive) applyBuff(world, one, 'trampled')
		}
	}

	const runs = mission.timer({
		id: 'runs',
		run(world) {
			const { beasts, run } = world.state(herd)
			if (!run) return
			const over = run.over.map((list) => [...list])
			let going = false
			beasts.forEach((id, i) => {
				const beast = world.get(id)
				if (!beast?.alive || away(beast.pos, run.goals[i]) < 2) return
				going = true
				tramples(world, beast, over[i], heroOfType(world, 'herdfather'))
			})
			const goes = going && world.time < run.until
			world.setState(herd, { beasts, run: goes ? { ...run, over } : null })
			if (goes) world.timers.after(0.1, runs)
			else for (const beast of beastsOf(world)) removeBuff(world, beast, 'running')
		}
	})

	rules.effect(
		defineEffect({
			type: 'letRun',
			run({ world, caster, point }) {
				const beasts = beastsOf(world)
				if (!beasts.length) return
				const from = {
					x: beasts.reduce((sum, { pos }) => sum + pos.x, 0) / beasts.length,
					z: beasts.reduce((sum, { pos }) => sum + pos.z, 0) / beasts.length
				}
				const far = Math.max(1, away(from, point))
				const ahead = { x: (point.x - from.x) / far, z: (point.z - from.z) / far }
				const goals = beasts.map((_, i): Vec2 => {
					const aside = ((i % FRONT) - (FRONT - 1) / 2) * GAP
					const on = PAST - Math.floor(i / FRONT) * 2.4
					return { x: point.x + ahead.x * on + ahead.z * aside, z: point.z + ahead.z * on - ahead.x * aside }
				})
				beasts.forEach((beast, i) => {
					applyBuff(world, beast, 'running')
					order(world, [beast], { type: 'move', point: goals[i] })
				})
				world.setState(herd, {
					beasts: beasts.map(({ id }) => id),
					run: { goals, until: world.time + 4 + (far * 1.5) / PACE, over: beasts.map(() => []) }
				})
				world.fx('ground-drums', { at: from })
				world.timers.after(0.1, runs)
				world.dialog.say(caster.owner, { speaker: 'herdfather', text: 'windsteads.herd.run', seconds: 2 })
			}
		})
	)

	const freed = mission.sequence({
		id: 'freed',
		steps: [
			waitUntil((world) => near(world, 'pens', 12) && !world.state(watch).some((id) => world.get(id)?.alive)),
			film('bram'),
			(world) => {
				const bram = world.named('bram')
				if (!bram) return
				removeBuff(world, bram, 'penned')
				for (const beast of beastsOf(world)) removeBuff(world, beast, 'penned')
				world.setOwner(bram, PLAYER)
				season(world, bram, Math.max(4, heroOf(heroOfType(world, 'stormshepherd') ?? bram)?.level ?? 1))
				grantAbility(world, bram, 'letrun')
				// (somebody quick finds him before anybody has told of him)
				if (!world.objectives.has(PLAYER, quest.id)) world.objectives.add(PLAYER, quest)
				world.objectives.complete(PLAYER, quest.id)
				world.hint(PLAYER, 'windsteads.hint.herd', { seconds: 16 })
			}
		]
	})

	return {
		quest,
		/** Behind their fence from the first, whoever comes by */
		stand(world: World): void {
			const { x, z, facing } = world.map.point('bram')
			applyBuff(world, world.spawn('herdfather', world.neutral, { x, z }, { facing, name: 'bram' }), 'penned')
			const pens = world.map.point('pens')
			const beasts = Array.from({ length: BEASTS }, (_, i) => {
				const turn = (i / BEASTS) * Math.PI * 2
				const out = 3 + (i % 3) * 1.1
				const beast = world.spawn(
					'herdram',
					world.neutral,
					{ x: pens.x + 1.5 + exactMath.sin(turn) * out, z: pens.z + exactMath.cos(turn) * out },
					{ facing: turn * 2.3 }
				)
				applyBuff(world, beast, 'penned')
				return beast.id
			})
			world.setState(herd, { beasts, run: null })
			const guards = reinforce(world, {
				player: RIVAL,
				units: { shardrunner: 3, slagbarrel: 2, embermaw: 1, kilnback: 1 },
				at: 'penGate',
				facing: world.map.point('penGate').facing
			})
			world.setState(
				watch,
				guards.map(({ id }) => id)
			)
			world.sequences.start(freed)
		},
		/** Somebody tells of him */
		give(world: World): void {
			if (!world.objectives.has(PLAYER, quest.id) && !free(world)) world.objectives.add(PLAYER, quest)
		},
		/** Once a second: they keep to Bram, a little way behind him, unless they run */
		second(world: World): void {
			const bram = heroOfType(world, 'herdfather')
			if (!bram || world.state(herd).run) return
			beastsOf(world).forEach((beast, i) => {
				const turn = (i / BEASTS) * Math.PI * 2 + 0.4
				const spot = { x: bram.pos.x + exactMath.sin(turn) * (5 + (i % 2) * 2), z: bram.pos.z + exactMath.cos(turn) * (5 + (i % 2) * 2) }
				if (away(beast.pos, bram.pos) > 9.5) order(world, [beast], { type: 'move', point: spot })
			})
		},
		pens: (world: World) => placeOf(world, 'pens')
	}
}
