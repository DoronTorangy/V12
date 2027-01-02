/** What the player's hero keeps up, the way home above all: over the bar, how much of it is done and the seconds still to go */
import type { GameClientApi, HudClient, LiteRendererFactory } from '@v12-engine/client'
import type { AbilityDef } from '@v12-engine/engine'
import { createEffect, createSignal, type JSX, onCleanup, Show } from 'solid-js'
import type { Part } from './told'
import './channel.css'

interface Kept {
	/** Who keeps it up */
	hero: number
	ability: string
	duration: number
	/** The tick it began at: the match's own time, which stands still as the match does */
	began: number
}

/** What is kept up in each game */
const games = new WeakMap<object, ReturnType<typeof createSignal<Kept | undefined>>>()
const keptIn = (state: object) => {
	let kept = games.get(state)
	if (!kept) games.set(state, (kept = createSignal<Kept | undefined>()))
	return kept
}

/** The games in which the player's hero was just put somewhere else, until the view has gone after them (`hand.ts`) */
const landed = new WeakSet<object>()
/** Whether they were since it was last asked: a way home kept up to its end, and not one broken off */
export const justLanded = (state: object): boolean => landed.delete(state)
const carries = ({ effects, channel }: AbilityDef) => [...effects, ...(channel?.finished ?? [])].some(({ type }) => type === 'teleport')

/** Hears of it as it begins and ends. It draws nothing: what happens in a match is told to what draws it, and to nothing of the interface */
export const channels: LiteRendererFactory = ({ state }) => {
	const [kept, setKept] = keptIn(state)
	return {
		sync({ events }) {
			for (const event of events) {
				if (event.type !== 'channel') continue
				const hero = state.get(event.id)
				const own = !!hero?.def.hero && hero.owner === state.playerId
				if (event.on && event.duration && own) setKept({ hero: event.id, ability: event.ability, duration: event.duration, began: state.tick })
				else if (!event.on && kept()?.hero === event.id && kept()?.ability === event.ability) setKept(undefined)
				if (own && !event.on && !event.interrupted && carries(hero.game.ability(event.ability))) landed.add(state)
			}
			// (who fell or is gone keeps nothing up, whether its end was told or not)
			const now = kept()
			if (now && !((state.get(now.hero)?.health ?? 0) > 0)) setKept(undefined)
		},
		frame() {},
		dispose: () => void setKept(undefined)
	}
}

const nameOf = ({ session: { registry } }: HudClient, ability: string) =>
	ability === 'recall' ? 'Going home' : registry.abilities.has(ability) ? registry.ability(ability).name : ''

export function Channel({ client }: Part): JSX.Element {
	// (the client whole: the same one, `hand.ts`)
	const { state, session } = client as unknown as Pick<GameClientApi, 'state' | 'session'>
	const [kept] = state ? keptIn(state) : [() => undefined]
	const [gone, setGone] = createSignal(0)
	createEffect(() => {
		const now = kept()
		if (!now) return
		let frame = 0
		const step = () => {
			setGone(Math.min(Math.max((state.tick - now.began + (session.alpha || 0)) / session.tickRate, 0), now.duration))
			frame = requestAnimationFrame(step)
		}
		step()
		onCleanup(() => cancelAnimationFrame(frame))
	})
	return (
		<Show when={kept()}>
			{(now) => (
				<div class='rc-channel' role='progressbar' aria-label={nameOf(client, now().ability)} data-rc-channel={now().ability}>
					<span>{nameOf(client, now().ability)}</span>
					<b>{(now().duration - gone()).toFixed(1)}</b>
					<i>
						<i style={{ transform: `scaleX(${gone() / now().duration})` }} />
					</i>
				</div>
			)}
		</Show>
	)
}
