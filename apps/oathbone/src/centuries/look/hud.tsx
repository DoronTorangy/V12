/**
 * The interface of a match (`design/red-centuries/plan.md`, 7): one low bar in the middle with no frame around it, gold beside it, the clock with what
 * comes next, one's own side's faces. All of it says what the hero is; nothing of the campaign's console is here
 */
import type { AbilitySlot, HudClient, HudWidgetDef } from '@v12-engine/client'
import { abilityText } from '@v12-engine/engine'
import { Bar, BuffRow, Slot, TipCard } from '@v12-engine/client/hud'
import { createSignal, For, type JSX, onCleanup, Show } from 'solid-js'
import { HEROES } from '../heroes/index'
import { SIDE_IDS } from '../numbers'
import type { HeroTold, MatchTold } from '../report'
import { VOW_IDS } from '../vows'
import './hud.css'

declare module '@v12-engine/client' {
	interface HudModelSlots {
		match: MatchTold | undefined
	}
}

type Part = { client: HudClient }
const face = (hero: string) => `/images/folk/${hero}.webp`
const nameOf = (hero: string) => HEROES.find(({ unit }) => unit.id === hero)?.unit.name ?? hero
const told = (client: HudClient) => client.ui.slot('match')
const mine = (client: HudClient) => told(client)?.heroes.find(({ player }) => player === client.session.playerId)

/** Whether a key is held down, for what is only there as long as it is */
function held(client: HudClient, action: string): () => boolean {
	const [down, setDown] = createSignal(false)
	onCleanup(client.keys.on(action, (press) => (setDown(press.down !== false), true)))
	return down
}

function Ability(props: Part & { slot: AbilitySlot; size: 'lg' | 'sm'; hotkey?: string }) {
	const slot = () => props.slot
	/** What it does, its numbers as they are for this hero now */
	const says = () => {
		const hero = props.client.ui.slot('hero')
		const tip = hero && props.client.abilityTip(hero.id, slot().id, slot().level)
		return tip && 'text' in tip ? abilityText(tip.text) : slot().description
	}
	return (
		<Slot
			name={slot().name}
			icon={slot().icon}
			glyph={slot().id}
			hotkey={props.hotkey ?? (slot().key || undefined)}
			corner={slot().mana ? { value: slot().mana!, tone: 'mana' } : undefined}
			cooldown={slot().cooldown}
			seconds={slot().seconds}
			level={slot().passive ? undefined : slot().level}
			maxLevel={slot().maxLevel > 1 ? slot().maxLevel : undefined}
			unlearned={slot().level < 1}
			disabled={slot().disabled}
			passive={slot().passive}
			active={slot().aiming}
			learnable={slot().learnable}
			size={props.size}
			tip={() => (
				<TipCard name={slot().name} icon={slot().icon}>
					{says()}
				</TipCard>
			)}
			onPress={() => props.client.controller.press(`ability:${slot().id}`)}
			onLearn={() => props.client.controller.learn(slot().id)}
			onHover={(over) => props.client.controller.hover(over ? slot().id : undefined)}
		/>
	)
}

/** The bar: what the hero can do over its health and mana, and what it carries */
function HeroBar({ client }: Part): JSX.Element {
	const hero = () => client.ui.slot('hero')
	const innate = () => hero()?.innate.filter(({ passive }) => passive) ?? []
	const vow = () => hero()?.innate.filter(({ id }) => VOW_IDS.includes(id)) ?? []
	return (
		<Show when={hero()} fallback={<Fallen client={client} />}>
			{(now) => (
				<section class='rc-bar' data-rc-bar aria-label={now().name}>
					<div class='rc-buffs'>
						<BuffRow buffs={now().buffs} />
					</div>
					<div class='rc-level' title={`Level ${now().level}`} style={{ '--xp': now().xp }}>
						<b>{now().level}</b>
					</div>
					<div class='rc-middle'>
						<div class='rc-keys'>
							<For each={innate()}>{(slot) => <Ability client={client} slot={slot} size='sm' />}</For>
							<For each={now().abilities}>{(slot) => <Ability client={client} slot={slot} size='lg' />}</For>
							<For each={vow()}>{(slot) => <Ability client={client} slot={slot} size='sm' hotkey='D' />}</For>
						</div>
						<Bar
							value={now().health}
							max={now().maxHealth}
							extra={now().shield ? { value: now().shield } : undefined}
							tone='health'
							size='lg'
							ticks={100}
							name='Health'
							label={`${now().health} / ${now().maxHealth}`}
						/>
						<Bar value={now().mana} max={now().maxMana} tone='mana' size='md' name='Mana' label={`${now().mana} / ${now().maxMana}`} />
					</div>
					<Show when={now().meter}>
						{(meter) => (
							<div class='rc-meter' title={meter().name} data-rc-meter>
								<For each={Array.from({ length: meter().max })}>{(_, i) => <i classList={{ 'rc-full': i() < meter().value }} />}</For>
							</div>
						)}
					</Show>
					<div class='rc-items'>
						<For each={now().items}>
							{(item, i) => (
								<Show when={item} fallback={<span class='rc-empty'>{i() + 1}</span>}>
									{(item) => (
										<Slot
											name={item().name}
											icon={item().icon}
											glyph={item().item}
											label={item().icon ? undefined : item().name.slice(0, 2)}
											hotkey={String(i() + 1)}
											cooldown={item().cooldown}
											seconds={item().seconds}
											passive={!item().usable}
											size='sm'
											tip={`${item().name}. ${item().description ?? ''}`}
											onPress={() => client.controller.useItem(item().id)}
										/>
									)}
								</Show>
							)}
						</For>
					</div>
					<button type='button' class='rc-gold' classList={{ 'rc-near': now().shop }} onClick={() => client.controller.toggleShop()}>
						<b>{Math.floor(now().money.amount)}</b>
						<span>{now().shop ? `Shop (${client.keys.key('hero.shop')})` : 'gold'}</span>
					</button>
				</section>
			)}
		</Show>
	)
}

/** What stands in the bar's place while one is down */
function Fallen({ client }: Part): JSX.Element {
	return (
		<Show when={mine(client)?.back}>
			{(back) => (
				<section class='rc-bar rc-fallen' data-rc-fallen>
					<span>Back in</span> <b>{back()}</b>
					<Show when={told(client)?.buyback}>
						{(price) => (
							<button
								type='button'
								class='rc-buyback'
								data-rc-buyback
								disabled={(client.ui.resources().amounts.find(({ id }) => id === 'gold')?.amount ?? 0) < price()}
								onClick={() => client.keys.press('rc.buyback')}
							>
								Come back now ({client.keys.key('rc.buyback')}): {price()} gold
							</button>
						)}
					</Show>
				</section>
			)}
		</Show>
	)
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const ROADS: Record<string, string> = { salt: 'Salt Road', gallows: 'Gallows Road', ash: 'Ash Road' }
function doorSaid(door: NonNullable<MatchTold['door']>, side?: string): string {
	if (door.phase === 'soon') return `The Last Door opens in ${door.in}`
	const ours = door.side === side
	if (door.phase === 'open') return ours ? `Walk into an arch, and the Host takes that lane: ${door.in}` : `The Last Door is open to them: ${door.in}`
	if (!door.side) return `The Last Door burns: stand by it. ${door.in}`
	return `${ours ? 'Your side opens' : 'They open'} the Last Door: ${Math.round((door.part ?? 0) * 100)}%`
}
const BONE_NAMES = { salt: 'Salt Bone', ember: 'Ember Bone', storm: 'Storm Bone', dusk: 'Dusk Bone' }
/** What to do about each guardian, in a few words */
const TRICKS = {
	salt: 'put out its lantern',
	ember: 'heat it, then lead it into the river',
	storm: 'when marked, stand by a mast',
	dusk: 'carry the lamp to the true one'
}
function boneSaid(bone: NonNullable<MatchTold['bone']>, side?: string): string {
	const name = BONE_NAMES[bone.kind]
	// (the screen has the far end of z at the top)
	const where = bone.z > 64 ? 'upper pit' : 'lower pit'
	if (bone.phase === 'soon') return `The ${name} wakes in the ${where} in ${clock(bone.in ?? 0)}`
	if (bone.phase === 'guarded') return `${name}, ${where}: ${TRICKS[bone.kind]}`
	if (bone.phase === 'loose') return `The ${name} lies on the ground: ${bone.in}`
	return bone.side === side ? `Your side carries the ${name} home` : `They carry the ${name} home`
}
const NEXT: Record<MatchTold['next']['what'], string> = { wave: 'first wave', night: 'night', dawn: 'dawn' }

function Clock({ client }: Part): JSX.Element {
	return (
		<Show when={told(client)}>
			{(match) => (
				<div class='rc-clock' data-rc-clock>
					<b class='rc-sworn'>{match().kills.sworn}</b>
					<div>
						<strong>{clock(match().time)}</strong>
						<small>{match().next.in ? `${NEXT[match().next.what]} in ${clock(match().next.in)}` : 'the Long Night'}</small>
					</div>
					<b class='rc-forsworn'>{match().kills.forsworn}</b>
					<div class='rc-news'>
						<Show when={match().door}>
							{(door) => (
								<p class='rc-bone' data-rc-door>
									{doorSaid(door(), mine(client)?.side)}
								</p>
							)}
						</Show>
						<Show when={match().gaol}>
							{(gaol) => (
								<p class='rc-bone' data-rc-gaol>
									The Gaol walks the river: {Math.round(gaol().health * 100)}%
								</p>
							)}
						</Show>
						<Show when={match().bone}>
							{(bone) => (
								<p class='rc-bone' data-rc-bone>
									{boneSaid(bone(), mine(client)?.side)}
								</p>
							)}
						</Show>
						<Show when={!match().bone && match().dead}>
							{(dead) => (
								<p classList={{ 'rc-against': dead().against === mine(client)?.side }} data-rc-dead>
									{dead().size} dead gather on the {ROADS[dead().lane] ?? 'lane'}, against {dead().against === mine(client)?.side ? 'you' : 'them'}
								</p>
							)}
						</Show>
					</div>
				</div>
			)}
		</Show>
	)
}

/** One's own side, small, top left: who is hurt, and who is down for how long */
function Friends({ client }: Part): JSX.Element {
	const friends = () => told(client)?.heroes.filter(({ player, side }) => player !== client.session.playerId && side === mine(client)?.side) ?? []
	return (
		<div class='rc-friends'>
			<For each={friends()}>
				{(friend) => (
					<div classList={{ 'rc-down': !!friend.back }} title={`${nameOf(friend.hero)}, ${friend.name}`}>
						<img src={face(friend.hero)} alt={nameOf(friend.hero)} />
						<b>{friend.back || friend.level}</b>
						<i style={{ width: `${(friend.health ?? 0) * 100}%` }} />
						<i class='rc-mana' style={{ width: `${(friend.mana ?? 0) * 100}%` }} />
					</div>
				)}
			</For>
		</div>
	)
}

/** Everybody's numbers, while Tab is held */
function Scores({ client }: Part): JSX.Element {
	const shown = held(client, 'rc.scores')
	const row = (hero: HeroTold) => (
		<tr classList={{ 'rc-me': hero.player === client.session.playerId }}>
			<td>
				<img src={face(hero.hero)} alt='' /> {nameOf(hero.hero)} <small>{hero.name}</small>
			</td>
			<td>{hero.level}</td>
			<td>
				{hero.kills} / {hero.deaths} / {hero.assists}
			</td>
			<td>{hero.minions}</td>
			<td>{hero.back || ''}</td>
		</tr>
	)
	return (
		<Show when={shown() && told(client)}>
			{(match) => (
				<div class='rc-scores' data-rc-scores>
					<For each={SIDE_IDS}>
						{(side) => (
							<table class={`rc-${side}`}>
								<thead>
									<tr>
										<th>{side === 'sworn' ? 'The sworn' : 'The forsworn'}</th>
										<th>Level</th>
										<th>Kills / deaths / assists</th>
										<th>Minions</th>
										<th>Back in</th>
									</tr>
								</thead>
								<tbody>
									<For each={match().heroes.filter((hero) => hero.side === side)}>{row}</For>
								</tbody>
							</table>
						)}
					</For>
				</div>
			)}
		</Show>
	)
}

/** The hero's own numbers, while C is held */
function Numbers({ client }: Part): JSX.Element {
	const shown = held(client, 'rc.numbers')
	return (
		<Show when={shown() && client.ui.slot('hero')}>
			{(hero) => (
				<dl class='rc-numbers'>
					<For each={hero().stats}>
						{(stat) => (
							<>
								<dt>{stat.label}</dt>
								<dd>{stat.value}</dd>
							</>
						)}
					</For>
				</dl>
			)}
		</Show>
	)
}

/** The shop: every item on one page, the great ones with what they are made of */
/** The shelves of the shop, by the word its items carry: what somebody wants is on one of them, whole */
const SHELVES = { attack: 'Attack', magic: 'Magic', defence: 'In front', team: 'For the team', boots: 'Boots', used: 'Used up' } as const
type Shelf = keyof typeof SHELVES
const SHELF_OF = { attack: 'attack', magic: 'magic', sturdy: 'defence' } as const

function Shop({ client }: Part): JSX.Element {
	const own = (): Shelf => SHELF_OF[HEROES.find(({ unit }) => unit.id === mine(client)?.hero)?.build ?? 'attack']
	const [picked, pick] = createSignal<Shelf>()
	const shelf = () => picked() ?? own()
	return (
		<Show when={client.ui.slot('shop')}>
			{(shop) => {
				const on = (great: boolean) =>
					shop().items.filter((item) => item.tags.some(({ id }) => id === shelf()) && (item.tier === 'legendary') === great)
				const named = (id: string) => shop().items.find((item) => item.id === id)?.name ?? id
				return (
					<section class='rc-shop' data-rc-shop aria-label='Shop'>
						<header>
							<h2>Shop</h2>
							<b>{Math.floor(shop().money.amount)} gold</b>
							<button type='button' onClick={() => client.controller.toggleShop()}>
								Close
							</button>
						</header>
						<nav>
							<For each={Object.keys(SHELVES) as Shelf[]}>
								{(each) => (
									<button type='button' aria-pressed={each === shelf()} onClick={() => pick(each)}>
										{SHELVES[each]}
									</button>
								)}
							</For>
						</nav>
						<For each={[true, false]}>
							{(great) => (
								<Show when={on(great).length}>
									<Show when={shelf() !== 'used'}>
										<h3>{great ? 'Great items' : shelf() === 'boots' ? 'To begin with' : 'Parts'}</h3>
									</Show>
									<div>
										<For each={on(great)}>
											{(item) => (
												<button
													type='button'
													data-item={item.id}
													disabled={!item.affordable || !!item.blocked}
													onClick={() => client.controller.buy(item.id)}
												>
													<strong>{item.name}</strong>
													<b>{item.price}</b>
													<p>{item.description}</p>
													<Show when={item.from.length}>
														<small>{item.from.map(named).join(' + ')}</small>
													</Show>
												</button>
											)}
										</For>
									</div>
								</Show>
							)}
						</For>
						<Show when={shop().undo}>
							{(undo) => <button type='button' class='rc-undo' onClick={() => client.controller.undoBuy()}>{`Take back ${undo().name}`}</button>}
						</Show>
					</section>
				)
			}}
		</Show>
	)
}

const over = (id: string, order: number, component: HudWidgetDef['component']): HudWidgetDef => ({
	id,
	place: 'over-map',
	order,
	section: false,
	// (over all of the map, and clicks go through where nothing is drawn)
	style: 'inset: 0; pointer-events: none',
	component
})

export const widgets: HudWidgetDef[] = [
	over('rc.clock', 20, Clock),
	over('rc.friends', 30, Friends),
	over('rc.bar', 170, HeroBar),
	over('rc.numbers', 180, Numbers),
	over('rc.shop', 190, Shop),
	over('rc.scores', 200, Scores)
]
