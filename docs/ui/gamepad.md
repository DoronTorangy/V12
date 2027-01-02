# Game controllers

Every game can be played with a controller, and so can its menus. A controller that is plugged in works once one of its buttons is pressed (browsers show it to the page only then); with none plugged in it costs nothing. What the player used last, keyboard or controller, decides which keys the interface shows.

## Quick start

An RTS needs nothing: the left stick moves a cursor, A selects, X orders, the right stick scrolls the map. Say more only to change the buttons, or give your own actions one:

```ts no-check
input: {
	pad: { actions: { 'worker.idle': ['Pad:LB+Pad:Down'] } },
	keys: {
		actions: {
			add: [{ id: 'td.nextWave', label: 'Call the next wave now', default: ['N'], pad: ['Pad:RT+Pad:Up'], run: (client) => client.runAction('nextWave') }]
		}
	}
}
```

The player rebinds them on the **Keys** screen, beside the keys, by pressing the button.

## Common tasks

### Walk a hero with the left stick

Turn the cursor off and read the sticks in a frame phase of your own:

```ts no-check
const walk = new StickWalk()

export const view: GameView = {
	input: { pad: { cursor: false } },
	framePhases: [
		{
			name: 'my.pad',
			run({ dt }, client) {
				const hero = myHero(client)
				if (hero) walk.frame(dt, client, hero, client.pad.on ? client.pad.way('left') : undefined)
			}
		}
	]
}
```

`StickWalk` sends ordinary `move` orders, at most ten a second, the way the camera looks, and a `stop` as the stick is let go of. So the unit walks at once on the player's screen, as it does after a click. Against a wall it goes along it. Call `walk.forget()` when the unit gets another order.

### Aim an ability

```ts no-check
const how = abilityAim(client, hero, 'fireball') // its kind, its range, who it fits
const way = client.pad.way('right')
const target = snapAim(
	hero.pos,
	way,
	enemies.map((entity) => ({ entity })),
	{ range: how.range }
)
client.pad.aim(target?.pos ?? pointThatWay, hero.pos) // the aim is drawn there
```

`client.pad.aim(point)` puts the pointer over a spot of the ground, so everything that follows a mouse follows the stick. `snapAim` picks who is meant: the nearest to the way aimed, or the nearest of all with the stick at rest. A choice's `weight` makes it wanted more.

### Hear a button before the client does

`input.pad.hear(press, client)` gets each press and release while no window is open. Return `true` to take a press. `client.keys.isPadAction('hero.ability.1', press.code, press.held)` says whether it is an action's button, wherever the player put it.

### Show a button

`client.keys.key(id)` gives the button while the controller is used. `<KeyText text={…} />` from the kit draws it as the controller's own sign, and other keys as text. `<PadGlyph button='A' />` draws one.

### Make a menu of your own work

It does already, if its buttons are buttons: the D-pad and the left stick go to the nearest thing that way, A presses it, B is Esc, LB and RB change tabs (`role='tablist'`), the right stick scrolls. An open `role='dialog'` keeps the focus inside. Where that is not enough, say so in the page:

| Attribute          | What it does                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| `data-pad-first`   | has the focus first as the screen opens                                                                |
| `data-pad-tabs`    | LB and RB go through the buttons in it                                                                 |
| `data-pad-picks`   | a list where going to something picks it; the one picked has the focus first                           |
| `data-pad-back`    | what B presses, where the screen does not hear Esc                                                     |
| `data-pad='Start'` | the button that presses it from anywhere on the screen                                                 |
| `data-pad-keys`    | a list for the keyboard whose buttons are drawn in the world: the D-pad is its arrow keys, A its Enter |
| `data-pad-scope`   | a window that is no dialog: while it shows, the controller is its                                      |

The ring's colour is `--vg-pad-ring`. `[data-vg-device='gamepad']` is on the page's root while a controller is used.

### Shake it

```ts no-check
client.pad.rumble({ strong: 0.6, seconds: 0.15 })
```

Nothing happens on a controller or browser that cannot, or when the player turned shaking off in the settings.

## Reference

### Buttons

Named by their place, as on an Xbox controller: `A`, `B`, `X`, `Y`, `LB`, `RB`, `LT`, `RT`, `Back`, `Start`, `LS`, `RS` (the sticks pressed), `Up`, `Down`, `Left`, `Right`. In a binding each is `Pad:<name>`, and two are `Pad:LB+Pad:A`: the first held, the second pressed. They are shown with the signs of the player's own controller, Xbox, PlayStation or neither, which the settings can change.

### The buttons of a game with a cursor (`PAD_ACTIONS`)

| Button                | Does                                                                      |
| --------------------- | ------------------------------------------------------------------------- |
| Left stick            | moves the cursor                                                          |
| Right stick           | scrolls the map; with LT it zooms                                         |
| A (held: drag a box)  | selects, and presses buttons of the interface                             |
| X                     | orders                                                                    |
| Y                     | attack                                                                    |
| B                     | puts away, goes back                                                      |
| LT                    | held: as Shift, orders queue and selections add up                        |
| LB with X, Y, B, A    | the hero's four abilities                                                 |
| LB with down          | the next line of a conversation                                           |
| LB with up            | the hero's shop                                                           |
| RT with B, X, Y       | stop, hold, patrol                                                        |
| RT with A, RT with LB | ping, the wheel of pings                                                  |
| RB                    | the next kind of unit in the selection                                    |
| D-pad                 | up: the army; right: the hero; down: an idle worker; left: the last alert |
| Left stick pressed    | selects nothing                                                           |
| Right stick pressed   | held: the camera follows                                                  |
| Start, Back           | the menu, the list of keys                                                |

### `client.pad`

| Member                   | What                                                                         |
| ------------------------ | ---------------------------------------------------------------------------- |
| `on`                     | whether the controller plays the game now: used last, and no window open     |
| `left`, `right`          | the sticks, −1 to 1 each way, past their dead zone and along their curve     |
| `way('left' \| 'right')` | the way a stick points on the ground as the camera looks, or nothing at rest |
| `held(action)`           | whether an action's button is down                                           |
| `aim(point, from?)`      | puts the pointer over a spot of the ground; `null` takes it away             |
| `rumble(how)`            | shakes the controller                                                        |
| `enabled`                | `false` for a game that only plays behind a menu                             |

### Without a client (`pads`)

`pads` reads the controllers for the whole page: `connected`, `down(button)`, `listen(press => …)`, `onFrame(dt => …)`, `feel` (the dead zone and curve, `STICK_FEEL`), `rumble`. `inputDevice()` is `'keyboard'` or `'gamepad'`, a signal, and `onInputDevice` tells of a change. When the page loses the focus every button is let go of.
