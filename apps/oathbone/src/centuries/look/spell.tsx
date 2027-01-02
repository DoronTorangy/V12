/** One ability of the bar as its key, and what is told of it as the pointer rests there: its cost, its wait, its numbers as they are now and a level on */
import type { AbilitySlot } from '@v12-engine/client'
import { Slot, TipCard } from '@v12-engine/client/hud'
import type { TextSegment } from '@v12-engine/engine'
import { For, type JSX, Show } from 'solid-js'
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
}

/** What the tooltip says. Worked out as it is looked at, and again as the hero grows */
export function SpellTip(props: SpellProps): JSX.Element {
	const slot = () => props.slot
	const at = (level: number) => {
		const tip = props.client.abilityTip(slot().caster, slot().id, level)
		return tip && 'text' in tip ? tip : undefined
	}
	const now = () => at(slot().level)
	/** A level on, for what is learned and can be learned further */
	const next = () => (slot().level > 0 && slot().level < slot().maxLevel ? at(slot().level + 1) : undefined)
	const grows = (of: 'mana' | 'cooldown' | 'range') => {
		const [a, b] = [now()?.[of], next()?.[of]]
		return a === undefined ? undefined : `${short(a)}${b !== undefined && short(b) !== short(a) ? ` → ${short(b)}` : ''}`
	}
	const facts = () =>
		[
			{ glyph: 'mana', text: grows('mana') && `${grows('mana')} mana`, class: 'rc-tip-mana' },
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
		</TipCard>
	)
}

export function Spell(props: SpellProps): JSX.Element {
	const slot = () => props.slot
	return (
		<Slot
			name={slot().name}
			icon={slot().icon}
			glyph={slot().id}
			hotkey={props.hotkey ?? (slot().key || undefined)}
			corner={
				slot().charges !== undefined ? { value: slot().charges!, tone: 'count' } : slot().mana ? { value: slot().mana!, tone: 'mana' } : undefined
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
	)
}
