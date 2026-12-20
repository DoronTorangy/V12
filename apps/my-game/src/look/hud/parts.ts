import type { GameView, HudWidgetDef, HudWidgetProps, OverlayLooks } from '@v12-engine/client'
import { createComponent, lazy } from 'solid-js'
import './console.css'
import '../ui/warden.css'
import '../ui/cursor.css'

/*
 * What the view takes of the game's interface (`book-two.md` §7b): the console's parts (`Console.tsx`), what floats over
 * the game (`look/ui`), the dialog box's and the screen's looks. The components are fetched as they are first drawn
 * (Solid's `lazy`), so the view itself is plain data where the game is made without a page (the `v12 map` command,
 * the tests); the stylesheets come with it
 */

const Dressed = lazy(() => import('./Console').then((module) => ({ default: module.Dressed })))
const Tooltip = lazy(() => import('../ui/tooltip').then((module) => ({ default: module.Tooltip })))
const Toast = lazy(() => import('../ui/toast').then((module) => ({ default: module.Toast })))
const Dialog = lazy(() => import('../ui/dialog').then((module) => ({ default: module.Dialog })))

/**
 * The client's parts the look dresses, each in a wrapper of the look's (`Console.tsx`): what floats over the console.
 * The console's own are the client's frames in the skin's brass
 */
const DRESSED = ['objectives', 'dialog', 'choice', 'cinematic', 'messages', 'outcome', 'saves', 'menu', 'timers']

/** The HUD's parts as the game draws them (`GameView.hud.widgets`): the client's own, some dressed */
export const consoleParts: HudWidgetDef[] = DRESSED.map((id): HudWidgetDef => ({
	id,
	component: (props: HudWidgetProps) => createComponent(Dressed, { ...props, widget: id })
}))

/** What floats over the game, in the look (`GameView.hud.overlays`) */
export const overlays: OverlayLooks = {
	tooltip: { component: (props) => createComponent(Tooltip, props) },
	toast: { component: (props) => createComponent(Toast, props) },
	dialog: { component: (props) => createComponent(Dialog, props) }
}

/**
 * The dialog box: a transmission over the console's left (the client's default place), a little wider than the
 * client's for the design's long lines and the framed portrait, typed as it is said
 */
export const dialogLook: NonNullable<NonNullable<GameView['cinematics']>['dialog']> = { position: 'left', width: 480, typewriter: 55 }

/** The screen's frame as a cinematic dresses it: the bars and the fade the deep warm black of the console's wells */
export const screenLook: NonNullable<NonNullable<NonNullable<GameView['cinematics']>['screen']>['look']> = {
	barColor: '#07060a',
	barSoft: 0.03,
	fadeColor: '#050506'
}
