/**
 * The simulation and a player's screen come to the same answers: whether an ability may be used on a target, whether
 * it can be used now, how long an attack takes, over the whole of melee's content (whether a unit can be made is the
 * client's own test, on the engine's fixture game). Both go by the engine's shared rules; what
 * this checks is that the facts the screen gives them, from its snapshot, are the facts the world gives them.
 */
import { describe, expect, it } from 'vitest'
import {
	abilityRefusal,
	applyBuff,
	attackTiming,
	createWorld,
	type Entity,
	grantXp,
	LocalSession,
	targetFacts as worldTargetFacts,
	targetRefusal,
	type World,
	type BuffDef
} from '@v12-engine/engine'
import { notReady } from '../../../packages/engine/src/orders/cast'
import { readyFacts, targetFacts } from '../../../packages/client/src/client/facts'
import { GameState } from '../../../packages/client/src/client/GameState'
import { melee } from '#example/games/melee/index'
import { flatTerrain, run } from './helpers'

const NEUTRAL = 0
const PLAYER = 1
const ALLY = 2
const ENEMY = 3

async function world(): Promise<World> {
	return createWorld({
		terrain: flatTerrain(64),
		rules: { ...melee, buffs: [...(melee.buffs ?? []), SILENCED] },
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1000, lumber: 1000 } },
			{ id: ALLY, name: 'Ally', team: 1, color: [0, 1, 0] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

/** What the player's screen knows right now */
function screen(w: World): GameState {
	const state = new GameState(w.registry, PLAYER, w.player(PLAYER).team)
	state.apply(new LocalSession(w, PLAYER).snapshot())
	return state
}

const key = (message: { key: string } | undefined) => message?.key ?? 'ok'

describe('the simulation and the screen agree', () => {
	it('on what each ability may be used on', async () => {
		const w = await world()
		const caster = w.spawn('oathbreaker', PLAYER, { x: 30, z: 30 })
		const targets: Entity[] = [
			caster,
			w.spawn('footman', PLAYER, { x: 32, z: 30 }),
			w.spawn('footman', ALLY, { x: 34, z: 30 }),
			w.spawn('footman', ENEMY, { x: 36, z: 30 }),
			w.spawn('gryphon', ENEMY, { x: 30, z: 34 }),
			w.spawn('stormcaller', ENEMY, { x: 32, z: 34 }),
			w.spawn('farm', ENEMY, { x: 40, z: 26 }),
			w.spawn('dummy', ENEMY, { x: 36, z: 34 }),
			w.spawn('goldmine', NEUTRAL, { x: 24, z: 24 })
		]
		// an enemy hero immune to spells, under a buff that makes him so (as an avatar does)
		w.registry.buffs.define({ id: 'test.avatar', name: 'Avatar', spellImmune: true })
		const immune = w.spawn('oathbreaker', ENEMY, { x: 28, z: 34 })
		applyBuff(w, immune, 'test.avatar', 30, immune)
		targets.push(immune)
		run(w, 0.2)
		const state = screen(w)
		const abilities = (melee.abilities ?? []).filter((ability) => ability.target === 'unit')
		expect(abilities.length).toBeGreaterThan(5)
		let compared = 0
		let refusedForImmunity = 0
		for (const ability of abilities) {
			for (const target of targets) {
				const view = state.get(target.id)
				if (!view) continue
				const sim = targetRefusal(ability, worldTargetFacts(w, caster, target))
				const client = targetRefusal(ability, targetFacts(state, state.get(caster.id), view))
				expect([ability.id, target.def.id, key(client)]).toEqual([ability.id, target.def.id, key(sim)])
				if (key(sim) === 'targetSpellImmune') refusedForImmunity++
				compared++
			}
		}
		expect(compared).toBeGreaterThan(50)
		expect(refusedForImmunity).toBeGreaterThan(0)
	})

	it('on whether an ability can be used now: cooldown, mana, silence', async () => {
		const w = await world()
		const stormcaller = w.spawn('stormcaller', PLAYER, { x: 30, z: 30 })
		const learned = stormcaller.abilities.find((state) => w.registry.ability(state.id).target !== 'passive')!
		learned.level = 1
		const ability = w.registry.ability(learned.id)
		const cases: [string, () => void][] = [
			['ready', () => {}],
			['cooling down', () => (learned.cooldown = 3)],
			['out of mana', () => ((learned.cooldown = 0), (stormcaller.mana = 0))],
			['silenced', () => ((stormcaller.mana = stormcaller.maxMana), applyBuff(w, stormcaller, silencing(w)))]
		]
		for (const [what, set] of cases) {
			set()
			run(w, 0.1)
			const state = screen(w)
			const view = state.get(stormcaller.id)!
			const info = view.own!.abilities!.find((a) => a.id === ability.id)!
			const client = abilityRefusal(ability, readyFacts(state, view, ability, info))
			expect([what, key(client)]).toEqual([what, key(notReady(w, stormcaller, ability))])
		}
	})

	it('on how long an attack takes, with what changes it: a slow, the levels of a hero', async () => {
		const w = await world()
		const units = [
			w.spawn('footman', PLAYER, { x: 30, z: 30 }),
			w.spawn('rifleman', PLAYER, { x: 32, z: 30 }),
			w.spawn('stormcaller', PLAYER, { x: 34, z: 30 })
		]
		applyBuff(w, units[1], changingAttackSpeed())
		grantXp(w, units[2], w.settings.heroes.xpForLevel(6))
		run(w, 0.2)
		const state = screen(w)
		for (const unit of units) expect(state.get(unit.id)!.attackTiming()).toEqual(attackTiming(w, unit))
	})
})

/** A buff that silences: the test's own, melee has none */
const SILENCED: BuffDef = { id: 'silenced', name: 'Silenced', description: 'Cannot use abilities', harmful: true, silence: true }
const silencing = (_world: World) => SILENCED.id
/** A buff of the game that changes how fast units attack */
const changingAttackSpeed = () => (melee.buffs ?? []).find((buff) => buff.percent?.attackSpeed !== undefined)!.id
