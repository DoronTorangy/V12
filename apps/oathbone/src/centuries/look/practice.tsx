/**
 * What one asks for on the practice field (`../practice.ts`), at the left of the screen: who one is and how far along, what costs nothing, and whom to
 * try it on. Folded up it is one line, and keeps saying what the last blows came to
 */
import type { GameClient } from '@v12-engine/client'
import { cheatCommand, giveCommand, hourCommand, speedCommand } from '@v12-engine/engine/debug'
import { createSignal, For, type JSX, Show } from 'solid-js'
import { type Place, PLACES } from '../heroes/index'
import { LAST_LEVEL } from '../numbers'
import { asCommand, clearCommand, dummyCommand, goCommand, guestCommand, wavesCommand, wholeCommand } from '../practice'
import { vows } from '../vows'
import { ownHero } from './hand'
import { centuriesIcons } from './icons'
import { leavePanel, panelHeld } from './pad'
import { face, mine, type Part, told } from './told'
import './practice.css'

const NAMES: Record<Place, string> = { top: 'Top', jungle: 'Jungle', middle: 'Middle', bottom: 'Bottom', support: 'Support' }
const LEVELS = [1, 6, 11, LAST_LEVEL]
const GOLD = [1000, 5000]
/** The hours the two halves of a day are shown at, and how slow slow is */
const HOURS = { day: 12, night: 0 }
const SLOW = 0.35
/** Seconds a hero's model is waited for before they step in without it */
const WAITS = 4
/** Milliseconds until somebody sent elsewhere is seen there */
const ARRIVES = 150

/** Whether it is unfolded: kept from one visit to the next */
const [open, setOpen] = createSignal(true)

const icons = centuriesIcons.abilities as Record<string, string>
const picture = (id: string) => (icons[id].startsWith('/') ? icons[id] : `/${icons[id]}`)

export function Practice({ client }: Part): JSX.Element {
	const now = () => told(client)?.practice
	const me = () => mine(client)
	const { session, preload } = client as unknown as Partial<Pick<GameClient, 'session' | 'preload'>>
	const send = (command: Parameters<GameClient['session']['send']>[0]) => session!.send(command)
	/** Whom a face that is clicked is for */
	const [asks, setAsks] = createSignal<'me' | 'guest'>()
	const [side, setSide] = createSignal<'foe' | 'friend'>('foe')
	const [fights, setFights] = createSignal(false)
	const toggle = (whom: 'me' | 'guest') => setAsks(asks() === whom ? undefined : whom)

	async function picked(hero: string) {
		const whom = asks()
		setAsks(undefined)
		// (who is not there yet is fetched first: nobody is to step in as a box)
		const there = preload?.call(client, { models: [hero] })
		await Promise.race([Promise.resolve(there).catch(() => {}), new Promise((done) => setTimeout(done, WAITS * 1000))])
		send(whom === 'guest' ? guestCommand.make({ hero, side: side(), fights: fights() }) : asCommand.make({ hero }))
	}
	/** There at once, and the view with them */
	const go = (to: 'home' | 'middle') => {
		send(goCommand.make({ to }))
		setTimeout(() => {
			const hero = ownHero(client as unknown as GameClient)
			if (hero) client.camera.lookAt(hero.pos)
		}, ARRIVES)
	}
	const cheat = (cheat: 'noCooldowns' | 'noManaCosts' | 'invulnerable') => {
		const on = !now()![cheat]
		send(cheatCommand.make({ cheat, on }))
		// (what is being waited for already is ready too)
		if (on && cheat === 'noCooldowns') send(wholeCommand.make({}))
	}
	const Switch = (props: { id: string; name: string; on?: boolean; press: () => void }) => (
		<button type='button' role='switch' class='rc-practice-switch' data-practice={props.id} aria-checked={!!props.on} onClick={() => props.press()}>
			<i aria-hidden='true' />
			{props.name}
		</button>
	)
	const Press = (props: { id: string; name: string; press: () => void; on?: boolean; off?: boolean }) => (
		<button type='button' data-practice={props.id} disabled={props.off} aria-pressed={props.on} onClick={() => props.press()}>
			{props.name}
		</button>
	)
	const Heroes = () => (
		<div class='rc-practice-heroes' data-practice-heroes={asks()}>
			<For each={Object.entries(PLACES) as [Place, (typeof PLACES)[Place]][]}>
				{([place, parts]) => (
					<div>
						<span>{NAMES[place]}</span>
						<For each={parts}>
							{({ unit }) => (
								<button
									type='button'
									data-hero={unit.id}
									title={unit.name}
									aria-label={unit.name}
									aria-pressed={asks() === 'me' && me()?.hero === unit.id}
									onClick={() => void picked(unit.id)}
								>
									<img src={face(unit.id)} alt='' />
								</button>
							)}
						</For>
					</div>
				)}
			</For>
		</div>
	)

	return (
		<Show when={now()}>
			{(told) => (
				<section
					class='rc-practice'
					aria-label='Practice'
					data-rc-practice
					data-pad-scope={panelHeld() ? '' : undefined}
					onKeyDown={(event) => {
						if (!panelHeld() || event.key !== 'Escape') return
						event.preventDefault()
						leavePanel()
					}}
				>
					<header>
						<button type='button' data-practice='fold' aria-expanded={open()} onClick={() => setOpen(!open())}>
							Practice
							<span aria-hidden='true'>{open() ? '−' : '+'}</span>
						</button>
						<output title='What your last blows came to'>
							<b data-practice-dealt>{told().dealt.total}</b> damage
							<small>{told().dealt.second} a second</small>
						</output>
					</header>
					<Show when={open()}>
						<div class='rc-practice-you'>
							<Show when={me()}>{(mine) => <img src={face(mine().hero)} alt='' />}</Show>
							<div>
								<strong>{session?.registry.units.find(me()?.hero ?? '')?.name}</strong>
								<Press id='hero' name='Change hero' on={asks() === 'me'} press={() => toggle('me')} />
							</div>
						</div>
						<Show when={asks() === 'me'}>
							<Heroes />
						</Show>
						<div class='rc-practice-row'>
							<span>Level</span>
							<For each={LEVELS}>
								{(level) => (
									<Press id={`level-${level}`} name={String(level)} on={me()?.level === level} press={() => send(asCommand.make({ level }))} />
								)}
							</For>
						</div>
						<div class='rc-practice-row rc-practice-vows'>
							<span>Vow</span>
							<For each={vows}>
								{({ id, name }) => (
									<button
										type='button'
										data-vow={id}
										title={name}
										aria-label={name}
										aria-pressed={me()?.vow === id}
										onClick={() => send(asCommand.make({ vow: id }))}
									>
										<img src={picture(id)} alt='' />
									</button>
								)}
							</For>
						</div>
						<div class='rc-practice-row'>
							<span>Gold</span>
							<For each={GOLD}>
								{(amount) => <Press id={`gold-${amount}`} name={`+${amount}`} press={() => send(giveCommand.make({ amount }))} />}
							</For>
						</div>
						<div class='rc-practice-switches'>
							<Switch id='noCooldowns' name='No cooldowns' on={told().noCooldowns} press={() => cheat('noCooldowns')} />
							<Switch id='noManaCosts' name='Free mana' on={told().noManaCosts} press={() => cheat('noManaCosts')} />
							<Switch id='invulnerable' name='Take no harm' on={told().invulnerable} press={() => cheat('invulnerable')} />
							<Switch id='waves' name='Minions' on={told().waves} press={() => send(wavesCommand.make({ on: !told().waves }))} />
							<Switch
								id='night'
								name='Night'
								on={told().night}
								press={() => send(hourCommand.make({ hour: told().night ? HOURS.day : HOURS.night }))}
							/>
							<Switch
								id='slow'
								name='Slow motion'
								on={told().speed < 1}
								press={() => send(speedCommand.make({ speed: told().speed < 1 ? 1 : SLOW }))}
							/>
						</div>
						<div class='rc-practice-row'>
							<Press id='whole' name='Heal and ready' press={() => send(wholeCommand.make({}))} />
							<Press id='home' name='To the shop' press={() => go('home')} />
							<Press id='middle' name='To the middle' press={() => go('middle')} />
						</div>
						<h3>Somebody to try it on</h3>
						<div class='rc-practice-row'>
							<Press id='dummy' name='Dummy' press={() => send(dummyCommand.make({}))} />
							<Press id='guest' name='Hero' on={asks() === 'guest'} press={() => toggle('guest')} />
							<Press id='clear' name='Remove all' off={!told().dummies && !told().guests} press={() => send(clearCommand.make({}))} />
						</div>
						<Show when={asks() === 'guest'}>
							<div class='rc-practice-row rc-practice-pair'>
								<Press id='foe' name='Enemy' on={side() === 'foe'} press={() => setSide('foe')} />
								<Press id='friend' name='Friend' on={side() === 'friend'} press={() => setSide('friend')} />
								<Press id='still' name='Stands still' on={!fights()} press={() => setFights(false)} />
								<Press id='fights' name='Fights' on={fights()} press={() => setFights(true)} />
							</div>
							<Heroes />
						</Show>
					</Show>
				</section>
			)}
		</Show>
	)
}
