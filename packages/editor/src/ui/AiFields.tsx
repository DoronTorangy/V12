import { For, Index, type JSX } from 'solid-js'
import { Show } from 'solid-js'
import { difficultiesOf, personalitiesOf, type AiFlags, type AiSettings, type AttackWave, type BuildOrderItem } from '@v12-engine/engine/ai'
import type { PanelClient } from '#editor/editor/panels'
import { Button, cn, Label } from '@v12-engine/client/kit'
import { Collapsible } from '@v12-engine/client/kit'
import { Checkbox, NumberField, SearchSelect, Select } from '@v12-engine/client/kit'
import { createReorder, reorderLine } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { addButton, foldTitle, iconButton, note, row, rowName } from './shared'

/*
 * How a computer plays, as data: its difficulty and personality, its flags, its build order and its waves. What the
 * Map panel's computer player (`ComputerSetup`, the map's `MapPlayer.data.ai`) and the Data panel's race
 * (`RaceAi`, `data.json`'s `ai.races`, campaign plan AR4) both edit, each keeping it where it keeps it
 */

/** The flags a map can set, with what each means: yes, no, or as the profile has it */
const FLAGS: readonly (readonly [keyof AiFlags, string, string])[] = [
	['defendUsers', 'Helps allies', 'Helps its allies, people and computers, where asked'],
	['targetHeroes', 'Hits heroes first', 'Hits heroes first among those alike'],
	['repairStructures', 'Mends buildings', 'Mends damaged buildings no enemy reaches'],
	['heroesFlee', 'Heroes flee', 'A hero leaves a fight when badly hurt'],
	['unitsFlee', 'Units flee', 'A unit leaves a fight when badly hurt'],
	['groupsFlee', 'Squads fall back', 'A squad far from home falls back from a fight it is losing'],
	['noMercy', 'No mercy', 'Attacks before its time when the enemy’s army is weak'],
	['ignoreInjured', 'The fled stay out', 'A unit that fled stays out until healed'],
	['removeInjuries', 'The hurt go home', 'The hurt go home to heal between fights'],
	['takeItems', 'Takes items', 'Picks up what lies about'],
	['buyItems', 'Buys items', 'Its heroes buy from shops in reach'],
	['allowHomeChanges', 'Moves home', 'Builds its hall again elsewhere once its home falls'],
	['smartArtillery', 'Smart siege', 'Siege shoots buildings and stays behind its squad'],
	['randomPaths', 'Ways of their own', 'Each wave takes a way of its own'],
	['rebuild', 'Rebuilds', 'Builds again what it lost'],
	['kite', 'Kites', 'Ranged units step back from melee they outrun'],
	['workersFlee', 'Workers flee', 'Workers a raid is on walk to a safe base'],
	['say', 'Talks', 'Says its lines to its side'],
	['scout', 'Scouts', 'Sends a unit to look at the enemy']
]

/** How many times a wave goes, as the map says it: once, so many times in all, or for ever */
const REPEATS = [
	{ value: 'once', label: 'Once' },
	{ value: '2', label: 'Twice' },
	{ value: '3', label: '3 times' },
	{ value: '5', label: '5 times' },
	{ value: '10', label: '10 times' },
	{ value: 'true', label: 'For ever' }
]

const typeOf = (item: BuildOrderItem) => (typeof item === 'string' ? item : item.type)
const countOf = (item: BuildOrderItem) => (typeof item === 'string' ? 1 : (item.count ?? 1))

/** A part of a computer's settings these fields set whole: its flags, its build order, its waves */
export type AiFieldsPart = 'flags' | 'order' | 'waves'

/** What the fields edit, and where each change goes: the map's player, or the game's race */
export interface AiFieldsProps {
	client: PanelClient
	/** Its difficulty and personality, as set (nothing: as the lobby says) */
	chosen: () => { difficulty?: string; personality?: string }
	/** The settings the flags, the build order and the waves are of */
	settings: () => AiSettings | undefined
	choose(change: { difficulty?: string; personality?: string }): void
	setPart(part: AiFieldsPart, value: AiFlags | readonly unknown[]): void
	move(part: 'order' | 'waves', from: number, to: number): void
	/** What goes between the personality and the flags: the Map panel's race the settings are for */
	children?: JSX.Element
}

/** The settings of a computer as data, each change a step of whoever keeps them */
export function AiFields(props: AiFieldsProps) {
	const { registry } = props.client
	const ai = props.chosen
	const set = (change: { difficulty?: string; personality?: string }) => props.choose(change)
	const types = () => registry.units.all().map((def) => ({ value: def.id, label: def.name, detail: def.kind }))
	const nameOf = (id: string) => (registry.units.has(id) ? registry.unit(id).name : id)
	const settings = props.settings
	const flags = (): AiFlags => settings()?.flags ?? {}
	const order = (): BuildOrderItem[] => settings()?.plans?.order ?? []
	const waves = (): AttackWave[] => (settings()?.waves?.waves as AttackWave[] | undefined) ?? []
	const setPart = (part: AiFieldsPart, value: AiFlags | readonly unknown[]) => props.setPart(part, value)
	const setOrder = (items: BuildOrderItem[]) => setPart('order', items)
	const setWaves = (items: AttackWave[]) => setPart('waves', items)
	const setWave = (index: number, change: Partial<AttackWave>) =>
		setWaves(
			waves().map((wave, at) =>
				at === index
					? (Object.fromEntries(Object.entries({ ...wave, ...change }).filter(([, value]) => value !== undefined)) as unknown as AttackWave)
					: wave
			)
		)
	const orderMoves = createReorder({ onReorder: (from, to) => props.move('order', from, to) })
	const waveMoves = createReorder({ onReorder: (from, to) => props.move('waves', from, to) })

	return (
		<>
			<Label class={row} data-tip='How well it plays: the engine’s difficulties and the game’s own. The lobby’s choice goes over the map’s'>
				<span class={`${rowName} flex-1`}>Difficulty</span>
				<SearchSelect
					size='sm'
					class='min-w-0 flex-1'
					aria-label='Difficulty'
					value={ai().difficulty}
					none='As the lobby says'
					options={Object.keys(difficultiesOf(registry)).map((id) => ({ value: id, label: id }))}
					onValue={(value) => set({ difficulty: value || undefined })}
					data-computer-difficulty
				/>
			</Label>
			<Label class={row} data-tip='What it likes to do: rush, turtle, expand, harass, or a game’s own'>
				<span class={`${rowName} flex-1`}>Personality</span>
				<Select
					size='sm'
					class='min-w-0 flex-1'
					aria-label='Personality'
					value={ai().personality}
					none='As the lobby says'
					options={Object.keys(personalitiesOf(registry)).map((id) => ({ value: id, label: id }))}
					onValue={(value) => set({ personality: value || undefined })}
					data-computer-personality
				/>
			</Label>
			{props.children}

			{/* (folded: as its difficulty and personality have them, unless set here) */}
			<Collapsible.Root lazyMount>
				<Collapsible.Trigger class={foldTitle}>
					<Collapsible.Indicator>
						<Icon name='submenu' size={14} />
					</Collapsible.Indicator>
					Flags{Object.keys(flags()).length ? ` (${Object.keys(flags()).length} set)` : ''}
				</Collapsible.Trigger>
				<Collapsible.Content>
					<p class={`${note} mt-0!`}>As its difficulty and personality have them, unless set here</p>
					<div class='grid grid-cols-1 gap-[3px]' data-computer-flags>
						<For each={FLAGS}>
							{([flag, label, words]) => (
								<Label class={row} data-tip={`${words} (${flag})`}>
									<span class={`${rowName} flex-1 truncate`}>{label}</span>
									<Select
										size='sm'
										class='w-[92px]'
										wide={false}
										searchable={false}
										aria-label={label}
										value={flags()[flag] === undefined ? undefined : flags()[flag] ? 'yes' : 'no'}
										none='Its own'
										options={[
											{ value: 'yes', label: 'Yes' },
											{ value: 'no', label: 'No' }
										]}
										onValue={(value) => {
											const changed = { ...flags() }
											if (!value) delete changed[flag]
											else (changed as Record<string, boolean>)[flag] = value === 'yes'
											setPart('flags', changed)
										}}
										data-computer-flag={flag}
									/>
								</Label>
							)}
						</For>
					</div>
				</Collapsible.Content>
			</Collapsible.Root>

			<p class={`${note} mt-1!`}>Build order: what it makes first, in order, then as it likes</p>
			<div class='grid grid-cols-1 gap-[3px]' data-computer-build-order>
				<Index each={order()}>
					{(item, index) => (
						<div class={cn('flex items-center gap-1', reorderLine(orderMoves.lineAt(index)))} {...orderMoves.target(index)} data-build-item={index}>
							<span
								class='flex cursor-grab items-center text-muted-foreground hover:text-foreground'
								data-tip='Drag to another place in the order'
								{...orderMoves.handle(index)}
							>
								<Icon name='grip' size={14} />
							</span>
							<SearchSelect
								size='sm'
								class='min-w-0 flex-1'
								aria-label='What it makes'
								data-tip='A unit or building it makes at this place in the order: type to find one'
								value={typeOf(item())}
								options={types()}
								onValue={(type) => type && setOrder(order().map((each, at) => (at === index ? { type, count: countOf(each) } : each)))}
							/>
							<NumberField
								size='sm'
								class='w-[64px]'
								min={1}
								value={countOf(item())}
								aria-label='How many'
								data-tip='How many of it'
								onValue={(count) =>
									setOrder(order().map((each, at) => (at === index ? { type: typeOf(each), count: Math.max(1, Math.round(count)) } : each)))
								}
							/>
							<Button
								variant='bare'
								class={iconButton}
								aria-label='Take it out'
								tip='Takes it out of the order'
								onClick={() => setOrder(order().filter((_, at) => at !== index))}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
					)}
				</Index>
				<SearchSelect
					size='sm'
					aria-label='Add to the build order'
					data-tip='A unit or building to make after the others: type to find one'
					placeholder='Add to the build order…'
					value={undefined}
					options={types()}
					onValue={(type) => type && setOrder([...order(), { type, count: 1 }])}
					data-computer-build-add
				/>
			</div>

			<p class={`${note} mt-1!`}>Waves: its attacks, one after another</p>
			<div class='grid grid-cols-1 gap-1.5' data-computer-waves>
				<Index each={waves()}>
					{(wave, index) => {
						const units = () => (typeof wave().group === 'string' ? undefined : (wave().group as Record<string, number>))
						const setUnits = (next: Record<string, number>) => setWave(index, { group: next })
						return (
							<div
								class={cn('grid gap-1 rounded-panel border border-border p-1.5', reorderLine(waveMoves.lineAt(index)))}
								{...waveMoves.target(index)}
								data-wave={index}
							>
								<div class='flex items-center gap-1'>
									<span
										class='flex cursor-grab items-center text-muted-foreground hover:text-foreground'
										data-tip='Drag to another place among the waves'
										{...waveMoves.handle(index)}
									>
										<Icon name='grip' size={14} />
									</span>
									<span class='flex-1 text-[12px] text-muted-foreground'>Wave {index + 1}</span>
									<Button
										variant='bare'
										class={iconButton}
										aria-label='Take the wave away'
										tip='Takes this wave away'
										onClick={() => setWaves(waves().filter((_, at) => at !== index))}
									>
										<Icon name='close' size={14} />
									</Button>
								</div>
								<Show when={units()} fallback={<p class={note}>The group “{wave().group as string}”, as the brain names it</p>}>
									{(group) => (
										<>
											<For each={Object.entries(group())}>
												{([type, count]) => (
													<div class='flex items-center gap-1'>
														<span class='min-w-0 flex-1 truncate'>{nameOf(type)}</span>
														<NumberField
															size='sm'
															class='w-[64px]'
															min={1}
															value={count}
															aria-label={`How many ${nameOf(type)}`}
															data-tip='How many of it go'
															onValue={(next) => setUnits({ ...group(), [type]: Math.max(1, Math.round(next)) })}
														/>
														<Button
															variant='bare'
															class={iconButton}
															aria-label={`No ${nameOf(type)}`}
															tip='Takes it out of the wave'
															onClick={() => setUnits(Object.fromEntries(Object.entries(group()).filter(([each]) => each !== type)))}
														>
															<Icon name='close' size={14} />
														</Button>
													</div>
												)}
											</For>
											<SearchSelect
												size='sm'
												aria-label='Add to the wave'
												data-tip='A unit to send in this wave: type to find one'
												placeholder='Add a unit…'
												value={undefined}
												options={types().filter((type) => !(type.value in group()))}
												onValue={(type: string) => type && setUnits({ ...group(), [type]: 1 })}
											/>
										</>
									)}
								</Show>
								<div class='grid grid-cols-2 gap-1'>
									<Label class='grid gap-0.5' data-tip='Seconds after the wave before it (after the start, for the first)'>
										<span class='text-[12px] text-muted-foreground'>After, seconds</span>
										<NumberField
											size='sm'
											min={0}
											value={wave().after}
											placeholder='0'
											onValue={(after) => setWave(index, { after: Math.max(0, after) })}
											onEmpty={() => setWave(index, { after: undefined })}
										/>
									</Label>
									<Label class='grid gap-0.5' data-tip='How many times it goes: once, so many times in all, or for ever'>
										<span class='text-[12px] text-muted-foreground'>Goes</span>
										<Select
											size='sm'
											searchable={false}
											value={wave().repeat === undefined ? 'once' : String(wave().repeat)}
											options={REPEATS}
											onValue={(value) =>
												setWave(index, { repeat: value === 'once' || !value ? undefined : value === 'true' ? true : Number(value) })
											}
										/>
									</Label>
									<Label class='grid gap-0.5' data-tip='The share of its group enough to go with, 0 to 1: all of it when empty'>
										<span class='text-[12px] text-muted-foreground'>Goes with</span>
										<NumberField
											size='sm'
											min={0}
											max={1}
											step={0.1}
											value={wave().minForces}
											placeholder='1'
											onValue={(share) => setWave(index, { minForces: Math.min(1, Math.max(0, share)) })}
											onEmpty={() => setWave(index, { minForces: undefined })}
										/>
									</Label>
									<Label class='grid gap-0.5' data-tip='Seconds it gathers at the rally before it goes, whoever is late: 15 when empty'>
										<span class='text-[12px] text-muted-foreground'>Gathers, seconds</span>
										<NumberField
											size='sm'
											min={0}
											value={wave().gatherFor}
											placeholder='15'
											onValue={(seconds) => setWave(index, { gatherFor: Math.max(0, seconds) })}
											onEmpty={() => setWave(index, { gatherFor: undefined })}
										/>
									</Label>
								</div>
								<Label class='flex items-center gap-1.5' data-tip='It waits for its team’s attack, and goes with it'>
									<Checkbox checked={!!wave().together} onValue={(together) => setWave(index, { together: together || undefined })} />
									<span class='text-[12px]'>With its team</span>
								</Label>
							</div>
						)
					}}
				</Index>
				<Button
					variant='bare'
					class={cn(addButton, 'w-full')}
					tip='Another wave after the others: what goes in it, when, how often'
					onClick={() => setWaves([...waves(), { group: {}, after: waves().length ? 60 : 180 }])}
					data-computer-wave-add
				>
					<Icon name='add' size={15} />
					Add a wave
				</Button>
			</div>
		</>
	)
}
