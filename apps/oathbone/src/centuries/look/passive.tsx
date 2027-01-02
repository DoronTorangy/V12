/** What a hero is always, as a small key at the left of their abilities: how far it has come, how long until it does it again, and lit while it is about to */
import type { HeroPanelInfo } from '@v12-engine/client'
import { createEffect, createMemo, createSignal, type JSX, on, onCleanup } from 'solid-js'
import { Spell } from './spell'
import type { Part } from './told'
import './passive.css'

interface Live {
	/** The buff whose stacks it counts, and how many make it ready */
	counts?: string
	ready?: number
	/** The most there can be: told as `2 of 4` */
	of?: number
	/** What is counted, in the tooltip */
	called?: string
	/** The buff it has while it is ready, for one that is or is not */
	lit?: string
	/** The buff it waits for, and its seconds: a sweep over the key */
	waits?: { buff: string; seconds?: number }
	/** A share it comes to just now */
	share?: { now: (hero: HeroPanelInfo) => number; ready: number; called: string }
}

/** By the passive's id. Who is not here does the same all the while, or to others: their tooltip says it */
const LIVE: Record<string, Live> = {
	ballast: { share: { now: ({ health, maxHealth }) => 0.4 * (1 - Math.min(health / maxHealth, 1)), ready: 0.2, called: 'harder blows' } },
	bankedcoals: { counts: 'rc.coals', ready: 1, of: 4, called: 'coals' },
	longroad: { counts: 'rc.longroad', ready: 10, of: 10, called: 'of his run' },
	// (the shells themselves are under his health)
	twobarrels: { waits: { buff: 'rc.loading' } },
	foursons: { counts: 'rc.foursons', ready: 3, of: 3, called: 'beats, and the next falls twice' },
	shortfuse: { counts: 'rc.fuse', ready: 3, of: 3, called: 'before the one that drops a charge' },
	stillair: { lit: 'rc.stillair' },
	markedstock: { counts: 'rc.notch', ready: 3, of: 3, called: 'notches, and the next shot hits twice as hard' },
	curtain: { counts: 'rc.curtain', ready: 2, of: 2, called: 'attacks before the one through armor' },
	lurelight: { waits: { buff: 'rc.lurerests', seconds: 8 } },
	stapled: { waits: { buff: 'rc.chipped', seconds: 2 } },
	countedhouses: { counts: 'rc.counted', ready: 1, of: 5, called: 'who fell near him' },
	anothername: { counts: 'rc.name', ready: 1, of: 15, called: 'names' }
}
/** Buffs the key tells of, which the row of them over the bar leaves out */
export const ON_KEYS: ReadonlySet<string> = new Set(
	Object.values(LIVE).flatMap(({ counts, lit, waits }) => [counts, lit, waits?.buff].filter((id): id is string => !!id))
)

export function Passive(props: Part & { hero: HeroPanelInfo; slot: HeroPanelInfo['innate'][number] }): JSX.Element {
	const live = (): Live => LIVE[props.slot.id] ?? {}
	const carried = (id: string | undefined) => (id ? props.hero.buffs.find((buff) => buff.id === id) : undefined)
	// The seconds come whole. Between two of them the sweep goes on by the clock of the screen, and never further than the next
	const [part, setPart] = createSignal(0)
	const told = createMemo(() => carried(live().waits?.buff)?.seconds ?? 0)
	let whole = 0
	createEffect(
		on(told, (left, before) => {
			if (!left) return setPart(0)
			if (!before || left > before) whole = live().waits?.seconds ?? left
			const since = performance.now()
			let frame = 0
			const step = () => {
				const gone = Math.min((performance.now() - since) / 1000, 1)
				setPart(Math.min((left - gone) / whole, 1))
				if (gone < 1) frame = requestAnimationFrame(step)
			}
			step()
			onCleanup(() => cancelAnimationFrame(frame))
		})
	)
	const state = createMemo(() => {
		const { counts, ready = 1, of, called, lit, waits, share } = live()
		// (one alone is told without a number)
		const many = counts ? (carried(counts)?.stacks ?? (carried(counts) ? 1 : 0)) : undefined
		const now = share?.now(props.hero)
		const waiting = carried(waits?.buff)
		const left = waiting?.seconds ?? 0
		return {
			count: many || undefined,
			text: now !== undefined && now >= 0.01 ? `${Math.round(now * 100)}%` : undefined,
			lit: many !== undefined ? many >= ready : lit ? !!carried(lit) : now !== undefined && now >= share!.ready,
			waiting: !!waiting,
			seconds: left,
			says:
				many !== undefined
					? `Now: ${many} of ${of} ${called}`
					: now !== undefined
						? `Now: ${Math.round(now * 100)}% ${share!.called}`
						: waits
							? waiting
								? left
									? `Again in ${left} s`
									: 'Loading'
								: 'Ready'
							: lit
								? carried(lit)
									? 'Ready'
									: 'Not ready yet'
								: undefined
		}
	})
	return (
		<div class='rc-passive' classList={{ 'rc-lit': state().lit }} data-rc-passive={props.slot.id} data-lit={state().lit || undefined}>
			<Spell
				client={props.client}
				slot={{ ...props.slot, cooldown: part(), seconds: state().seconds }}
				size='sm'
				kind='Passive'
				corner={state().text ?? state().count}
				says={state().says}
			/>
			<span class='rc-passive-tag'>Passive</span>
		</div>
	)
}
