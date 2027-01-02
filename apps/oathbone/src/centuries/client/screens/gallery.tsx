/** The heroes, one at a time: who they are for a side, what they can do, their numbers by level, and where they come from */
import type { Scene, SceneOpenContext } from '@v12-engine/client/app'
import { createEffect, createSignal, For, type JSX, on, onCleanup, onMount, Show } from 'solid-js'
import { LAST_LEVEL } from '../../numbers'
import { resourceOf } from '../../resources'
import { AbilityPicture, createFaces, FaceStrip } from '../faces'
import { face, keep, kept, kitOf, madeFor, nameOf, numbersOf, partOf, statAt, TITLES } from '../kit'
import { LORE } from '../lore'
import { keys, laid } from '../page'
import { gallery, galleryStage } from '../places/gallery'

const SECTIONS = ['Type', 'Abilities', 'Base stats', 'Lore'] as const
type Section = (typeof SECTIONS)[number]
const BARS = ['Damage', 'Toughness', 'Control'] as const

/** Milliseconds without the mouse after which the strip of faces gives way to who stands there */
const RESTS = 3500

export function Gallery(props: { context: Pick<SceneOpenContext, 'goTo'>; sound: (name: string, volume?: number) => void }): JSX.Element {
	const faces = createFaces(kept().hero)
	const { hero } = faces
	const [open, setOpen] = createSignal<Section>('Type')
	const [level, setLevel] = createSignal(1)
	const [resting, setResting] = createSignal(false)
	const part = () => partOf(hero())
	const lore = () => LORE[hero()]
	const back = () => {
		props.sound('back', 0.8)
		props.context.goTo({ id: 'home' })
	}
	const pick = (id: string) => {
		if (id === hero()) return
		props.sound('press-iron', 0.5)
		faces.setHero(id)
	}
	createEffect(on(hero, (id) => gallery.shows(id, [faces.beside(1), faces.beside(-1)])))
	onMount(() => {
		let timer = setTimeout(() => setResting(true), RESTS)
		const stirs = () => {
			clearTimeout(timer)
			setResting(false)
			timer = setTimeout(() => setResting(true), RESTS)
		}
		addEventListener('pointermove', stirs)
		addEventListener('pointerdown', stirs)
		const silent = keys((event) => {
			const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
			const sliding = event.target instanceof HTMLInputElement
			stirs()
			if (event.key === 'Escape') back()
			else if (by && !sliding) pick(faces.beside(by))
			else if (event.key === 'ArrowUp' && !sliding) gallery.nearer(0.25)
			else if (event.key === 'ArrowDown' && !sliding) gallery.nearer(-0.25)
			else return false
			return true
		})
		onCleanup(() => {
			clearTimeout(timer)
			removeEventListener('pointermove', stirs)
			removeEventListener('pointerdown', stirs)
			silent()
		})
	})
	const closed = (section: Section): JSX.Element => {
		if (section === 'Type') return `${lore().role} · ${TITLES[madeFor(hero())]} · ${lore().hard}`
		if (section === 'Abilities') return <For each={kitOf(part())}>{({ id, key }) => <AbilityPicture id={id} letter={key} />}</For>
		if (section === 'Base stats') return `${Math.round(statAt(part(), 'health', 1))} health · ${Math.round(statAt(part(), 'attackDamage', 1))} attack`
		return `${lore().story[0].split('. ')[0].replace(/\.$/, '')}.`
	}
	const Names = (names: { of: readonly string[] }) => (
		<span class='rcc-names'>
			<For each={names.of}>
				{(id) => (
					<button type='button' onClick={() => (faces.only() && faces.filter(undefined), pick(id))}>
						<img src={face(id)} alt='' />
						{nameOf(id)}
					</button>
				)}
			</For>
		</span>
	)
	return (
		<main class='rcc-gallery' classList={{ 'rcc-resting': resting() }}>
			<button type='button' class='rcc-back' data-pad-back onClick={back}>
				Back
			</button>
			<aside>
				<h1>{nameOf(hero())}</h1>
				<p class='rcc-said'>{lore().said}</p>
				<For each={SECTIONS}>
					{(section) => (
						<section data-section={section} classList={{ 'rcc-open': open() === section }}>
							<h2>
								<button
									type='button'
									aria-expanded={open() === section}
									onClick={() => {
										props.sound('press-iron', 0.5)
										setOpen(section)
									}}
								>
									<b>{section}</b>
									<Show when={open() !== section}>
										<span>{closed(section)}</span>
									</Show>
								</button>
							</h2>
							<Show when={open() === section}>
								<div class='rcc-told'>
									<Show when={section === 'Type'}>
										<p>{part().unit.description}</p>
										<dl class='rcc-facts'>
											<dt>Role</dt>
											<dd>{lore().role}</dd>
											<dt>Place</dt>
											<dd>{TITLES[madeFor(hero())]}</dd>
											<dt>To play</dt>
											<dd>{lore().hard}</dd>
											<dt>Pays with</dt>
											<dd data-pays>{resourceOf(part().unit).says}</dd>
											<For each={BARS}>
												{(bar, i) => (
													<>
														<dt>{bar}</dt>
														<dd class='rcc-bar' aria-label={`${lore().bars[i()]} of 5`}>
															<For each={[1, 2, 3, 4, 5]}>{(each) => <i classList={{ 'rcc-full': each <= lore().bars[i()] }} />}</For>
														</dd>
													</>
												)}
											</For>
											<dt>Good beside</dt>
											<dd>
												<Names of={lore().beside} />
											</dd>
											<dt>Trouble from</dt>
											<dd>
												<Names of={lore().trouble} />
											</dd>
										</dl>
									</Show>
									<Show when={section === 'Abilities'}>
										<For each={kitOf(part())}>
											{({ id, key, name, says }) => (
												<button
													type='button'
													class='rcc-told-ability'
													data-ability={id}
													onPointerEnter={() => key && gallery.performs(id)}
													onClick={() => gallery.performs(id)}
												>
													<AbilityPicture id={id} letter={key} />
													<span>
														<b>{name}</b>
														<small>{key || 'Passive'}</small>
														<em>{says}</em>
													</span>
												</button>
											)}
										</For>
									</Show>
									<Show when={section === 'Base stats'}>
										<label class='rcc-level'>
											<span>{`Level ${level()}`}</span>
											<input type='range' min='1' max={LAST_LEVEL} value={level()} onInput={(event) => setLevel(Number(event.currentTarget.value))} />
										</label>
										<dl class='rcc-numbers'>
											<For each={numbersOf(part(), level())}>
												{({ label, says, grows }) => (
													<>
														<dt>{label}</dt>
														<dd classList={{ 'rcc-grows': grows && level() > 1 }}>{says}</dd>
													</>
												)}
											</For>
										</dl>
									</Show>
									<Show when={section === 'Lore'}>
										<For each={lore().story}>{(paragraph) => <p>{paragraph}</p>}</For>
									</Show>
								</div>
							</Show>
						</section>
					)}
				</For>
				<button
					type='button'
					class='rcc-key'
					data-play-as
					data-pad='Start'
					onClick={() => {
						props.sound('press-iron')
						keep({ ...kept(), hero: hero() })
						props.context.goTo({ id: 'vigil' })
					}}
				>
					{`Play as ${nameOf(hero())}`}
				</button>
			</aside>
			<FaceStrip faces={faces} onPick={pick} sound={props.sound} />
		</main>
	)
}

export const galleryScene: Scene = {
	id: 'heroes',
	name: 'Heroes',
	names: [{ id: 'home' }, { id: 'vigil' }],
	open(element, context) {
		const close = laid(element, context, {
			...galleryStage,
			title: 'Heroes',
			frame: 0.3,
			onShown: () => gallery.shows(kept().hero),
			screen: () => <Gallery context={context} sound={(name, volume) => galleryStage.stage.sound(name, volume)} />
		})
		return () => {
			close()
			gallery.leaves()
		}
	}
}
