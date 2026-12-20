import { createSignal, For, onMount, Show } from 'solid-js'
import type { StoredCache, StoredDatabase, StoredRecord } from '@v12-engine/client'
import {
	bytesText,
	deleteCache,
	deleteDatabase,
	deleteLocalStorage,
	deleteRecords,
	listCaches,
	listDatabases,
	listLocalStorage,
	listRecords,
	readRecord,
	storageUsage
} from '@v12-engine/client/common'
import { Button, Dialog } from '@v12-engine/client/kit'
import { overLeaving } from './Lingering'
import { control, note, title } from './shared'

/** A button that asks once more before it takes something away: a first click arms it, a second within 3 s does it */
function Sure(props: { label: string; tip: string; run: () => Promise<void> | void }) {
	const [armed, setArmed] = createSignal(false)
	let timer: ReturnType<typeof setTimeout> | undefined
	return (
		<Button
			variant='bare'
			class={`${control} flex-none whitespace-nowrap ${armed() ? 'border-[#e5484d]! text-[#ff6b6b]' : ''}`}
			tip={props.tip}
			data-storage-delete
			onClick={async () => {
				if (!armed()) {
					setArmed(true)
					timer = setTimeout(() => setArmed(false), 3000)
					return
				}
				clearTimeout(timer)
				setArmed(false)
				await props.run()
			}}
		>
			{armed() ? 'Sure?' : props.label}
		</Button>
	)
}

const row = 'flex min-w-0 items-center gap-2 rounded-md px-1.5 py-1 hover:bg-[#ffffff08]'
const size = 'w-20 flex-none text-right tabular-nums text-muted-foreground'

/**
 * Everything this page keeps in the browser (`browserStorage.ts`): how much of what the browser allows, every
 * IndexedDB database with its stores and records, the Cache Storage, `localStorage`; each record, store, database,
 * cache or key taken away from here, after a second click
 */
export function StorageDialog(props: { close: () => void; open?: boolean }) {
	const [usage, setUsage] = createSignal<Awaited<ReturnType<typeof storageUsage>>>()
	const [databases, setDatabases] = createSignal<StoredDatabase[]>([])
	const [cacheList, setCaches] = createSignal<StoredCache[]>([])
	const [local, setLocal] = createSignal<{ key: string; bytes: number }[]>([])
	const [busy, setBusy] = createSignal(true)
	const [said, setSaid] = createSignal('')
	/** The store whose records are shown, and them */
	const [opened, setOpened] = createSignal<{ database: string; store: string; records: StoredRecord[] }>()
	const [looked, setLooked] = createSignal<string>()

	const refresh = async () => {
		setBusy(true)
		try {
			const [u, d, c] = await Promise.all([storageUsage(), listDatabases(), listCaches()])
			setUsage(u)
			setDatabases(d)
			setCaches(c)
			setLocal(listLocalStorage())
			const open = opened()
			if (open) setOpened({ ...open, records: await listRecords(open.database, open.store).catch(() => []) })
		} catch (error) {
			setSaid(error instanceof Error ? error.message : String(error))
		} finally {
			setBusy(false)
		}
	}
	onMount(() => void refresh())
	const run = (work: () => Promise<void> | void, done: string) => async () => {
		try {
			await work()
			setSaid(done)
		} catch (error) {
			setSaid(error instanceof Error ? error.message : String(error))
		}
		await refresh()
	}
	const openStore = async (database: string, store: string) => {
		const open = opened()
		if (open?.database === database && open.store === store) return setOpened(undefined)
		setLooked(undefined)
		setOpened({ database, store, records: await listRecords(database, store) })
	}
	const look = async (database: string, store: string, key: IDBValidKey) => {
		const value = await readRecord(database, store, key)
		const text = JSON.stringify(
			value,
			(_, each) =>
				each instanceof Blob ? `[a file, ${bytesText(each.size)}]` : ArrayBuffer.isView(each) || each instanceof ArrayBuffer ? `[bytes]` : each,
			2
		)
		setLooked(text.length > 4000 ? `${text.slice(0, 4000)}\n…` : text)
	}
	const total = () => databases().reduce((sum, d) => sum + d.bytes, 0) + cacheList().reduce((sum, c) => sum + c.bytes, 0)

	return (
		<Dialog
			open={props.open ?? true}
			ark={{ onRequestDismiss: overLeaving }}
			title='Storage in this browser'
			size='xl'
			onClose={props.close}
			footer={
				<>
					<Button variant='ghost' onClick={() => void refresh()} disabled={busy()}>
						Weigh again
					</Button>
					<Button onClick={props.close}>Done</Button>
				</>
			}
		>
			<div class='grid max-h-[70vh] min-w-0 gap-3 overflow-x-hidden overflow-y-auto text-[13px] [&>*]:min-w-0' data-storage-dialog>
				<Show when={usage()}>
					{(u) => (
						<div class='grid gap-1'>
							<div class='flex flex-wrap justify-between gap-x-3'>
								<span>
									The browser says this page keeps <b>{bytesText(u().used)}</b> of the <b>{bytesText(u().quota)}</b> it may
								</span>
								<span class='text-muted-foreground'>{u().persisted ? 'kept for good' : 'may be cleared by the browser'}</span>
							</div>
							<div class='h-1.5 overflow-hidden rounded bg-[#ffffff14]'>
								<div class='h-full bg-accent' style={{ width: `${Math.min(100, (u().used / Math.max(1, u().quota)) * 100)}%` }} />
							</div>
						</div>
					)}
				</Show>
				<p class={note}>
					{busy() ? 'Weighing what is kept…' : `Found ${bytesText(total())} below (sizes worked out from what is kept: close, not to the byte).`}{' '}
					Taking something away cannot be undone: a click arms a button, a second does it.
				</p>
				<Show when={said()}>
					<p class='text-accent'>{said()}</p>
				</Show>

				<div class='flex flex-wrap items-center gap-2'>
					<h3 class={`${title} flex-1`}>Databases (IndexedDB)</h3>
					<Show when={databases().length || cacheList().length}>
						<Sure
							label='Delete everything'
							tip='Every database and every kept file of this page: maps kept in the browser, drafts, saves, replays. The settings (below) stay'
							run={run(async () => {
								for (const database of databases())
									await deleteDatabase(database.name, () => setSaid('Waiting: another tab has a database open. Close the game or the editor there.'))
								for (const cache of cacheList()) await deleteCache(cache.name)
							}, 'Took every database and kept file away')}
						/>
					</Show>
				</div>
				<Show when={!busy() && !databases().length}>
					<p class={note}>None.</p>
				</Show>
				<For each={databases()}>
					{(database) => (
						<div class='grid min-w-0 gap-0.5 rounded-md border border-[#ffffff14] p-1.5 [&>*]:min-w-0' data-storage-database={database.name}>
							<div class={row}>
								<span class='min-w-0 flex-1 truncate font-bold'>{database.name}</span>
								<span class={size}>{bytesText(database.bytes)}</span>
								<Sure
									label='Delete'
									tip='Takes the whole database away: what the game or the editor kept in it is gone'
									run={run(
										() => deleteDatabase(database.name, () => setSaid('Waiting: another tab has it open. Close the game or the editor there.')),
										`Took ${database.name} away`
									)}
								/>
							</div>
							<For each={database.stores}>
								{(store) => (
									<>
										<div class={`${row} pl-4`}>
											<Button
												variant='bare'
												class='min-w-0 flex-1 truncate text-left hover:text-accent'
												onClick={() => void openStore(database.name, store.name)}
												tip='Its records'
												data-storage-store={store.name}
											>
												{opened()?.database === database.name && opened()?.store === store.name ? '▾' : '▸'} {store.name}{' '}
												<span class='text-muted-foreground'>({store.records})</span>
											</Button>
											<span class={size}>{bytesText(store.bytes)}</span>
											<Sure
												label='Empty'
												tip='Takes every record of it away'
												run={run(() => deleteRecords(database.name, store.name), `Emptied ${store.name}`)}
											/>
										</div>
										<Show when={opened()?.database === database.name && opened()?.store === store.name}>
											<div class='grid min-w-0 gap-0.5 pl-8 [&>*]:min-w-0'>
												<For each={opened()!.records.slice(0, 300)}>
													{(record) => (
														<div class={row} data-storage-record>
															<span class='min-w-0 flex-1 truncate' data-tip={String(record.key)}>
																{String(record.key)}
																<Show when={record.what !== String(record.key)}>
																	<span class='text-muted-foreground'> · {record.what}</span>
																</Show>
															</span>
															<span class={size}>{bytesText(record.bytes)}</span>
															<Button variant='bare' class={`${control} flex-none`} onClick={() => void look(database.name, store.name, record.key)}>
																Look
															</Button>
															<Sure
																label='Delete'
																tip='Takes this record away'
																run={run(() => deleteRecords(database.name, store.name, [record.key]), `Took ${String(record.key)} away`)}
															/>
														</div>
													)}
												</For>
												<Show when={opened()!.records.length > 300}>
													<p class={note}>And {opened()!.records.length - 300} smaller ones.</p>
												</Show>
												<Show when={looked()}>
													<pre class='max-h-60 overflow-auto rounded bg-[#00000040] p-2 text-[11px] whitespace-pre-wrap'>{looked()}</pre>
												</Show>
											</div>
										</Show>
									</>
								)}
							</For>
						</div>
					)}
				</For>

				<h3 class={title}>Files kept between visits (Cache Storage)</h3>
				<Show when={!busy() && !cacheList().length}>
					<p class={note}>None.</p>
				</Show>
				<For each={cacheList()}>
					{(cache) => (
						<div class={row} data-storage-cache={cache.name}>
							<span class='min-w-0 flex-1 truncate'>
								{cache.name} <span class='text-muted-foreground'>({cache.files} files)</span>
							</span>
							<span class={size}>{bytesText(cache.bytes)}</span>
							<Sure
								label='Delete'
								tip='Takes the kept files away: they are fetched again when wanted'
								run={run(() => deleteCache(cache.name), `Took ${cache.name} away`)}
							/>
						</div>
					)}
				</For>

				<h3 class={title}>Settings (localStorage)</h3>
				<For each={local()}>
					{(item) => (
						<div class={row}>
							<span class='min-w-0 flex-1 truncate'>{item.key}</span>
							<span class={size}>{bytesText(item.bytes)}</span>
							<Sure label='Delete' tip='Takes this setting away' run={run(() => deleteLocalStorage([item.key]), `Took ${item.key} away`)} />
						</div>
					)}
				</For>
			</div>
		</Dialog>
	)
}
