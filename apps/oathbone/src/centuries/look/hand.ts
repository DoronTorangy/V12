/**
 * What the player holds and what they look at. The hero is always in hand: nothing is ever selected away. A click on anybody else is a look at them, whose
 * numbers then stand at the top left; a click on the ground or Escape ends it. A click on a shop that sells to them opens it
 */
import {
	type EntityView,
	type GameClientApi,
	type GameFramePhase,
	type HudClient,
	type IconSet,
	type HudDescribeContext,
	type MinimapLayer
} from '@v12-engine/client'
import { attackStat, inventorySlots, snapshotOf, type Vec2 } from '@v12-engine/engine'
import { HERO_IDS } from '../heroes/index'
import { TRADER } from '../traders'
import { SHOP } from '../units'
import { justLanded } from './channel'
import { setBlow } from './plates'
import { type Held, heldBy } from './resource'
import { openShop } from './shop'
import { pictureOf } from './structures'

type GameState = GameClientApi['state']

/** Whom the player looks at, by their game */
const lookedAt = new WeakMap<GameState, number>()
export const lookAway = (state: GameState): boolean => lookedAt.delete(state)

/** The client whole, for what the interface's part of it leaves out: it is the same one */
const whole = (client: HudClient) => client as unknown as GameClientApi
export const closeLooked = (client: HudClient): boolean => lookAway(whole(client).state)
/** The view goes to one of one's own side */
export function goTo(client: HudClient, id: number | undefined): void {
	const { state, camera } = whole(client)
	const friend = id === undefined ? undefined : state.entities.get(id)
	if (friend) camera.lookAt(friend.pos, { seconds: 0.25 })
}

/** What is told of whom the player looks at, at the top left */
export interface Looked {
	id: number
	type: string
	name: string
	level?: number
	relation: 'self' | 'ally' | 'enemy' | 'neutral'
	health: number
	maxHealth: number
	shield: number
	/** What they pay their abilities with: nothing of it where `max` is 0 */
	held: Held
	stats: { attack: number; speed: number; power: number; armor: number; resist: number; move: number; range: number }
	picture?: string
	/** What it carries, where it can carry anything */
	items?: { id: string; name: string; icon?: string }[]
}
declare module '@v12-engine/client' {
	interface HudModelSlots {
		looked: Looked | undefined
	}
}

/** Describes them, with the pictures the mode has of them and of what they carry */
export const describeLooked =
	(icons: IconSet) =>
	({ state }: HudDescribeContext): Looked | undefined => {
		const id = lookedAt.get(state)
		const entity = id === undefined ? undefined : state.entities.get(id)
		if (!entity || entity.hidden || (entity.health <= 0 && !entity.isResource)) {
			lookedAt.delete(state)
			return undefined
		}
		const { stats } = entity
		const shown = entity.likeness ? entity.game.unit(entity.likeness.type) : entity.def
		return {
			id: entity.id,
			type: shown.id,
			picture: pictureOf(shown.id, entity.owner) ?? icons.portraits?.[shown.id] ?? icons.units?.[shown.id],
			name: entity.state.name && !entity.state.name.includes('.') ? entity.state.name : shown.name,
			...(entity.level !== undefined && { level: entity.level }),
			relation: entity.owner === state.playerId ? 'self' : (state.player(entity.owner).relation as Looked['relation']),
			health: Math.ceil(entity.health),
			maxHealth: Math.round(entity.maxHealth),
			shield: Math.ceil(entity.state.shield ?? 0),
			held: heldBy(entity),
			stats: {
				attack: Math.round(stats.attackDamage ?? 0),
				speed: Math.round((stats.attackSpeed ?? 0) * 100) / 100,
				power: Math.round(stats.abilityPower ?? 0),
				armor: Math.round(stats.armor ?? 0),
				resist: Math.round(stats.magicResist ?? 0),
				move: Math.round((stats.moveSpeed ?? 0) * 80),
				range: Math.round((stats.attackRange ?? 0) * 80)
			},
			...(entity.def.inventory && {
				items: (snapshotOf(entity.state, inventorySlots)?.items ?? []).map((id) => ({ id, name: entity.game.item(id).name, icon: icons.items?.[id] }))
			})
		}
	}

export const ownHero = ({ state }: Pick<GameClientApi, 'state'>): EntityView | undefined => {
	for (const entity of state.entities.values()) if (entity.owner === state.playerId && HERO_IDS.includes(entity.def.id)) return entity
	return undefined
}

/** Seconds the view takes to go to the hero who is back */
const COMES = 0.35
/** Whether the hero stood the last time it was looked, by game: none before it was first seen */
const stood = new WeakMap<GameState, boolean>()

export const inHand: GameFramePhase = {
	name: 'rc.inHand',
	run(_frame, client) {
		const { state, controller } = client
		const hero = ownHero(client)
		const stands = !!hero && hero.health > 0
		// at the start and each time they are back, the view is where they are
		if (stands && !stood.get(state)) client.camera.lookAt(hero.pos, stood.has(state) ? { seconds: COMES, ease: 'outCubic' } : {})
		// and at once where a way home has put them: only that once, the view is the player's again after it
		if (justLanded(state) && stands) client.camera.lookAt(hero.pos)
		if (stands || stood.has(state)) stood.set(state, stands)
		const { selection } = controller
		const other = selection.find((id) => id !== hero?.id)
		const clicked = other === undefined ? undefined : state.entities.get(other)
		const stall = clicked && !state.isEnemy(clicked) && (clicked.def.id === SHOP || clicked.def.id === TRADER) ? clicked : undefined
		if (other !== undefined && !stall) lookedAt.set(state, other)
		if (!stands) {
			if (selection.length) controller.select([])
			if (stall) openShop(client, stall.def.id === TRADER)
			return
		}
		if (selection.length !== 1 || selection[0] !== hero.id) controller.select([hero.id])
		// (after the hero is in hand again: the engine's window is open for who is)
		if (stall) openShop(client, stall.def.id === TRADER)
		const attack = hero.def.attacks?.[0]
		if (attack) setBlow(state, attackStat(hero.stats, attack, 'damage'))
	}
}

/** Where the hero is on the way to: looked for again a few times a second, as they walk */
const AGAIN = 200
const routes = new WeakMap<GameState, { at: number; points: Vec2[] }>()
/** The hero's way on the minimap, to where they were told to go */
export const routeLayer: MinimapLayer = {
	id: 'rc.route',
	at: 'over',
	draw(context, { toMap, client, now }) {
		const hero = ownHero(client)
		const goal = hero && hero.health > 0 ? hero.own?.goal : undefined
		if (!hero || !goal) return void routes.delete(client.state)
		let route = routes.get(client.state)
		if (!route || now - route.at > AGAIN) {
			const found = client.session.findPath(hero.pos, goal, false)
			routes.set(client.state, (route = { at: now, points: found && found.length > 1 ? found.slice(1) : [goal] }))
		}
		const ends = toMap(route.points.at(-1)!.x, route.points.at(-1)!.z)
		const start = toMap(hero.pos.x, hero.pos.z)
		context.beginPath()
		context.moveTo(start.x, start.y)
		for (const point of route.points) {
			const at = toMap(point.x, point.z)
			context.lineTo(at.x, at.y)
		}
		context.lineJoin = 'round'
		for (const [color, width] of [
			['rgb(0 0 0 / 0.7)', 4.5],
			['#f6ecd0', 2]
		] as const) {
			context.strokeStyle = color
			context.lineWidth = width
			context.stroke()
		}
		context.beginPath()
		context.arc(ends.x, ends.y, 4, 0, Math.PI * 2)
		context.fillStyle = '#f6ecd0'
		context.fill()
		context.stroke()
	}
}

/** The hero themself on the minimap, over every other dot, and where the structures stand that are left */
export const selfLayer: MinimapLayer = {
	id: 'rc.self',
	at: 'over',
	draw(context, { toMap, client }) {
		const hero = ownHero(client)
		if (!hero || hero.health <= 0) return
		const at = toMap(hero.pos.x, hero.pos.z)
		context.beginPath()
		context.arc(at.x, at.y, 5.5, 0, Math.PI * 2)
		context.fillStyle = '#7ddc4c'
		context.fill()
		context.lineWidth = 2
		context.strokeStyle = '#10140a'
		context.stroke()
	}
}
