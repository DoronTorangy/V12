import { For, Show } from 'solid-js'
import type { AbilityValue, TextSegment, ValuePart } from '@v12-engine/engine'
import { formatNumber, STAT_WORDS } from '@v12-engine/engine'
import type { AbilityTip } from '#client/client/abilityTip'
import type { HudClient } from '#client/client/hudClient'
import { Kbd } from '#client/ui/kit/index'
import { useWords } from '#client/ui/words'
import { drop } from './format'

/*
 * The tooltip of an ability: its picture, name, key and level, its cost, cooldown and range, and what it does worked
 * out for its caster now, each value with what it is made of in the colour of the stat (see `client.abilityTip`).
 */

/** The colour of what a stat adds to a value, the way games of this kind colour them */
const STAT_COLOURS: Partial<Record<ValuePart['stat'], string>> = {
	abilityPower: 'text-xp',
	attackDamage: 'text-food',
	bonusAttackDamage: 'text-food',
	health: 'text-health-high',
	mana: 'text-mana',
	armor: 'text-gold',
	magicResist: 'text-progress',
	level: 'text-accent'
}

/** A value, as the tooltip shows it: its total, and what makes it up in the colours of the stats */
function Value(props: { value: AbilityValue }) {
	// the total takes the colour of what adds the most to it
	const biggest = () => [...props.value.parts].sort((a, b) => b.amount - a.amount)[0]
	const words = useWords()
	return (
		<>
			<strong class={biggest() ? (STAT_COLOURS[biggest()!.stat] ?? 'text-foreground') : 'text-foreground'}>
				{formatNumber(props.value.total)}
				{props.value.unit ?? ''}
			</strong>
			<Show when={props.value.parts.length}>
				<span class='text-muted-foreground'>
					{' ('}
					{props.value.base ? formatNumber(props.value.base) : ''}
					<For each={props.value.parts}>
						{(part, index) => (
							<>
								{props.value.base || index() > 0 ? ' + ' : ''}
								<span class={STAT_COLOURS[part.stat] ?? 'text-foreground'}>
									{part.stat === 'level'
										? words.text('ui.ability.perLevel', { amount: formatNumber(part.ratio) })
										: words.text('ui.ability.stat', {
												percent: formatNumber(part.ratio * 100),
												stat: words.textOr(`ui.ability.stat.${part.stat}`, STAT_WORDS[part.stat] ?? part.stat)
											})}
								</span>
							</>
						)}
					</For>
					{')'}
				</span>
			</Show>
		</>
	)
}

/** What an ability does, its values among its words */
export function AbilityText(props: { text: readonly TextSegment[] }) {
	return <For each={props.text}>{(segment) => (typeof segment === 'string' ? segment : <Value value={segment.value} />)}</For>
}

/** The inside of an ability's tooltip, from what `client.abilityTip` gives: the HUD's, or what the game built */
export function AbilityTooltip(props: {
	client: HudClient
	caster: number
	id: string
	level: number
	extra?: Parameters<HudClient['abilityTip']>[3]
}) {
	const made = () => props.client.abilityTip(props.caster, props.id, props.level, props.extra)
	return (
		<Show when={made()} keyed>
			{(tip) => (tip instanceof Node ? tip : <TipBody tip={tip} />)}
		</Show>
	)
}

function TipBody(props: { tip: AbilityTip }) {
	const tip = () => props.tip
	const words = useWords()
	return (
		<span class='grid w-[300px] gap-1.5'>
			<span class='flex items-center gap-2'>
				<Show when={tip().icon}>{(icon) => <img src={icon()} alt='' class='size-9 flex-none border border-shade object-cover' />}</Show>
				<span class='grid flex-1 leading-tight'>
					<strong class='font-display text-[16px] font-bold text-accent'>{tip().name}</strong>
					<span class='text-[12px] text-muted-foreground'>
						{tip().passive
							? words.text('ui.ability.passive')
							: tip().level === 0
								? words.text('ui.ability.notLearned')
								: tip().maxLevel > 1
									? words.text('card.learn.level', { level: tip().level, max: tip().maxLevel })
									: words.text('ui.ability.ability')}
					</span>
				</span>
				<Show when={tip().hotkey}>{(key) => <Kbd tone='accent'>{key()}</Kbd>}</Show>
			</span>
			<Show when={tip().mana || tip().health || tip().cooldown || tip().range}>
				<span class='flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground'>
					<Show when={tip().mana}>
						{(mana) => (
							<span class='inline-flex items-center gap-1 text-mana'>
								<i class={drop} />
								{formatNumber(mana())}
							</span>
						)}
					</Show>
					<Show when={tip().health}>{(health) => <span class='text-health-low'>♥ {formatNumber(health())}</span>}</Show>
					<Show when={tip().cooldown}>{(cooldown) => <span>⏱ {words.text('ui.ability.seconds', { seconds: formatNumber(cooldown()) })}</span>}</Show>
					<Show when={tip().range}>{(range) => <span>⤳ {formatNumber(range())}</span>}</Show>
					<Show when={tip().castTime}>{(cast) => <span>{words.text('ui.ability.castTime', { seconds: formatNumber(cast()) })}</span>}</Show>
				</span>
			</Show>
			<Show when={tip().text.length}>
				<span class='text-[14px] leading-snug text-foreground'>
					<AbilityText text={tip().text} />
				</span>
			</Show>
			<For each={tip().notes}>{(note) => <span class='text-[12px] text-muted-foreground'>{note}</span>}</For>
		</span>
	)
}
