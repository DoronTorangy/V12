import { createEffect, createSignal, type JSX, onCleanup, onMount, Show } from 'solid-js'
import type { Assets, ModelMaterials, PortraitHost, PortraitRef, PortraitSpec, SpeakerLook, UnitLook } from '@v12-engine/client'
import { Portraits } from '@v12-engine/client/common'
import { cn, Toggle } from '@v12-engine/client/kit'

/*
 * A portrait as the game draws it (DL1), in a panel of the editor: the client's own portraits (`Portraits`) on the
 * stage the editor's drawing gives them, into one box. The Model
 * view's Portrait tab shows a type's with its framing as it is moved; the Cinematic panel's line and a rule's line show
 * who says them, talking
 */

/** What a preview is drawn with: the portraits' stage, the files, and how a unit and a type are found */
export interface PortraitPreviewHost {
	/** The stage the live portraits are drawn on (the editor's drawing's `portraitStage`): none, and the portrait is a still */
	stage?: PortraitHost['stage']
	assets?: Assets
	materials?: ModelMaterials
	/** A type's look, as the preview is to show it: the game's, or the one being made */
	look(type: string): Pick<UnitLook, 'model' | 'portrait'> | undefined
	/** A type's kind (`UnitTypeDef.kind`): a building is seen whole */
	kindOf?(type: string): string | undefined
	/** The map's unit of that name (or id), and its type */
	unit?(name: string | number): { id: number; type: string } | undefined
}

/**
 * A portrait in a square box of `size` CSS pixels: who `spec` says, talking while `talking` says, in the line's mood;
 * drawn while the box is up, taken away with it. "No model" where there is none to show
 *
 * @internal
 */
export function PortraitPreview(props: {
	host: () => PortraitPreviewHost | undefined
	spec: () => PortraitSpec | undefined
	talking: () => boolean
	emotion?: () => string | undefined
	size?: number
	class?: string
	/** Keeps the scene drawing while the preview is up (an editor's stage drawn on demand): what lets it go */
	hold?: () => () => void
}): JSX.Element {
	return (
		<Show when={props.host()} keyed>
			{(host) => <Box {...props} host={host} />}
		</Show>
	)
}

function Box(props: {
	host: PortraitPreviewHost
	spec: () => PortraitSpec | undefined
	talking: () => boolean
	emotion?: () => string | undefined
	size?: number
	class?: string
	hold?: () => () => void
}) {
	let canvas!: HTMLCanvasElement
	const [live, setLive] = createSignal<boolean>()
	const size = () => props.size ?? 160
	onMount(() => {
		const ratio = Math.min(window.devicePixelRatio || 1, 2)
		canvas.width = canvas.height = Math.round(size() * ratio)
		const { host } = props
		const objects = (unit: string | number) => host.unit?.(unit)
		const portraitHost: PortraitHost = {
			stage: host.stage,
			assets: host.assets,
			materials: host.materials,
			resolve: (unit) => objects(unit)?.id,
			typeOf: (id) => objects(id)?.type,
			look: (type) => host.look(type),
			kindOf: host.kindOf && ((type) => host.kindOf!(type)),
			still: async () => undefined
		}
		const portraits = new Portraits(portraitHost)
		const box = portraits.box(canvas)
		const release = props.hold?.()
		createEffect(() => {
			const spec = props.spec()
			setLive(box.show(spec, { talking: props.talking(), emotion: props.emotion?.() }))
		})
		onCleanup(() => {
			portraits.dispose()
			release?.()
		})
	})
	return (
		<div
			class={cn('relative grid flex-none place-content-center overflow-hidden rounded-sm border border-border bg-panel-deep', props.class)}
			style={{ width: `${size()}px`, height: `${size()}px` }}
			data-portrait-preview={live() === undefined ? undefined : live() ? 'live' : 'none'}
		>
			<canvas ref={canvas} style={{ width: `${size()}px`, height: `${size()}px` }} aria-hidden='true' />
			<Show when={live() === false}>
				<span class='absolute inset-0 grid place-content-center text-[12px] text-faint-foreground'>No model</span>
			</Show>
		</div>
	)
}

/** What a speaker's preview is drawn with, of the editor: its drawing's portraits' stage, its files, the game's view, the map's units */
export interface SpeakerPreviewEditor {
	scene: { portraitStage?: PortraitHost['stage'] }
	assets: Assets
	view: { units: { looks: Record<string, UnitLook>; materials?: ModelMaterials }; cinematics?: { speakers?: Record<string, SpeakerLook> } }
	map: { objects: readonly { id: number; type: string; name?: string }[] }
	/** The game's types, for their kinds (a building is seen whole) */
	registry?: { units: { has(type: string): boolean }; unit(type: string): { kind: string } }
}

/**
 * The host a preview of a speaker is drawn with in the editor: the map's portraits' stage, the game's looks, the map's units by
 * their names (a cinematic's line or a rule's says one: `{ unit: 'hero' }`)
 *
 * @internal
 */
export function speakerPreviewHost(editor: SpeakerPreviewEditor): PortraitPreviewHost {
	return {
		stage: editor.scene.portraitStage,
		assets: editor.assets,
		materials: editor.view.units.materials,
		look: (type) => editor.view.units.looks[type],
		kindOf: (type) => (editor.registry?.units.has(type) ? editor.registry.unit(type).kind : undefined),
		unit: (name) => {
			const object = editor.map.objects.find((each) => (typeof name === 'number' ? each.id === name : each.name === name))
			return object && { id: object.id, type: object.type }
		}
	}
}

/**
 * Who says a line, as the game shows them (DL1): the line's own portrait, the unit that says it (a rule's line), or
 * the speaker's look's; a face live and talking in the line's mood (its talk stopped and started here), a picture as it is
 *
 * @internal
 */
export function SpeakerFace(props: {
	editor: SpeakerPreviewEditor
	speaker: string | undefined
	portrait?: PortraitRef
	unit?: string | number
	emotion?: string
	url?: (path: string) => string
}): JSX.Element {
	const [talking, setTalking] = createSignal(true)
	const look = () => (props.speaker ? props.editor.view.cinematics?.speakers?.[props.speaker] : undefined)
	const portrait = (): PortraitRef | undefined => {
		const own = props.portrait || look()?.portrait
		if (props.unit === undefined || props.unit === '') return own
		return { ...(typeof own === 'object' && own), unit: props.unit }
	}
	return (
		<div class='mt-2 flex items-start gap-2.5' data-speaker-face={props.speaker ?? ''}>
			<Show
				when={typeof portrait() === 'object'}
				fallback={
					<Show when={portrait()} fallback={<p class='text-[12px] text-faint-foreground'>No face: their initial on their colour.</p>}>
						{(picture) => (
							<img
								class='size-[96px] rounded-sm border border-border object-cover'
								src={props.url?.(picture() as string) ?? (picture() as string)}
								alt=''
							/>
						)}
					</Show>
				}
			>
				<PortraitPreview
					host={() => speakerPreviewHost(props.editor)}
					spec={() => portrait() as PortraitSpec}
					talking={talking}
					emotion={() => props.emotion}
					size={96}
				/>
			</Show>
			<div class='grid min-w-0 gap-1 text-[12px]'>
				<span class='truncate font-bold' style={{ color: look()?.color }}>
					{look()?.name ?? props.speaker ?? 'Nobody'}
				</span>
				<span class='text-faint-foreground'>
					{typeof portrait() === 'object' ? 'As the portrait box shows them while the line is said' : 'A picture'}
				</span>
				<Show when={typeof portrait() === 'object'}>
					<span class='flex items-center gap-1.5'>
						<Toggle on={talking()} onValue={setTalking} label='Talking' data-speaker-talk />
						Talking
					</span>
				</Show>
			</div>
		</div>
	)
}
