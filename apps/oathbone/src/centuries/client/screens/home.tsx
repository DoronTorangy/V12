/** The first screen and what opens over it: how to play, a room on a server, the armory, the settings, and how the last match went */
import { type Scene, type SceneOpenContext, type SceneRef, settingsScene } from '@v12-engine/client/app'
import { createSignal, For, type JSX, Match, onCleanup, onMount, Switch } from 'solid-js'
import { prepareWorlds } from '../../../menu/stage/page'
import { SIDES } from '../../numbers'
import { everybody, seatOf } from '../draft'
import { kept, nameOf } from '../kit'
import type { Result } from '../over'
import { keys, laid, walks } from '../page'
import { field, fieldStage } from '../places/field'
import { type Line, setUp } from '../playing'
import { ahead } from '../ahead'
import { settingsLook } from '../settings'
import { Armory } from './armory'
import { Results, bestOf, sideOfResult } from './results'
import { Room } from './room'

type Panel = 'main' | 'play' | 'room' | 'armory' | 'settings' | 'results'

/** What kind of match the Vigil is held for */
export interface Kind {
	map?: 'tithefield' | 'lane'
	line?: Line
	/** No match but the field to oneself: nothing is picked before it, since all of it can be changed there */
	practice?: boolean
}

/** Straight into a match as somebody, with nobody asked anything */
export function straightIn(goTo: SceneOpenContext['goTo'], kind: Kind = {}): void {
	const mine = kept()
	if (kind.map === 'lane') setUp({ map: 'lane', me: SIDES.sworn.seats[0], picks: { [SIDES.sworn.seats[0]]: mine }, ...kind })
	else setUp({ map: 'tithefield', me: seatOf(mine.hero), picks: everybody(mine), ...kind })
	goTo({ id: 'match' })
}
/** What the last match was played as: what Again plays again */
let last: Kind = {}
export const played = (kind: Kind): void => void (last = kind)

const WAYS: readonly { id: string; name: string; says: string; kind?: Kind }[] = [
	{ id: 'computers', name: 'Against computers', says: 'Four beside you and five against you, on the whole field', kind: {} },
	{
		id: 'practice',
		name: 'Practice',
		says: 'The field to yourself: any hero, any level, nothing to wait for, and dummies to hit',
		kind: { practice: true }
	},
	{ id: 'lane', name: 'One lane', says: 'You against one other, to learn a hero', kind: { map: 'lane' } },
	{ id: 'line', name: 'Through a slow line', says: 'The whole field as it feels online, 80 ms there and back', kind: { line: { delay: 80 } } },
	{ id: 'room', name: 'A room of your own', says: 'With friends, on a server one of you runs' }
]

function Home(props: { context: SceneOpenContext; results?: Result }): JSX.Element {
	const { goTo } = props.context
	const [panel, setPanel] = createSignal<Panel>(props.results ? 'results' : 'main')
	let list: HTMLElement | undefined
	const sound = (name: string, volume?: number) => fieldStage.stage.sound(name, volume)
	const open = (to: Panel) => {
		sound(to === 'main' ? 'back' : 'press-iron', 0.8)
		const was = panel()
		setPanel(to)
		if (was === 'results') field.alone(kept().hero)
		field.aside(to === 'armory' || to === 'settings')
		queueMicrotask(() => list?.isConnected && list.querySelector<HTMLElement>(`[data-go='${was}']`)?.focus({ preventScroll: true }))
	}
	const vigil = (kind: Kind) => {
		sound('press-iron', 0.8)
		if (kind.practice) return (played(kind), straightIn(goTo, kind))
		goTo({ id: 'vigil' } as SceneRef<{ kind: Kind }>, { kind })
	}
	const back = () => open(panel() === 'room' ? 'play' : 'main')
	onMount(() =>
		onCleanup(
			keys((event) => {
				// (another screen is on its way in over this one: the keys are its own)
				if (list?.closest('[data-scene-layer]')?.hasAttribute('inert')) return false
				if (event.key === 'Escape' && panel() !== 'main') return (back(), true)
				return panel() === 'main' || panel() === 'play' ? walks(list, event) : false
			})
		)
	)
	const line = (id: string, name: string, run: () => void, says?: string) => (
		<button type='button' class='rcc-line' data-go={id} onClick={run} onPointerEnter={() => sound('hover', 0.4)}>
			<b>{name}</b>
			{says && <span>{says}</span>}
		</button>
	)
	return (
		<Switch>
			<Match when={panel() === 'main'}>
				<main class='rcc-home'>
					<h1>
						The Red
						<br />
						Centuries
					</h1>
					<nav ref={list} aria-label='Menu'>
						{line('play', 'Play', () => open('play'))}
						{line('heroes', 'Heroes', () => (sound('press-iron', 0.8), goTo({ id: 'heroes' })))}
						{line('armory', 'Armory', () => open('armory'))}
						{line('settings', 'Settings', () => open('settings'))}
					</nav>
				</main>
			</Match>
			<Match when={panel() === 'play'}>
				<main class='rcc-home rcc-play'>
					<h1>Play</h1>
					<nav ref={list} aria-label='Ways to play'>
						<For each={WAYS}>{({ id, name, says, kind }) => line(id, name, () => (kind ? vigil(kind) : open('room')), says)}</For>
					</nav>
					<footer>
						<button type='button' class='rcc-key' data-straight onClick={() => (sound('press-iron'), played({}), straightIn(goTo))}>
							{`Straight in as ${nameOf(kept().hero)}`}
						</button>
						<button type='button' class='rcc-back' onClick={back}>
							Back
						</button>
					</footer>
				</main>
			</Match>
			<Match when={panel() === 'room'}>
				<Room goTo={goTo} back={back} sound={sound} />
			</Match>
			<Match when={panel() === 'armory'}>
				<Armory back={back} sound={sound} />
			</Match>
			<Match when={panel() === 'settings'}>
				<div ref={(element) => onMount(() => onCleanup(settingsIn(element, props.context, back)))} />
			</Match>
			<Match when={panel() === 'results' && props.results}>
				{(results) => (
					<Results result={results()} again={() => straightIn(goTo, last)} other={() => vigil(last)} leave={() => open('main')} sound={sound} />
				)}
			</Match>
		</Switch>
	)
}

/** The client's own screen of the settings, whose way back is ours */
function settingsIn(at: HTMLElement, context: SceneOpenContext, back: () => void): () => void {
	// (beside the client's screens, not in them: it is dressed by the campaign's own rules, `look/hudMenu.css`)
	const element = Object.assign(document.createElement('div'), { className: 'rcc-settings' })
	element.dataset.theme = 'oak'
	at.closest('.rcc')!.after(element)
	const scene = settingsScene({ game: { view: { hud: { settings: settingsLook } } } as never })
	const close = scene.open(element, { ...context, goTo: back as SceneOpenContext['goTo'] })
	return () => {
		close?.()
		element.remove()
	}
}

export const homeScene: Scene<{ results?: Result }> = {
	id: 'home',
	name: 'The Red Centuries',
	names: [{ id: 'heroes' }, { id: 'vigil' }, { id: 'match' }],
	open(element, context) {
		const { results } = context.args
		if (results) field.side(...sideShown(results))
		else field.alone(kept().hero)
		return laid(element, context, {
			...fieldStage,
			title: 'The Red Centuries',
			frame: 0.55,
			onShown: () => {
				// (the place may have come only now: whoever is to stand there is said again)
				if (results) field.side(...sideShown(results))
				void prepareWorlds(ahead, context)
				void context.warm?.('match')
			},
			screen: () => <Home context={context} {...(results && { results })} />
		})
	}
}

const sideShown = (result: Result): [string[], number] => {
	const ours = result.match.heroes.filter(({ side }) => side === sideOfResult(result))
	return [ours.map(({ hero }) => hero), ours.findIndex(({ player }) => player === bestOf(result, sideOfResult(result)))]
}
