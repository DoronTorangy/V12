/** The low bar in the middle: the hero's face with their level, what they can do over their health and mana, what they carry and their gold */
import type { HeroPanelInfo } from '@v12-engine/client'
import { Bar, BuffRow } from '@v12-engine/client/hud'
import { KeyText } from '@v12-engine/client/kit'
import { createMemo, Index, type JSX, Show } from 'solid-js'
import { partOf } from '../client/kit'
import { resourceOf } from '../resources'
import { VOW_IDS } from '../vows'
import { comingBack } from './back'
import { Sign } from './faces'
import { goTo } from './hand'
import { itemIcon } from './icons'
import { itemOf } from './item'
import { Pack } from './pack'
import { keyOr } from './pad'
import { ON_KEYS, Passive } from './passive'
import { ResourceBar } from './resource'
import { toggleShop } from './shop'
import { Spell } from './spell'
import { Stats } from './stats'
import { face, mine, type Part, told } from './told'
import './bar.css'

/** Under so much of their health a hero is in danger */
export const LOW = 0.3

/** What the hero carries while down, as they trade and move it then too (`report.ts`) */
const bagOf = (bag: NonNullable<NonNullable<ReturnType<typeof told>>['down']>['bag']): HeroPanelInfo['items'] =>
	bag.map((one) => one && { ...one, name: itemOf(one.item).name, icon: itemIcon(one.item), cooldown: 0, seconds: 0, usable: false })
/** The hero as last told: nobody is in hand while they are down, and the bar stands all the same */
const heroOf = ({ client }: Part) =>
	createMemo<HeroPanelInfo | undefined>((before) => {
		const hero = client.ui.slot('hero')
		if (hero || !before) return hero ?? undefined
		const bag = told(client)?.down?.bag
		// (a point waits until they stand)
		const abilities = before.abilities.map((slot) => ({ ...slot, learnable: false }))
		return { ...before, health: 0, shield: 0, buffs: [], shop: false, abilities, ...(bag && { items: bagOf(bag) }) }
	})

function Portrait(props: Part & { hero: HeroPanelInfo }): JSX.Element {
	const { back, to } = comingBack(props.client)
	const grass = () => mine(props.client)?.grass
	return (
		<button
			type='button'
			class='rc-portrait'
			classList={{ 'rc-down': back() > 0, 'rc-in-danger': !back() && props.hero.health < props.hero.maxHealth * LOW }}
			style={{ '--part': props.hero.xp, '--to': to() }}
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
						{/* (slipping through a wave is how a hero walks, and nothing to be told of) */}
						<BuffRow buffs={now().buffs.filter(({ id }) => id !== 'rc.slips' && !ON_KEYS.has(id))} />
					</div>
					<Stats client={client} hero={now()} />
					<Portrait client={client} hero={now()} />
					<div class='rc-middle'>
						{/* by place and not by what stands there: a key made anew under the pointer would take its tooltip with it */}
						<div class='rc-keys'>
							<Index each={innate()}>{(slot) => <Passive client={client} hero={now()} slot={slot()} />}</Index>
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
						<ResourceBar hero={now()} />
					</div>
					{/* (shells are under his health) */}
					<Show when={resourceOf(partOf(now().typeId).unit).scheme !== 'shells' && now().meter}>
						{(meter) => (
							<div class='rc-meter' data-tip={`${meter().name}: ${meter().value} of ${meter().max}`} data-rc-meter>
								<Index each={Array.from({ length: meter().max })}>{(_, i) => <i classList={{ 'rc-full': i < meter().value }} />}</Index>
							</div>
						)}
					</Show>
					<div class='rc-pack'>
						<Pack client={client} hero={now()} />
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
