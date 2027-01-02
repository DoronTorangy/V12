/** One ability of the bar as its key, and what is told of it as the pointer rests there: its cost, its wait, its numbers as they are now and a level on */
import type { AbilitySlot } from '@v12-engine/client'
import { Slot, TipCard } from '@v12-engine/client/hud'
import { at, type TextSegment } from '@v12-engine/engine'
import { createEffect, createSignal, For, type JSX, on, onCleanup, Show } from 'solid-js'
import { shineOn } from './shine'
import type { Part } from './told'

const short = (value: number) => String(Math.abs(value) >= 20 ? Math.round(value) : Math.round(value * 10) / 10)
type Value = Exclude<TextSegment, string>
const valueOf = (segment: TextSegment | undefined): number | undefined => (segment && typeof segment !== 'string' ? segment.value.total : undefined)

/** A number of it, and what it is a level on where that is another */
function Much(props: { now: Value; next?: TextSegment }) {
	const unit = () => props.now.value.unit ?? ''
	const next = () => valueOf(props.next)
	return (
		<>
			<b class='rc-much'>
				{short(props.now.value.total)}
				{unit()}
			</b>
			<Show when={next() !== undefined && short(next()!) !== short(props.now.value.total)}>
				<span class='rc-much-next'>
					{' → '}
					{short(next()!)}
					{unit()}
				</span>
			</Show>
		</>
	)
}

export interface SpellProps extends Part {
	slot: AbilitySlot
	size: 'lg' | 'md' | 'sm'
	hotkey?: string
	/** What kind of thing it is, where it is not one of the four */
	kind?: string
	/** What stands in its corner in the place of what it costs */
	corner?: string | number
	/** How it is with it just now, in a line under its words */
	says?: string
}

/** What it takes of another thing than mana: energy */
function costOf({ client, slot }: SpellProps): { much: number; name: string } | undefined {
	const { registry } = client.session
	const [pool, much] = Object.entries(registry.ability(slot.id).cost ?? {})[0] ?? []
	return pool ? { much: at(much, Math.max(slot.level, 1)), name: pool } : undefined
}

/** What the tooltip says. Worked out as it is looked at, and again as the hero grows */
export function SpellTip(props: SpellProps): JSX.Element {
	const slot = () => props.slot
	const tipAt = (level: number) => {
		const tip = props.client.abilityTip(slot().caster, slot().id, level)
		return tip && 'text' in tip ? tip : undefined
	}
	const now = () => tipAt(slot().level)
	/** A level on, for what is learned and can be learned further */
	const next = () => (slot().level > 0 && slot().level < slot().maxLevel ? tipAt(slot().level + 1) : undefined)
	const grows = (of: 'mana' | 'cooldown' | 'range') => {
		const [a, b] = [now()?.[of], next()?.[of]]
		return a === undefined ? undefined : `${short(a)}${b !== undefined && short(b) !== short(a) ? ` → ${short(b)}` : ''}`
	}
	const paid = () => costOf(props)
	const facts = () =>
		[
			{ glyph: 'mana', text: grows('mana') && `${grows('mana')} mana`, class: 'rc-tip-mana' },
			{ glyph: 'mana', text: paid() && `${paid()!.much} ${paid()!.name}`, class: 'rc-tip-energy' },
			{ glyph: 'cooldown', text: grows('cooldown') && `${grows('cooldown')} s` },
			{ glyph: 'range', text: grows('range') && `${grows('range')} range` }
		].filter((fact): fact is { glyph: string; text: string; class?: string } => !!fact.text)
	const kind = () =>
		props.kind ??
		(slot().passive
			? 'Always on'
			: slot().maxLevel > 1
				? slot().level
					? `Level ${slot().level} of ${slot().maxLevel}`
					: 'Not learned yet'
				: undefined)
	return (
		<TipCard name={slot().name} icon={slot().icon} hotkey={props.hotkey ?? (slot().key || undefined)} kind={kind()} facts={facts()}>
			<Show when={now()?.text.length} fallback={slot().description}>
				<For each={now()!.text}>{(segment, i) => (typeof segment === 'string' ? segment : <Much now={segment} next={next()?.text[i()]} />)}</For>
			</Show>
			<Show when={props.says}>{(says) => <p class='rc-tip-now'>{says()}</p>}</Show>
		</TipCard>
	)
}

/** What is heard as a point goes into an ability, and how long its key shines */
const GREW = { sound: 'ability-upgrade', volume: 0.85, ms: 1000 }

/** Counts up as the ability goes up a level in front of the player. Another ability or another hero in its place, or one seen for the first time, is none */
function grown(props: SpellProps): () => number {
	const [times, setTimes] = createSignal(0)
	let timer: ReturnType<typeof setTimeout> | undefined
	onCleanup(() => clearTimeout(timer))
	createEffect(
		on(
			() => ({ of: `${props.slot.caster} ${props.slot.id}`, level: props.slot.level }),
			(now, before) => {
				if (!before || now.of !== before.of || now.level <= before.level || props.slot.maxLevel < 2) return
				const { client } = props
				client.sounds?.play(GREW.sound, undefined, GREW.volume, 0, 'interface')
				shineOn(client.state, props.slot.caster)
				setTimes((times) => times + 1)
				clearTimeout(timer)
				timer = setTimeout(() => setTimes(0), GREW.ms)
			}
		)
	)
	return times
}

export function Spell(props: SpellProps): JSX.Element {
	const slot = () => props.slot
	const times = grown(props)
	return (
		<div class='rc-key' classList={{ 'rc-can-learn': slot().learnable }}>
			<Slot
				name={slot().name}
				icon={slot().icon}
				glyph={slot().id}
				hotkey={props.hotkey ?? (slot().key || undefined)}
				corner={
					props.corner !== undefined
						? { value: props.corner, tone: 'count' }
						: slot().charges !== undefined
							? { value: slot().charges!, tone: 'count' }
							: slot().mana
								? { value: slot().mana!, tone: 'mana' }
								: costOf(props)
									? { value: costOf(props)!.much, tone: 'gold' }
									: undefined
				}
				cooldown={slot().cooldown}
				seconds={slot().seconds}
				level={slot().passive ? undefined : slot().level}
				maxLevel={slot().maxLevel > 1 ? slot().maxLevel : undefined}
				unlearned={slot().level < 1}
				disabled={slot().disabled}
				passive={slot().passive}
				active={slot().aiming}
				charged={slot().charged}
				learnable={slot().learnable}
				size={props.size}
				tip={() => <SpellTip {...props} />}
				onPress={() => props.client.controller.press(`ability:${slot().id}`)}
				onLearn={() => props.client.controller.learn(slot().id)}
				onHover={(over) => props.client.controller.hover(over ? slot().id : undefined)}
			/>
			<Show when={times()} keyed>
				<span class='rc-grew' aria-hidden='true' data-rc-grew />
			</Show>
		</div>
	)
}
