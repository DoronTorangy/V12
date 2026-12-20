import { For, Show } from 'solid-js'
import type { GameView } from '@v12-engine/client'
import { laidFile } from '@v12-engine/client/common'
import { LOOKS_FILE, type LooksSounds, SOUND_FIELDS } from '@v12-engine/client/looks-file'
import { Label, TextField } from '@v12-engine/client/kit'
import { AssetNameField } from './AssetNameField'
import { assetDrop } from './assetDrop'
import { type LookTabProps, Origin, useField } from './LookTabs'
import { note, row, rowName } from './shared'

/*
 * How a unit type is pictured and how it sounds, set on the Model view (campaign plan RC4): its icon (the card, the
 * tiles, the selection), a picture in `icons/`, and its sounds by name, each written into `looks.json`
 * (`LooksEntry.icon`, `sounds`) over what the view's code says. A file of the Assets panel dropped on a field names it.
 * Its portrait (its picture, its live portrait) is the Portrait tab's (`PortraitTab`)
 */

/** The view's fields as its code says them, before `looks.json` was laid over them */
const codeOf = (props: LookTabProps): Partial<GameView> => laidFile(props.client.view, LOOKS_FILE)?.code ?? props.client.view

/**
 * A picture by its path in `icons/`: typed, or a file of the Assets panel dropped on it, shown beside
 *
 * @internal
 */
export function PictureField(props: {
	label: string
	tip: string
	value: string | undefined
	code: string | undefined
	url: (path: string) => string
	onValue: (path: string | undefined) => void
	name: string
}) {
	const shown = () => props.value ?? props.code
	return (
		<Label class={row} data-tip={props.tip} data-look-field={props.name} {...assetDrop(['icon'], (path) => props.onValue(path))}>
			<span class={rowName}>{props.label}</span>
			<TextField
				size='sm'
				class='min-w-0 flex-1'
				placeholder={props.code ? `the code's: ${props.code}` : 'a picture in icons/, or one dropped here'}
				value={props.value ?? ''}
				onChange={(event) => props.onValue(event.currentTarget.value.trim() || undefined)}
			/>
			<Show when={shown()}>
				{(path) => (
					<img class='size-[34px] flex-none rounded-sm border border-border object-cover' src={props.url(path())} alt='' data-look-picture />
				)}
			</Show>
		</Label>
	)
}

/**
 * The Model view's Icon tab: a unit type's icon (its portrait's picture is the Portrait tab's)
 *
 * @internal
 */
export function IconTab(props: LookTabProps) {
	const icons = () => codeOf(props).hud?.icons
	const icon = useField<string>(
		props,
		'icon',
		(value) => (typeof value === 'string' ? value : undefined),
		() => icons()?.units?.[props.type]
	)
	const url = (path: string) => props.client.assets.iconUrl(path)
	return (
		<div class='grid gap-[3px]' data-look-tab='icon'>
			<Origin client={props.client} own={icon.own()} code={!!icons()?.units?.[props.type]} onAsCode={() => void icon.save(undefined)} />
			<PictureField
				label='Icon'
				tip='What the card, the tiles of a group and the selection show of it: a picture in icons/'
				value={icon.own() ? icon.draft() : undefined}
				code={icons()?.units?.[props.type]}
				url={url}
				onValue={(path) => (path ? icon.setDraft(path) : icon.asCode())}
				name='icon'
			/>
			<p class={note}>A picture of the Assets panel (icons/) can be dropped on it. Its portrait’s picture is set on the Portrait tab.</p>
		</div>
	)
}

/** A sound of a type by what it is for: `select`, `voice.move` */
const soundAt = (sounds: LooksSounds | undefined, key: string): string | undefined => {
	const [first, second] = key.split('.')
	const at = (sounds as Record<string, unknown> | undefined)?.[first]
	return second ? ((at as Record<string, unknown> | undefined)?.[second] as string | undefined) : (at as string | undefined)
}

/** Sounds with one of them set, or taken out (`undefined`); nothing where none is left */
function withSound(sounds: LooksSounds | undefined, key: string, name: string | undefined): LooksSounds | undefined {
	const [first, second] = key.split('.')
	const out: Record<string, unknown> = { ...sounds }
	if (second) {
		const voice: Record<string, unknown> = { ...(out.voice as object) }
		if (name) voice[second] = name
		else delete voice[second]
		if (Object.keys(voice).length) out.voice = voice
		else delete out.voice
	} else if (name) out[first] = name
	else delete out[first]
	return Object.keys(out).length ? (out as LooksSounds) : undefined
}

/**
 * The Model view's Sounds tab: what a unit type sounds like, a field for each sound (`SOUND_FIELDS`) with ▶ to hear it,
 * a name of the game's sounds (`hit` for hit_1.mp3, hit_2.mp3…), one uploaded, or one of the Assets panel dropped
 *
 * @internal
 */
export function SoundsTab(props: LookTabProps) {
	const sounds = useField<LooksSounds>(props, 'sounds', () => undefined)
	const code = () => codeOf(props).sounds?.types?.[props.type] as LooksSounds | undefined
	return (
		<div class='grid gap-[3px]' data-look-tab='sounds'>
			<Origin client={props.client} own={sounds.own()} code={!!code()} onAsCode={sounds.asCode} />
			<For each={SOUND_FIELDS}>
				{(field) => (
					<div
						class={row}
						data-tip={soundAt(code(), field.key) ? `The code's: ${soundAt(code(), field.key)}` : undefined}
						data-look-sound={field.key}
					>
						<span class={rowName}>{field.label}</span>
						<AssetNameField
							editor={props.client}
							kind='sound'
							label={field.label}
							optional
							value={soundAt(sounds.draft(), field.key) ?? soundAt(code(), field.key)}
							onValue={(name) => {
								const next = withSound(sounds.draft(), field.key, name)
								if (next) sounds.setDraft(next)
								else sounds.asCode()
							}}
						/>
					</div>
				)}
			</For>
			<p class={note}>The sounds the file says go over the code's, one by one; what neither says is as the game does for all units or buildings.</p>
		</div>
	)
}
