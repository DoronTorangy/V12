import { type HeroPortrait, type ResourceAmount, same, type Ui } from './ui'
import { watch } from './watch'

/**
 * What happens on the HUD, as events (`client.hud.on(name, listener)`): for code that does something when it happens
 * (a sound when a hero levels, a flash when an ability is ready, a hint when supply runs out) rather than draws what is.
 * What is, is the model (`client.ui`), read and followed (`watch`, `snapshot`, `useHud`). Each is worked out from the
 * model as it changes, and only while someone listens to it
 *
 * @beta
 */
export interface HudEvents {
	/** What is selected changed: who, in the HUD's order */
	selection: { ids: readonly number[] }
	/** The type the card is about changed (Tab, a chip): none for nothing selected */
	subgroup: { type: string | undefined }
	/** One of the player's heroes reached a level */
	heroLevel: { hero: number; name: string; level: number }
	/** One of the player's heroes fell */
	heroDied: { hero: number; name: string }
	/** One of the player's heroes came back */
	heroRevived: { hero: number; name: string }
	/** One of the player's heroes has more points to spend than it had */
	points: { hero: number; name: string; points: number }
	/** An ability of the hero whose panel is up came off its cooldown */
	abilityReady: { hero: number; ability: string; name: string }
	/** What the player has changed: every resource, as the bar shows them */
	resources: { amounts: readonly ResourceAmount[] }
	/** The player's supply ran out: as much is used as there is */
	supplyCapped: { used: number; cap: number }
	/** The count of workers with nothing to do changed */
	idleWorkers: { count: number }
	/** Night fell, or day broke */
	dayPhase: { night: boolean }
}

/** A name of a HUD event @beta */
export type HudEventName = keyof HudEvents

/** Listens to the HUD's events: what gives back stops listening @beta */
export type HudEventListener<K extends HudEventName> = (event: HudEvents[K]) => void

type Emit = <K extends HudEventName>(name: K, event: HudEvents[K]) => void

/**
 * What follows the model for one event, and tells it: started when the first listener comes, stopped when the last
 * goes. Each keeps what it saw last, to tell what changed
 */
const WATCHERS: { [K in HudEventName]: (ui: Ui, emit: Emit) => () => void } = {
	// the selection's model is new whenever a unit of it is hurt: told only when who is in it changed
	selection: (ui, emit) => {
		let last = ui.selection().map((item) => item.id)
		return watch(
			() => ui.selection().map((item) => item.id),
			(ids) => {
				if (same(ids, last)) return
				last = ids
				emit('selection', { ids })
			}
		)
	},
	subgroup: (ui, emit) => {
		let last: string | undefined = ui.subgroups().find((group) => group.active)?.id ?? ui.selection()[0]?.typeId
		return watch(
			() => ui.subgroups().find((group) => group.active)?.id ?? ui.selection()[0]?.typeId,
			(type) => {
				if (type === last) return
				last = type
				emit('subgroup', { type })
			}
		)
	},
	heroLevel: (ui, emit) =>
		byHero(ui, (now, before) => now.level > before.level && emit('heroLevel', { hero: now.id, name: now.name, level: now.level })),
	heroDied: (ui, emit) => byHero(ui, (now, before) => before.alive && !now.alive && emit('heroDied', { hero: now.id, name: now.name })),
	heroRevived: (ui, emit) => byHero(ui, (now, before) => !before.alive && now.alive && emit('heroRevived', { hero: now.id, name: now.name })),
	points: (ui, emit) =>
		byHero(ui, (now, before) => now.points > before.points && emit('points', { hero: now.id, name: now.name, points: now.points })),
	abilityReady: (ui, emit) => {
		// the cooldowns of the hero whose panel is up, by ability: ready is from cooling to not
		let hero: number | undefined
		let cooling = new Set<string>()
		const read = () => {
			const panel = ui.slot('hero')
			return { id: panel?.id, cooling: [...(panel?.abilities ?? []), ...(panel?.spells ?? [])].filter((slot) => slot.cooldown > 0) }
		}
		return watch(read, (now) => {
			const next = new Set(now.cooling.map((slot) => slot.id))
			if (now.id === hero && now.id !== undefined) {
				const panel = ui.slot('hero')
				for (const id of cooling) {
					if (next.has(id)) continue
					const slot = [...(panel?.abilities ?? []), ...(panel?.spells ?? [])].find((each) => each.id === id)
					if (slot) emit('abilityReady', { hero: now.id, ability: id, name: slot.name })
				}
			}
			hero = now.id
			cooling = next
		})
	},
	resources: (ui, emit) => {
		let last = ui.resources().amounts
		return watch(
			() => ui.resources().amounts,
			(amounts) => {
				if (same(amounts, last)) return
				last = amounts
				emit('resources', { amounts })
			}
		)
	},
	supplyCapped: (ui, emit) => {
		const capped = () => {
			const { supply, supplyUsed, supplyCap } = ui.resources()
			return supply && supplyCap > 0 && supplyUsed >= supplyCap
		}
		// told as it runs out, not again while it stays out (the bar is rewritten as anything else changes)
		let was = capped()
		return watch(capped, (now) => {
			const ranOut = now && !was
			was = now
			if (!ranOut) return
			const { supplyUsed, supplyCap } = ui.resources()
			emit('supplyCapped', { used: supplyUsed, cap: supplyCap })
		})
	},
	idleWorkers: (ui, emit) =>
		watch(
			() => ui.idleWorkers(),
			(count) => emit('idleWorkers', { count })
		),
	dayPhase: (ui, emit) => {
		let night = ui.clock()?.night
		return watch(
			() => ui.clock()?.night,
			(now) => {
				// a game with no days has no phase to change, and the first word of the clock is not a change
				if (now === undefined || night === undefined || now === night) {
					night = now
					return
				}
				night = now
				emit('dayPhase', { night: now })
			}
		)
	}
}

/** Follows the player's heroes by id, and tells each that was there before what it was then and is now */
function byHero(ui: Ui, tell: (now: HeroPortrait, before: HeroPortrait) => void): () => void {
	let before = new Map((ui.slot('heroes') ?? []).map((hero) => [hero.id, hero]))
	return watch(
		() => ui.slot('heroes') ?? [],
		(heroes) => {
			for (const hero of heroes) {
				const was = before.get(hero.id)
				if (was) tell(hero, was)
			}
			before = new Map(heroes.map((hero) => [hero.id, hero]))
		}
	)
}

/**
 * The HUD's events over its model (`HudEvents`): `on(name, listener)` gives back what stops it. Nothing is followed
 * for an event no one listens to
 *
 * @internal
 */
export function createHudEvents(ui: Ui) {
	const listeners = new Map<HudEventName, Set<(event: never) => void>>()
	const stops = new Map<HudEventName, () => void>()
	const emit: Emit = (name, event) => {
		for (const listener of [...(listeners.get(name) ?? [])]) (listener as (event: unknown) => void)(event)
	}
	return {
		on<K extends HudEventName>(name: K, listener: HudEventListener<K>): () => void {
			let set = listeners.get(name)
			if (!set) listeners.set(name, (set = new Set()))
			set.add(listener as (event: never) => void)
			if (!stops.has(name)) stops.set(name, WATCHERS[name](ui, emit))
			let stopped = false
			return () => {
				if (stopped) return
				stopped = true
				set.delete(listener as (event: never) => void)
				if (set.size) return
				stops.get(name)?.()
				stops.delete(name)
			}
		},
		/** Tells an event to whoever listens, as if it happened: for a game's own HUD to try what it does */
		emit,
		/** Stops following everything: the HUD is gone */
		dispose() {
			for (const stop of stops.values()) stop()
			stops.clear()
			listeners.clear()
		}
	}
}

/** The HUD's events (`createHudEvents`) @internal */
export type HudEventsHub = ReturnType<typeof createHudEvents>
