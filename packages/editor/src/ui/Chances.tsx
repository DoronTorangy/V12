import { For, Show } from 'solid-js'
import type { ItemDef, MapItemTable, MapItemTableEntry, MapRandomGroup } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import { follow, note, input, row, rowName, addButton, removeButton, sliderRow } from './shared'
import { Icon } from './icons'
import { Button, Label, NumberField, Select, Slider, TextField } from '@v12-engine/client/kit'

/** The map's random groups (random units, as classic map editors have them) and item tables (what drops), made and changed here */
export function ChancesSection(props: { client: PanelClient }) {
	const client = follow(props.client, 'map')
	const { registry } = props.client
	const groups = () => client().map.randomGroups ?? []
	const tables = () => client().map.itemTables ?? []
	const units = registry.units.all().filter((def) => def.kind === 'unit')
	const items = registry.items.all()
	const setGroups = (next: MapRandomGroup[]) => props.client.edit((editor) => editor.info.setRandomGroups(next))
	const setTables = (next: MapItemTable[]) => props.client.edit((editor) => editor.info.setItemTables(next))
	const freeName = (taken: string[], stem: string) => {
		for (let n = 1; ; n++) if (!taken.includes(`${stem}-${n}`)) return `${stem}-${n}`
	}
	const changeGroup = (index: number, change: Partial<MapRandomGroup>) =>
		setGroups(groups().map((group, i) => (i === index ? { ...group, ...change } : group)))
	const changeTable = (index: number, change: Partial<MapItemTable>) =>
		setTables(tables().map((table, i) => (i === index ? { ...table, ...change } : table)))
	return (
		<>
			<p class={note}>
				A random group is put down in the place of what is placed, drawn when the game starts. An item table is what something drops when it dies.
			</p>
			<For each={groups()}>
				{(group, index) => (
					<div class='grid gap-1 rounded-panel bg-panel-deep p-1.5'>
						<div class='flex items-center gap-1'>
							<TextField
								variant='bare'
								class={`${input} min-w-0 flex-1`}
								value={group.name}
								onChange={(e) => changeGroup(index(), { name: e.currentTarget.value.trim() || group.name })}
							/>
							<Button
								variant='bare'
								aria-label='Take it away'
								class={removeButton}
								tip='Take it away'
								onClick={() => setGroups(groups().filter((_, i) => i !== index()))}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
						<Label class={row} data-tip='Any creep of this level, all as likely: in place of a list'>
							<span class={`${rowName} flex-1`}>Any creep of level</span>
							<NumberField
								size='sm'
								class='w-14'
								steppers={false}
								min={1}
								value={group.level}
								placeholder='—'
								onValue={(value) => changeGroup(index(), { level: value, choices: undefined })}
								onEmpty={() => changeGroup(index(), { level: undefined })}
							/>
						</Label>
						<Show when={group.level === undefined}>
							<For each={group.choices ?? []}>
								{(choice, i) => (
									<div class='flex items-center gap-1'>
										<Select
											searchable
											size='sm'
											class='min-w-0 flex-1'
											value={choice.type}
											options={[...units.map((def) => ({ value: def.id, label: def.name }))]}
											onValue={(value) =>
												changeGroup(index(), {
													choices: (group.choices ?? []).map((c, j) => (j === i() ? { ...c, type: value } : c))
												})
											}
										/>
										<NumberField
											size='sm'
											class='w-12'
											steppers={false}
											min={0}
											data-tip='How likely, against the others'
											value={choice.weight}
											onValue={(value) =>
												changeGroup(index(), {
													choices: (group.choices ?? []).map((c, j) => (j === i() ? { ...c, weight: value } : c))
												})
											}
										/>
										<Button
											variant='bare'
											aria-label='Take it away'
											class={removeButton}
											onClick={() => changeGroup(index(), { choices: (group.choices ?? []).filter((_, j) => j !== i()) })}
										>
											<Icon name='close' size={14} />
										</Button>
									</div>
								)}
							</For>
							<Button
								variant='bare'
								class={addButton}
								disabled={!units.length}
								onClick={() => changeGroup(index(), { choices: [...(group.choices ?? []), { type: units[0].id, weight: 1 }] })}
							>
								<Icon name='add' size={14} />
								Add a type
							</Button>
						</Show>
					</div>
				)}
			</For>
			<Button
				variant='bare'
				class={addButton}
				onClick={() =>
					setGroups([
						...groups(),
						{
							name: freeName(
								groups().map((g) => g.name),
								'group'
							),
							level: 1
						}
					])
				}
			>
				<Icon name='add' size={14} />
				Add a random group
			</Button>
			<For each={tables()}>
				{(table, index) => (
					<div class='grid gap-1 rounded-panel bg-panel-deep p-1.5'>
						<div class='flex items-center gap-1'>
							<TextField
								variant='bare'
								class={`${input} min-w-0 flex-1`}
								value={table.name}
								onChange={(e) => changeTable(index(), { name: e.currentTarget.value.trim() || table.name })}
							/>
							<Button
								variant='bare'
								aria-label='Take it away'
								class={removeButton}
								tip='Take it away'
								onClick={() => setTables(tables().filter((_, i) => i !== index()))}
							>
								<Icon name='close' size={14} />
							</Button>
						</div>
						<Label class={sliderRow} data-tip='How likely it is to drop anything at all'>
							<span class='truncate text-muted-foreground'>Drops something</span>
							<Slider
								show={() => `${Math.round((table.chance ?? 1) * 100)}%`}
								min={0}
								max={1}
								step={0.05}
								value={table.chance ?? 1}
								onCommit={(value) => changeTable(index(), { chance: value >= 1 ? undefined : value })}
							/>
						</Label>
						<For each={table.items}>
							{(entry, i) => (
								<div class='flex items-center gap-1'>
									<Select
										searchable
										size='sm'
										class='min-w-0 flex-1'
										data-tip='An item, or any item of a level or of a class: its weight shared among those that match'
										value={entryValue(entry)}
										options={entryOptions(items)}
										onValue={(value) =>
											changeTable(index(), { items: table.items.map((x, j) => (j === i() ? { ...entryOf(value), weight: x.weight } : x)) })
										}
									/>
									<NumberField
										size='sm'
										class='w-12'
										steppers={false}
										min={0}
										data-tip='How likely, against the others'
										value={entry.weight}
										onValue={(value) =>
											changeTable(index(), {
												items: table.items.map((x, j) => (j === i() ? { ...x, weight: value } : x))
											})
										}
									/>
									<Button
										variant='bare'
										aria-label='Take it away'
										class={removeButton}
										onClick={() => changeTable(index(), { items: table.items.filter((_, j) => j !== i()) })}
									>
										<Icon name='close' size={14} />
									</Button>
								</div>
							)}
						</For>
						<Button
							variant='bare'
							class={addButton}
							disabled={!items.length}
							onClick={() => changeTable(index(), { items: [...table.items, { item: items[0].id, weight: 1 }] })}
						>
							<Icon name='add' size={14} />
							Add an item
						</Button>
					</div>
				)}
			</For>
			<Button
				variant='bare'
				class={addButton}
				disabled={!items.length}
				onClick={() =>
					setTables([
						...tables(),
						{
							name: freeName(
								tables().map((t) => t.name),
								'drops'
							),
							items: []
						}
					])
				}
			>
				<Icon name='add' size={14} />
				Add an item table
			</Button>
		</>
	)
}

/** A line of an item table as its choice says it: the item's id, `level:3`, or `class:permanent` (GP3) */
const entryValue = (entry: MapItemTableEntry): string =>
	entry.item ?? (entry.level !== undefined ? `level:${entry.level}` : entry.class !== undefined ? `class:${entry.class}` : '')

/** A line of an item table of a choice: an item, any of a level, or any of a class */
function entryOf(value: string): Omit<MapItemTableEntry, 'weight'> {
	if (value.startsWith('level:')) return { level: Number(value.slice(6)) }
	if (value.startsWith('class:')) return { class: value.slice(6) }
	return { item: value }
}

/** What a line may draw: each item, then any item of each level and of each class the game's items have */
function entryOptions(items: readonly ItemDef[]): { value: string; label: string; detail?: string }[] {
	const levels = [...new Set(items.map((def) => def.level ?? 1))].sort((a, b) => a - b)
	const classes = [...new Set(items.flatMap((def) => (def.class ? [def.class] : [])))].sort()
	return [
		...items.map((def) => ({ value: def.id, label: def.name })),
		...levels.map((level) => ({ value: `level:${level}`, label: `Any of level ${level}`, detail: 'level' })),
		...classes.map((kind) => ({ value: `class:${kind}`, label: `Any ${kind}`, detail: 'class' }))
	]
}
