/**
 * How the demo looks: Adam (Mixamo's Brute with the Great Sword Pack, made one GLB by `scripts/mixamo.mjs` into
 * `public/models/adam/adam.glb`), the dummies and the sparring knights, and what Adam's kit draws
 */
import { type AbilityLooks, type GameView, hotView, liteView, presetView, type UnitLook, type UnitVisual } from '@v12-engine/client'
import { locomotion, viewListener } from '@v12-engine/client/common'
import { characters } from '@v12-engine/assets'
import { ADAM, ADAM_ABILITY, ADAM_BUFF } from './adam'
import { adamRushed } from './rush'
import type { Unit } from './rules'

/** A clip of the Great Sword Pack, by its file's name (`great sword slash (2).fbx` is `great_sword_slash_2`) */
const G = (name: string) => `great_sword_${name}`

const IDLES = [G('idle'), G('idle_2'), G('idle_3'), G('idle_4'), G('idle_5')]
const SWINGS = [G('slash'), G('slash_2'), G('slash_4'), G('slash_5'), G('attack')]
const FLINCHES = [G('impact'), G('impact_2'), G('impact_3'), G('impact_4'), G('impact_5')]
const DEATHS = ['two_handed_sword_death', 'two_handed_sword_death_2']

/** Each way he walks and runs, against the way he faces */
const moves = locomotion({
	walk: { forward: G('walk'), back: G('walk_2'), left: G('strafe'), right: G('strafe_2') },
	run: { forward: G('run_2'), back: G('run'), left: G('strafe_3'), right: G('strafe_4') },
	runFrom: 2.4,
	idle: IDLES,
	idleFor: 7
})

const has = (buffs: readonly string[] | undefined, buff: string) => buffs?.includes(buff) ?? false

/** How much bigger than life Adam is drawn, to be seen from a strategy game's height */
const SIZE = 1.25

const adamLook: UnitLook = {
	height: 2.6,
	shapes: [],
	model: {
		src: 'adam/adam.glb',
		scale: SIZE,
		stride: 3.9,
		animations: { idle: G('idle'), walk: G('walk'), attack: G('slash'), death: DEATHS[0] },
		// clips melt into each other, quicker into a flinch and a swing than between walks and idles
		blends: [
			{ seconds: 0.25 },
			...FLINCHES.map((to) => ({ to, seconds: 0.1 })),
			...SWINGS.map((to) => ({ to, seconds: 0.12 })),
			{ to: G('jump_attack'), seconds: 0.08 }
		],
		points: { sword: { at: 'mixamorig:RightHand', offset: [0, 0.06, 0.02], turn: [0, 0, Math.PI / 2], scale: 0.75 } },
		hold: [{ src: 'gear/sword_2handed_color.glb', at: 'sword' }]
	},
	// Iron Hide: his guard up while he stands, walking slow while he moves
	loop: (entity, motion) => (has(entity.state.buffs, ADAM_BUFF.adamHidden) && !motion.walking ? G('blocking') : moves(entity, motion)),
	attacks: [{ clip: SWINGS, order: 'random', crit: G('slash_3'), trail: { color: [0.9, 0.9, 1], width: 0.22 } }],
	// Cleaving Blow's swing: his biggest
	attackClip: (entity) => (has(entity.state.buffs, ADAM_BUFF.adamCleaving) ? G('jump_attack') : undefined),
	casts: {
		[ADAM_ABILITY.adamIronHide]: { clip: G('blocking_2') },
		[ADAM_ABILITY.adamBerserk]: { clip: G('power_up'), fx: 'glow' }
	},
	onHit: () => ({ clip: FLINCHES, flash: [1, 0.85, 0.75] }),
	onDeath: () => ({ clip: DEATHS[Math.floor(Math.random() * DEATHS.length)] }),
	// red while berserk, gold while his next blow cleaves
	tintFor: (entity) =>
		has(entity.state.buffs, ADAM_BUFF.adamBerserking)
			? [1.35, 0.8, 0.75]
			: has(entity.state.buffs, ADAM_BUFF.adamCleaving)
				? [1.2, 1.05, 0.75]
				: undefined
}

const RED: [number, number, number] = [0.85, 0.08, 0.06]
const GOLD: [number, number, number] = [1, 0.82, 0.4]
const STEEL: [number, number, number] = [0.6, 0.75, 1]

const abilityLooks: AbilityLooks = {
	[ADAM_BUFF.adamBleeding]: { color: RED, aura: 'glow', options: { shape: 'rise', count: 12 } },
	[ADAM_BUFF.adamCleaving]: { color: GOLD, aura: 'glow', options: { shape: 'rise', streaks: true } },
	[ADAM_BUFF.adamHidden]: { color: STEEL, aura: 'glow', options: { count: 40, shape: 'shell' } },
	[ADAM_BUFF.adamRushing]: { color: [1, 0.6, 0.3], aura: 'glow', options: { count: 16 } },
	[ADAM_BUFF.adamCharging]: { color: [1, 0.6, 0.3], trail: true, fx: 'dust-trail' },
	[ADAM_BUFF.adamBerserking]: { color: [1, 0.25, 0.15], aura: 'glow', options: { shape: 'rise', streaks: true, count: 40 } },
	[ADAM_BUFF.adamStunned]: { color: [1, 1, 0.6], marker: true },
	[ADAM_ABILITY.adamBullRush]: { color: [1, 0.6, 0.3], trail: true, fx: 'dust-trail' },
	[ADAM_ABILITY.adamBerserk]: { color: [1, 0.25, 0.15], style: 'burst', options: { count: 40, shape: 'about' } }
}

const look: GameView<Unit> = presetView({
	units: {
		looks: {
			[ADAM]: adamLook,
			dummy: {
				height: 1.8,
				shapes: [
					{ shape: 'cylinder', size: [0.15, 1.8, 0.15], offset: [0, 0.9, 0], color: [0.45, 0.32, 0.2] },
					{ shape: 'cylinder', size: [0.7, 0.9, 0.7], offset: [0, 1.15, 0], color: [0.78, 0.68, 0.45] },
					{ shape: 'sphere', size: [0.45, 0.45, 0.45], offset: [0, 1.85, 0], color: [0.78, 0.68, 0.45] },
					{ shape: 'box', size: [1.4, 0.12, 0.12], offset: [0, 1.4, 0], color: [0.45, 0.32, 0.2] }
				]
			},
			sparring: {
				height: 1.8,
				model: { src: characters.models.knight, scale: 0.7 },
				shapes: [
					{ shape: 'box', size: [0.62, 1, 0.42], offset: [0, 0.5, 0], color: 'team' },
					{ shape: 'sphere', size: [0.42, 0.42, 0.42], offset: [0, 1.22, 0], color: [0.75, 0.77, 0.8] }
				]
			}
		}
	},
	fx: { abilities: { looks: abilityLooks } },
	// Bull Rush's dash: his slide attack, and dust where he set off
	on: [
		viewListener(adamRushed, ({ id }, client) => {
			client.renderer.kit.playClip(id, G('slide_attack'))
			client.fx.play('dust-trail', { on: id })
		})
	]
})

export const view: GameView<Unit> = liteView(look, { visuals: look.units.looks as Record<string, UnitVisual> })

if (import.meta.hot) import.meta.hot.accept((module) => hotView(import.meta.hot, 'demo', view, module?.view))
