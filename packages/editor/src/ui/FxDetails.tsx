import { For, Index, Show, type JSX } from 'solid-js'
import type { FxFileEntry } from '@v12-engine/client'
import { FX_PART_KINDS, type FxModel } from '#editor/editor/fxModel'
import { Button, cn, createReorder, NumberField, Tabs } from '@v12-engine/client/kit'
import { Knobs } from './FxKnobs'
import { FxTree } from './FxTree'
import { FxFields, PartBox } from './FxParts'
import { addButton, chip, chips, note } from './shared'

/*
 * The Effects panel's details of the effect picked (design review D18): its name and where it is from, what to do with
 * it (take it, duplicate, rename, delete, copy as code), and its knobs, parts and own fields in tabs. What is written
 * is the model's
 */

/**
 * The Effects panel's details of the effect picked
 *
 * @internal
 */
export function FxDetails(props: { model: FxModel; wide: () => boolean }) {
	const { picked, def, nameOf, originOf, take, duplicate, rename, remove, copyAsCode, tab, params, setKnob, vary, seed } = props.model
	const { parts, ownParts, makePartsOwn, part, setPart, setParts, setPartField, unsetPartField, duplicatePart, movePart, file, writeEntry } =
		props.model
	/** The parts put in another order by their grips: of an effect whose parts are its own */
	const reorder = createReorder({ onReorder: movePart, enabled: ownParts })
	/** The tabs, made once: the same list as the effect changes, so what is under them is not made again (a field's focus kept) */
	const TABS: { id: 'knobs' | 'parts' | 'effect'; label: JSX.Element }[] = [
		{ id: 'knobs', label: 'Knobs' },
		{ id: 'parts', label: <span>Parts ({parts().length})</span> },
		{ id: 'effect', label: 'Effect' }
	]
	return (
		<Show when={picked() && def()}>
			<div class={cn('flex items-baseline gap-2', props.wide() ? 'mt-0' : 'mt-2')}>
				<h3 class='m-0 truncate font-display text-[17px] font-bold text-accent' data-fx-name>
					{nameOf(picked())}
				</h3>
				<span class='text-[11px] text-faint-foreground'>
					{
						{
							preset: 'ready-made',
							code: "the game's code",
							file: 'fx.json',
							tuned: 'code, tuned in fx.json'
						}[originOf(picked())]
					}
				</span>
			</div>
			<Show when={def()?.about}>
				<p class={note}>{def()!.about}</p>
			</Show>
			<div class={`${chips} mt-1.5`}>
				<Show when={originOf(picked()) === 'preset'}>
					<Button variant='bare' class={chip} onClick={take} data-fx-take>
						Take into the game
					</Button>
				</Show>
				<Button variant='bare' class={chip} onClick={duplicate} data-fx-duplicate>
					Duplicate
				</Button>
				<Show when={originOf(picked()) === 'file'}>
					<Button variant='bare' class={chip} onClick={rename} data-fx-rename>
						Rename
					</Button>
					<Button variant='bare' class={`${chip} hover:text-danger`} onClick={remove} data-fx-delete>
						Delete
					</Button>
				</Show>
				<Show when={originOf(picked()) === 'tuned'}>
					<Button variant='bare' class={chip} onClick={remove} data-fx-as-code tip="Takes away what fx.json says of it: as the game's code says">
						As the code's
					</Button>
				</Show>
				<Button variant='bare' class={chip} onClick={copyAsCode} data-fx-copy>
					Copy as code
				</Button>
				<Button
					variant='bare'
					class={chip}
					onClick={() => vary()}
					tip='Moves every number of its knobs and parts by up to 15 %, by the seed: the same seed over the same effect is the same variation'
					data-fx-vary
				>
					Vary
				</Button>
				<NumberField
					size='sm'
					class='w-[84px]'
					value={seed()}
					onValue={(next) => seed.set(Math.trunc(next))}
					aria-label='Seed of the next variation'
					data-fx-seed
				/>
			</div>
			<Tabs class='mt-2 grid-cols-[minmax(0,1fr)]' value={tab()} onValue={(id) => tab.set(id)} tabs={TABS}>
				{(shown) => (
					<>
						<Show when={shown === 'knobs'}>
							<Show when={originOf(picked()) === 'preset'}>
								<p class={note}>Tuned here for the preview: take it into the game to keep it.</p>
							</Show>
							<Knobs params={params()} knobs={def()?.knobs ?? {}} path={[]} onSet={setKnob} />
							<Show when={!Object.keys(params()).length}>
								<p class={note}>It has no knobs.</p>
							</Show>
						</Show>
						<Show when={shown === 'parts'}>
							<Show when={!ownParts()}>
								<p class={note}>
									{originOf(picked()) === 'preset' || originOf(picked()) === 'code'
										? 'Its parts are its own: duplicate it, or take it into the game, to change them.'
										: 'Its parts are what it extends: make them its own to change them.'}
								</p>
								<Show when={originOf(picked()) === 'file' || originOf(picked()) === 'tuned'}>
									<Button variant='bare' class={addButton} onClick={makePartsOwn} data-fx-own-parts>
										Make the parts its own
									</Button>
								</Show>
							</Show>
							<Show when={parts().length}>
								<FxTree parts={parts()} picked={part()} onPick={setPart} />
							</Show>
							<Index each={parts()}>
								{(each, index) => (
									<PartBox
										part={each()}
										index={index}
										open={part() === index}
										editable={ownParts()}
										onOpen={() => setPart(part() === index ? undefined : index)}
										onSet={(path, value, merge) => setPartField(index, path, value, merge)}
										onUnset={(path) => unsetPartField(index, path)}
										onRemove={() => setParts(parts().filter((_, i) => i !== index))}
										onDuplicate={() => duplicatePart(index)}
										onMove={(to) => movePart(index, to)}
										count={parts().length}
										reorder={reorder}
										markNames={props.model.markNames()}
									/>
								)}
							</Index>
							<Show when={ownParts()}>
								<div class={`${chips} mt-1.5`}>
									<For each={Object.entries(FX_PART_KINDS)}>
										{([kind, made]) => (
											<Button
												variant='bare'
												class={chip}
												data-fx-add-part={kind}
												onClick={() => {
													setParts([...parts(), made.made()])
													setPart(parts().length - 1)
												}}
											>
												+ {made.label}
											</Button>
										)}
									</For>
								</div>
							</Show>
						</Show>
						<Show when={shown === 'effect'}>
							<FxFields
								def={def()!}
								editable={originOf(picked()) !== 'preset'}
								onSet={(field, value) => {
									const key = picked()
									const own = { ...file()[key] } as Record<string, unknown>
									if (value === undefined) delete own[field]
									else own[field] = value
									writeEntry(key, own as FxFileEntry)
								}}
							/>
						</Show>
					</>
				)}
			</Tabs>
		</Show>
	)
}
