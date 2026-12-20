/**
 * The sounds of the interface as it moves (UX1): a screen or a menu opening and closing, the pointer coming onto a
 * button, a press (`GameView.hud.sounds`: the game's sounds by name; `StartAppOptions.sounds`: files by address).
 * Silent where left out
 *
 * @beta
 */
export interface UiSounds {
	/** The sound played when a screen or a menu opens, by name */
	open?: string
	/** The sound played when a screen or a menu closes, by name */
	close?: string
	/** The sound played when the pointer comes onto a button, by name */
	hover?: string
	/** The sound played when a button is pressed, by name */
	press?: string
}
