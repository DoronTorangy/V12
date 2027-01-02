/** The low bar in the middle: the hero's face with their level, what they can do over their health and mana, what they carry and their gold */
import type { HeroPanelInfo } from '@v12-engine/client'
import { Bar, BuffRow, Slot, TipCard } from '@v12-engine/client/hud'
import { KeyText } from '@v12-engine/client/kit'
import { createMemo, Index, type JSX, Show } from 'solid-js'
import { wordsOf } from '../items'
import { fallenFor } from '../numbers'
import { VOW_IDS } from '../vows'
import { Sign } from './faces'
import { goTo } from './hand'
import { keyOr } from './pad'
import { toggleShop } from './shop'
import { Spell } from './spell'
import { face, mine, type Part } from './told'
import './bar.css'

/** Under so much of their health a hero is in danger */
export const LOW = 0.3

/** The hero as last told: nobody is in hand while they are down, and the bar stands all the same */
const heroOf = ({ client }: Part) =>
	createMemo<HeroPanelInfo | undefined>((before) => client.ui.slot('hero') ?? (before && { ...before, health: 0, shield: 0, buffs: [], shop: false }))

function Portrait(props: Part & { hero: HeroPanelInfo }): JSX.Element {
	const back = () => mine(props.client)?.back ?? 0
	const grass = () => mine(props.client)?.grass
	const left = () => back() / Math.max(fallenFor(props.hero.level), back(), 1)
	return (
		<button
			type='button'
			class='rc-portrait'
			classList={{ 'rc-down': back() > 0, 'rc-in-danger': !back() && props.hero.health < props.hero.maxHealth * LOW }}
			style={{ '--part': back() ? left() : props.hero.xp }}
			aria-label={back() ? `${props.hero.name}, back in ${back()} seconds` : `${props.hero.name}, level ${props.hero.level}`}
			onClick={() => goTo(props.client, mine(props.client)?.id)}
			data-rc-portrait
		>
			<img src={face(props.hero.typeId)} alt='' />
			<Show when={back() > 0}>
				<strong>{back()}</strong>
			</Show>
			<b data-rc-level>{props.hero.level}</b>
			<Show when={grass()}>
				{(how) => (
					<span class={`rc-eye rc-eye-${how()}`}>
						<Sign of={how() === 'hidden' ? 'shut' : 'open'} />
						{how() === 'hidden' ? 'Hidden' : 'Seen'}
					</span>
				)}
			</Show>
		</button>
	)
}

export function HeroBar({ client }: Part): JSX.Element {
	const hero = heroOf({ client })
	const innate = () => hero()?.innate.filter(({ passive }) => passive) ?? []
	const vow = () => hero()?.innate.filter(({ id }) => VOW_IDS.includes(id)) ?? []
	const home = () => hero()?.innate.filter(({ id }) => id === 'recall') ?? []
	return (
		<Show when={hero()}>
			{(now) => (
				<section class='rc-bar' classList={{ 'rc-bar-down': !!mine(client)?.back }} data-rc-bar aria-label={now().name}>
					<div class='rc-buffs'>
						<BuffRow buffs={now().buffs} />
					</div>
					<Portrait client={client} hero={now()} />
					<div class='rc-middle'>
						{/* by place and not by what stands there: a key made anew under the pointer would take its tooltip with it */}
						<div class='rc-keys'>
							<Index each={innate()}>{(slot) => <Spell client={client} slot={slot()} size='sm' />}</Index>
							<Index each={now().abilities}>{(slot) => <Spell client={client} slot={slot()} size='md' />}</Index>
							<span class='rc-between' />
							<Index each={vow()}>
								{(slot) => <Spell client={client} slot={slot()} size='md' hotkey={keyOr(client, 'rc.pad.vow', 'D')} kind='Your vow' />}
							</Index>
							<Index each={home()}>
								{(slot) => <Spell client={client} slot={slot()} size='sm' hotkey={keyOr(client, 'rc.pad.home', slot().key)} kind='The way home' />}
							</Index>
						</div>
						<div class='rc-health'>
							<Bar
								value={now().health}
								max={now().maxHealth}
								extra={now().shield ? { value: now().shield } : undefined}
								tone={now().health < now().maxHealth * LOW ? '#c4382a' : '#57a03c'}
								size='lg'
								ticks={100}
								name='Health'
								label={`${now().health} / ${now().maxHealth}`}
							/>
							<Show when={now().regen.healthRegen}>{(line) => <small>+{line().value}</small>}</Show>
						</div>
						<div class='rc-health'>
							<Bar value={now().mana} max={now().maxMana} tone='#3b82c4' size='md' name='Mana' label={`${now().mana} / ${now().maxMana}`} />
							<Show when={now().regen.manaRegen}>{(line) => <small>+{line().value}</small>}</Show>
						</div>
					</div>
					<Show when={now().meter}>
						{(meter) => (
							<div class='rc-meter' data-tip={`${meter().name}: ${meter().value} of ${meter().max}`} data-rc-meter>
								<Index each={Array.from({ length: meter().max })}>{(_, i) => <i classList={{ 'rc-full': i < meter().value }} />}</Index>
							</div>
						)}
					</Show>
					<div class='rc-pack'>
						<div class='rc-items'>
							<Index each={now().items}>
								{(item, i) => (
									<Show when={item()} fallback={<span class='rc-empty'>{i + 1}</span>}>
										{(item) => (
											<Slot
												name={item().name}
												icon={item().icon}
												glyph={item().item}
												label={item().icon ? undefined : item().name.slice(0, 2)}
												hotkey={item().usable ? keyOr(client, `hero.slot.${i + 1}`, String(i + 1)) : undefined}
												cooldown={item().cooldown}
												seconds={item().seconds}
												size='sm'
												tip={() => (
													<TipCard
														name={item().name}
														icon={item().icon}
														hotkey={item().usable ? keyOr(client, `hero.slot.${i + 1}`, String(i + 1)) : undefined}
													>
														{wordsOf(item().item, mine(client)?.hero) || item().description}
													</TipCard>
												)}
												onPress={() => item().usable && client.controller.useItem(item().id)}
											/>
										)}
									</Show>
								)}
							</Index>
						</div>
						<button
							type='button'
							class='rc-gold'
							classList={{ 'rc-near': now().shop }}
							data-tip={now().shop ? 'Open the shop' : 'Look at the shop. It sells only at home'}
							data-tip-key={client.keys.key('hero.shop')}
							onClick={() => toggleShop(client)}
						>
							<img src='/images/icons/resources/gold.webp' alt='Gold' />
							<b>{Math.floor(client.ui.resources().amounts.find(({ id }) => id === 'gold')?.amount ?? now().money.amount)}</b>
							<span>{now().shop ? 'Shop' : <KeyText text={client.keys.key('hero.shop')} />}</span>
						</button>
					</div>
				</section>
			)}
		</Show>
	)
}

/** What the state of one's own hero does to the whole screen: red at its edge in danger, cool in the tall grass where nobody sees them */
export function Edges({ client }: Part): JSX.Element {
	const danger = createMemo(() => {
		const hero = client.ui.slot('hero')
		return !!hero && hero.health > 0 && hero.health < hero.maxHealth * LOW
	})
	return (
		<>
			<div class='rc-edge rc-edge-danger' classList={{ 'rc-on': danger() }} aria-hidden='true' data-rc-danger={danger() || undefined} />
			<div
				class='rc-edge rc-edge-hidden'
				classList={{ 'rc-on': mine(client)?.grass === 'hidden' }}
				aria-hidden='true'
				data-rc-hidden={mine(client)?.grass}
			/>
		</>
	)
}
