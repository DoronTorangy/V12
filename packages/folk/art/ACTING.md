# Clips for cutscenes

For whoever writes films. The clips are made by [`acting.py`](acting.py) and the files of [`acts/`](acts); they lie beside each model in a file of
their own (`folk/<id>.acting.glb`), and only who asks for them loads them. Heroes, townsfolk and the lords of the Dreadmarrow have them all; soldiers
have what soldiers do in films (marked `*`; more for one of them: `acting.py -- reefpiker whole gather`); the two who ride on many legs (`herdfather`, `silkreaver`)
have the talking and the dead. Each is made for the body it is for: hands land on the own knee, face and ground of each.

```ts
import { acting, actingStrides, beside } from 'folk/view'

const orsen = film.actor(acting('tidesworn', { armed: false }), { x: 40, z: 42, facing: 0 })
orsen.play(2, 'Kneel_Down') // stays in the last pose until …
orsen.play(4.2, 'Kneel_Idle', { blend: 0 }) // … the loop takes over, from the very same pose
orsen.play(9, 'Kneel_Up')
```

## How they are made to be used

- **Hands.** `Talk_…`, `Execute`, `Guard_…`, `Look_Round`, `Battle_Cry`, `Charge_Start`, `Wounded_Stagger`, `Wounded_Stand`, `Tired_Walk` and the dead are played with
  what one holds (`acting(id)`). Everything else is made for empty hands: `acting(id, { armed: false })`. Whoever holds nothing has `Free_…` alone
- **A long blade** that is as long as who holds it (Ashka's) hangs low and out to the right in all `Talk_…`, so face and chest are free. For her without it, or with it on her back:
  `Free_…` and `armed: false`
- **Rest.** `Talk_…` begins and ends in `Idle_A`, `Free_…` and everything else that ends standing in `Free_Idle`. So who is unarmed stands in `Free_Idle`, not in `Idle_A`
- **In, on, out.** `Kneel_Down` → `Kneel_Idle` → `Kneel_Up`: each begins exactly where the last ends (`blend: 0`). So do `OneKnee_…`, `Sit_Down` → `Sit_Fire` → `Sit_Up`, `Collapse` →
  `Collapsed` → `Collapsed_Up`, `Cover_Face` → `Weep` → `Uncover_Face`, `Cower_Down` → `Cower_Idle` → `Cower_Up`, `Free_CrossArms` → `Free_ArmsCrossed` → `Free_UncrossArms`,
  `Talk_TurnBack` → `Talk_BackTurned` → `Talk_TurnToFace`, `Shoved_Down` → `Fallen_Idle` → `Fallen_Up` (or `Helped_Up`), `Wheel_Start` → `Wheel_Turn`, `Pick_Up` → `Holds_Small` → `Set_Down`,
  `Read_Letter` → `Drop_Letter`, `Guard_Shaking` → `Guard_GivesWay`, `Chained_Stand` → `Chains_Off`, `Sleep` → `Wake`, `Light_Fire` and `Hand_Over_Ash` from `OneKnee_Idle`, `Rise_Dead_…` (from the end of `Death_A`) → `Idle_Dead`
- **Walks** stay in their place: `walk(…, { clip: 'Refugee_Walk_1' })` goes as fast as the feet do, if the actor is told how fast that is: `film.actor(acting(id), { …, strides: actingStrides(id) })`. `Drag_Body` goes backward
- **Who ends elsewhere.** The feet are not where they were when `Push_Door` (.45 of a leg ahead), `Shoved` (.80 behind), `Grabbed_LetGo` (.50 behind), `Moved_Aside` and `Guard_GivesWay` (.60 to the left) end;
  a leg is about .8 m at size 1. `stand()` them there, and the next clip with `blend: 0`
- **Two together** begin at the same moment, and the other stands as `beside(clip, first, other)` says (place, facing, how high; measured for both sizes). Who is carried is lifted by its `y`, and goes with who carries
- **Of a size.** Hands land where they should only if the two are drawn nearly as large as each other. In the game heroes are 1.6 to 1.8 and villagers 1, so a hero grabs over a
  villager's head. `const [one, two] = evened('krakenbride', 'salt_villager_1')` gives the `scale` of each for the shot in which they touch: for both actors and in `beside`
- **The mouth** is shut in all of them: a line spoken over them moves it. Only sleepers and the dying close their eyes, and of these only the heroes have lids
- **Marks** are seconds at speed 1: the sound of a knee, the blood, the letter that leaves the hand
- **Time** a clip by `actingClips[clip].seconds`: `prop.seconds(clip)` is undefined until the actor's file of clips is there

## When a body changes

A clip turns joints by their names and knows nothing of what hangs on them, so colours, plates, faces and weapons in the same hand may change freely. If joints are
new, gone or elsewhere (a cape cut anew, an apron for a coat, a broader shoulder, a longer leg), the clips must be made again after the model is built, or the new cloth
stands still and hands miss. One command finds whose clips no longer fit their models, and makes just those (about 2 to 5 minutes each):

```sh
blender --background --factory-startup --python packages/folk/art/acting.py -- stale gather
```

When the films are all written, `npm run filmed -w folk` says which clips they name, and `npm run filmed -w folk -- --cut` cuts every file down to these. It comes last: who is
made again after it has all clips again, and a film that names another clip needs its people made again.

<!-- what follows is written by `acting.py -- gather` -->

## Talking, with what they hold

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Talk_Point`* | 2.5 | point 0.62 |  | A finger at somebody: drawn back first, thrust out, and twice pressed home |
| `Talk_OpenHand`* | 2.6 | open 0.8 |  | An open hand held out, the palm up: here it is, or: give it to me |
| `Talk_BothHands` | 2.9 | open 0.88 |  | Both hands out and open: what else was there to do? |
| `Talk_ShakeHead`* | 2.3 |  |  | No. The chin goes down first, the shaking dies away |
| `Talk_Nod`* | 1.8 |  |  | Yes: one deep, one small |
| `Talk_Fist` | 2.4 | hit 1.08 |  | A fist before the chest, shaken once, and brought down on nothing |
| `Talk_LeanIn` | 3.4 | foot 0.6, point 1.55, foot 3.1 |  | A step, and the face right before the other's: a threat said quietly. The last thing is a finger |
| `Talk_WaveAway` | 2.2 | sweep 0.55 |  | Enough of it: the back of the hand, across and out, and the face already turned |
| `Talk_Shrug`* | 1.9 |  |  | How should I know? |
| `Talk_Stop`* | 2.2 | open 0.5 |  | A palm against it: not one step more |
| `Talk_LookDown`* | 3.4 |  |  | The eyes go to the ground, and it takes a while until they come up again |
| `Talk_LookAway`* | 2.8 |  |  | The face goes aside, then the shoulder after it |
| `Talk_Bow` | 3 |  |  | Polite, from the hips, a hand on the chest |
| `Talk_OwnBreast` | 2.8 |  |  | On my life |
| `Talk_HandOnWeapon` | 3 | grip 0.6 |  | The hand goes to what hangs at the belt, or to what is held, and stays there: said to make a point. Then it leaves it |
| `Talk_Listen` | 6.4 loop |  |  | Somebody else is speaking: the weight on one leg, the head a little aside, a small nod at what is true |
| `Talk_TurnBack` | 2.2 | foot 0.85, foot 1.5 |  | He turns round, the head first, in two steps, and shows them his back |
| `Talk_BackTurned` | 6.4 loop |  |  | The back to them, for as long as it takes |
| `Talk_TurnToFace` | 2.1 | foot 1.15, foot 1.58 |  | And round to them again: the head over the shoulder first |

## Talking, with empty hands

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Free_Point` | 2.5 | point 0.62 |  | A finger at somebody: drawn back first, thrust out, and twice pressed home |
| `Free_OpenHand` | 2.6 | open 0.8 |  | An open hand held out, the palm up: here it is, or: give it to me |
| `Free_BothHands` | 2.9 | open 0.88 |  | Both hands out and open: what else was there to do? |
| `Free_ShakeHead` | 2.3 |  |  | No. The chin goes down first, the shaking dies away |
| `Free_Nod` | 1.8 |  |  | Yes: one deep, one small |
| `Free_Fist` | 2.4 | hit 1.08 |  | A fist before the chest, shaken once, and brought down on nothing |
| `Free_LeanIn` | 3.4 | foot 0.6, point 1.55, foot 3.1 |  | A step, and the face right before the other's: a threat said quietly. The last thing is a finger |
| `Free_WaveAway` | 2.2 | sweep 0.55 |  | Enough of it: the back of the hand, across and out, and the face already turned |
| `Free_Shrug` | 1.9 |  |  | How should I know? |
| `Free_Stop` | 2.2 | open 0.5 |  | A palm against it: not one step more |
| `Free_LookDown` | 3.4 |  |  | The eyes go to the ground, and it takes a while until they come up again |
| `Free_LookAway` | 2.8 |  |  | The face goes aside, then the shoulder after it |
| `Free_Bow` | 3 |  |  | Polite, from the hips, a hand on the chest |
| `Free_OwnBreast` | 2.8 |  |  | On my life |
| `Free_HandOnWeapon` | 3 | grip 0.6 |  | The hand goes to what hangs at the belt, or to what is held, and stays there: said to make a point. Then it leaves it |
| `Free_Listen` | 6.4 loop |  |  | Somebody else is speaking: the weight on one leg, the head a little aside, a small nod at what is true |
| `Free_TurnBack` | 2.2 | foot 0.85, foot 1.5 |  | He turns round, the head first, in two steps, and shows them his back |
| `Free_BackTurned` | 6.4 loop |  |  | The back to them, for as long as it takes |
| `Free_TurnToFace` | 2.1 | foot 1.15, foot 1.58 |  | And round to them again: the head over the shoulder first |
| `Free_Idle`* | 9.6 loop |  |  | Standing with empty hands: the weight goes from one leg to the other, the eyes go after something |
| `Free_CrossArms` | 1.5 |  |  | The arms are crossed: say what you like |
| `Free_ArmsCrossed` | 6.4 loop |  |  | Standing so |
| `Free_UncrossArms` | 1.3 |  |  | And let go again |

## Grief, surrender, fear

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Kneel_Down`* | 2.2 | knee 0.98, knee 1.42 |  | One knee goes to the ground, then the other; the hands come to rest on the thighs |
| `Kneel_Idle`* | 6.4 loop |  |  | On both knees, waiting |
| `Kneel_Up`* | 2.4 | foot 0.62 |  | A foot is set before him, a hand on that knee, and he pushes himself up |
| `OneKnee_Down`* | 1.7 | foot 0.55, knee 1.08 |  | Down on one knee, as before a king, or beside somebody |
| `OneKnee_Idle`* | 6.4 loop |  |  | On one knee, an arm over the other |
| `OneKnee_Up`* | 1.8 |  |  | And up again |
| `Beg`* | 4.8 loop |  |  | On the knees, the hands wrung before the face, rocking: begins and ends as `Kneel_Idle`'s knees are |
| `Collapse`* | 3.6 | knee 1.42, hands 2.5 |  | It is said, and he stands there. Then the knees give, he comes down on them, the trunk after, the hands, and the head last |
| `Collapsed`* | 4.8 loop |  |  | Folded over the ground, sobbing |
| `Collapsed_Up`* | 2.4 |  |  | He pushes himself off the ground and stays on his knees |
| `Cover_Face` | 1.8 |  |  | Both hands go up and cover the face |
| `Weep` | 4.8 loop |  |  | Standing, the face in the hands |
| `Uncover_Face` | 1.9 |  |  | The hands are drawn down over the face, and let go |
| `Stand_Over`* | 6.4 loop |  |  | Over somebody who lies there: the hands together before him, the head down |
| `Cower_Down`* | 1.1 |  |  | Something comes at him: arms over the head, and down |
| `Cower_Idle`* | 4 loop |  |  | Small, both arms over the head, shaking, and once a look out from under them |
| `Cower_Up`* | 2.6 |  |  | It is over. He does not believe it yet |
| `Lie_Idle`* | 6.4 loop |  |  | Lying on the back, asleep or worn out |
| `Lie_Dead`* | 1 loop |  |  | Lying there, and nothing moves any more: not the chest, nothing |

## Two together

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Execute`* | 4.2 | hit 2.18 | `Executed`: 1.05 m ahead, turned 90° to the left | Over the head, held there for a breath, and down on who kneels before him |
| `Guard_Shaking`* | 4.8 loop |  |  | With his weapon held out before him, and it shakes: he would rather be anywhere else, and he stays |
| `Guard_GivesWay`* | 3 | foot 1.45, foot 2.1 |  | From `Guard_Shaking`: the hand comes on his shoulder, the weapon sinks, and he lets himself be put aside. For `Move_Aside`, in place of `Moved_Aside` |
| `Grab_Collar`* | 1.5 | grab 0.52 | `Grabbed`: 0.66 m ahead, face to face | The right hand shoots out and has the other by the collar, and pulls him in |
| `Grabbed`* | 1.5 |  | with `Grab_Collar` | Taken by the collar: struck back by it, then pulled up on the toes, both hands on the wrist that holds him |
| `Grab_Hold`* | 4.8 loop |  | `Grabbed_Hold`: 0.66 m ahead, face to face | Held there, shaken once in a while |
| `Grabbed_Hold`* | 4.8 loop |  | with `Grab_Hold` | Held so, on the toes |
| `Grab_LetGo`* | 1.6 | let go 0.42 | `Grabbed_LetGo`: 0.66 m ahead, face to face | He is thrown off |
| `Grabbed_LetGo`* | 2.6 | foot 0.72 | with `Grab_LetGo` | Thrown back: two steps to find the feet again, a hand at the throat. He ends .5 legs further back |
| `Shove`* | 1.7 | hit 0.47 | `Shoved`: 0.8 m ahead, face to face | Both hands against the chest, the whole weight after them |
| `Shove_Down` | 1.7 | hit 0.47 | `Shoved_Down`: 0.8 m ahead, face to face | The same shove, for who goes down from it |
| `Shoved`* | 2.4 | foot 0.8, foot 1.1 | with `Shove` | He goes back three steps with the arms out, and stands: .8 legs further back |
| `Shoved_Down`* | 2 | fall 1.02 | with `Shove_Down` | He goes over his own heels and sits in the dirt, and stays there, looking up |
| `Fallen_Idle`* | 4.8 loop |  |  | There he sits |
| `Fallen_Up`* | 2.4 |  |  | And gets up again, over one knee; where he stood when he was shoved |
| `Move_Aside` | 3 | grab 0.7, let go 2.1 | `Moved_Aside`: 0.7 m ahead, face to face | A hand on the shoulder, and he is put aside: almost gently, and there is nothing to be done against it |
| `Moved_Aside`* | 3 | foot 1.4, foot 2.05 | with `Move_Aside` | He lets it happen: a step to the side, .6 legs to his left, the eyes on the other |
| `Drag_Body`* | 1.6 loop (0.2 to 0.6 m/s) | foot 0.1, foot 0.9 | `Dragged`: 1.24 m ahead, the same way | Backwards, bent, by the wrists: a heave with every step. He goes the way his back shows |
| `Dragged`* | 1.6 loop |  | with `Drag_Body` | On the back, the arms over the head in somebody's grip, the heels leaving two lines |
| `Bound_Kneel`* | 4.8 loop |  |  | On the knees, the hands bound behind the back |
| `Executed`* | 4.2 | hit 2.18, fall 2.95 | with `Execute` | He hears it come, and stretches the neck. Then he falls as something falls that nobody holds any more |
| `Hold_Back`* | 3.2 loop |  | `Held_Back`: 0.36 m ahead, the same way | From behind, both arms round the chest, the heels in the ground |
| `Held_Back`* | 3.2 loop |  | with `Hold_Back` | Towards somebody he cannot get to: the one arm stretched out, the feet slipping |
| `Hold_Dies` | 6 |  | `Dying_Dies`: 0.5 m ahead, 0.3 m to the right, turned 90° to the right | He takes the hand that comes up to his face. When it falls he does not understand it. Then he does |
| `Hold_Dead`* | 4.8 loop |  | `Dead_Held`: 0.5 m ahead, 0.3 m to the right, turned 90° to the right | Bent over, rocking |
| `Dying_Held`* | 4.8 loop |  | with `Hold_Dying` | In somebody's arms: short breaths, the head turned to who holds him |
| `Dying_Dies`* | 6 | dies 3.3 | with `Hold_Dies` | The last words: the head comes up, the hand goes to the other's face. Then both fall |
| `Dead_Held`* | 4.8 loop |  | with `Hold_Dead` | Nothing in him moves but what the other moves |
| `Lay_Down` | 4.2 | down 2.0 | `Laid_Down`: 0.5 m ahead, 0.3 m to the right, turned 90° to the right | Down to the ground, slowly, the head last; the hands stay a moment |
| `Laid_Down`* | 4.2 |  | with `Lay_Down` | He is let down to the ground, and stays as he is laid |
| `Turn_Body` | 5 | grab 1.0, down 2.35 | `Turned_Body`: 0.5 m ahead, 0.3 m to the right, turned 90° to the right | From `Kneel_Idle`: both hands go over somebody who lies on the face, take the far shoulder and the far hip, and pull. Then he sees who it is. `Close_Eyes` goes on from it |
| `Turned_Body`* | 5 | down 2.35 | with `Turn_Body` | On the face, and turned over by somebody: the far side comes up, the arm falls after it, the head last. As `Laid_Down` leaves him |
| `Close_Eyes` | 4.4 | close 2.0 | `Eyes_Closed`: 0.5 m ahead, 0.3 m to the right, turned 90° to the right | A hand over the face of who lies there, from the brow down. It stays a moment |
| `Eyes_Closed`* | 4.4 |  | with `Close_Eyes` | (For who has eyelids: the heroes) |
| `Carry_Child` | 4.8 loop |  | `Carried_Child`: 0.24 m ahead, 0.1 m to the left, face to face, lifted | A child on the left arm; standing, and walking |
| `Carry_Child_Walk` | 1.367 loop (0.3 to 0.7 m/s) | foot 0.08, foot 0.76 | `Carried_Child_Walk`: 0.24 m ahead, 0.1 m to the left, face to face, lifted | A child on the left arm; standing, and walking |
| `Carried_Child` | 4.8 loop |  | with `Carry_Child` | Astride, the arms round the neck, the head on the shoulder |
| `Carried_Child_Walk` | 1.367 loop |  | with `Carry_Child_Walk` | Astride, the arms round the neck, the head on the shoulder |
| `Carry_Shoulder`* | 4.8 loop |  | `Carried_Shoulder`: 0.08 m ahead, 0.2 m to the right, face to face, lifted | Somebody over the right shoulder: the arm round the legs, the body bent against the weight |
| `Carry_Shoulder_Walk`* | 1.367 loop (0.3 to 0.9 m/s) | foot 0.08, foot 0.76 | `Carried_Shoulder_Walk`: 0.08 m ahead, 0.2 m to the right, face to face, lifted | Somebody over the right shoulder: the arm round the legs, the body bent against the weight |
| `Carried_Shoulder`* | 4.8 loop |  | with `Carry_Shoulder` | Hanging over the shoulder, the arms and the head down the back |
| `Carried_Shoulder_Walk`* | 1.367 loop |  | with `Carry_Shoulder_Walk` | Hanging over the shoulder, the arms and the head down the back |
| `Carry_Arms` | 4.8 loop |  | `Carried_Arms`: 0.4 m ahead, 0.16 m to the right, turned 90° to the right, lifted | Somebody across both arms, the head at the left; standing, and walking |
| `Carry_Arms_Walk` | 1.367 loop (0.3 to 0.7 m/s) | foot 0.08, foot 0.76 | `Carried_Arms_Walk`: 0.4 m ahead, 0.16 m to the right, turned 90° to the right, lifted | Somebody across both arms, the head at the left; standing, and walking |
| `Carried_Arms`* | 4.8 loop |  | with `Carry_Arms` | Lying in both arms, the head and an arm hanging |
| `Carried_Arms_Walk`* | 1.367 loop |  | with `Carry_Arms_Walk` | Lying in both arms, the head and an arm hanging |
| `Put_To_Bed` | 6.4 | down 1.7, cover 3.2 | `Put_In_Bed`: 0.4 m ahead, 0.16 m to the right, turned 90° to the right, lifted | A child, laid into a bed that stands before him (the edge .2 in front, .45 high), and covered |
| `Put_In_Bed` | 6.4 |  | with `Put_To_Bed` | Limp with sleep, from the arms into the bed; and it goes on sleeping |
| `Hand_Over`* | 3 | give 1.3 | `Take_Over`: 0.98 m ahead, face to face | Something is held out, and given |
| `Take_Over`* | 3 | give 1.3 | with `Hand_Over` | The hand comes to take it, and draws it in to look at it |
| `Help_Up`* | 3.4 | grab 1.1, let go 2.75 | `Helped_Up`: 0.86 m ahead, face to face | A hand held down to who sits in the dirt, and a pull |
| `Helped_Up`* | 3.4 |  | with `Help_Up` | From `Fallen_Idle`: he looks at the hand before he takes it |
| `Pull_Out`* | 4 | grab 1.05, out 2.45 | `Pulled_Out`: 0.82 m ahead, face to face | In the water to the waist: he reaches down for an arm, has it by the wrist, and leans back with all he weighs. The other hand goes under the arm |
| `Pulled_Out`* | 4 | grab 1.05, out 2.45 | with `Pull_Out` | In it to the chin, one arm up and one beating; then hanging on the hand that has him, on his feet, and bent over his own breath. The water is his hip high |

## Work

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Wheel_Start` | 4.4 | grip 0.7, turn 3.05 |  | It is stuck. He hangs his weight on it: once, twice; and it goes |
| `Wheel_Turn` | 2.4 loop |  |  | Hand over hand. One lap is a sixth of the wheel for each hand |
| `Push_Door`* | 4.6 | push 1.2, gives 2.75, foot 3.4 |  | A heavy door, .85 ahead: both hands flat against it, the shoulder after them; it gives a hand's breadth, and then all at once. He ends a step further on (.45 legs) |
| `Pull_Lever` | 3.6 | grip 0.6, gives 1.85, stop 2.1 |  | A lever as long as an arm, its foot on the ground .55 ahead, standing up; it is pulled over towards him |
| `Light_Fire` | 5 | light 2.15 |  | On one knee. The right hand is held flat over the wood, .55 ahead: nothing; it trembles; and the fire comes up into it. The hand stays longer than it should. (Coldforge's people make fire so.) |
| `Hand_Over_Ash` | 6 loop |  |  | On one knee, the hand turned over the ashes, feeling for what is left of the warmth; then the fingers are rubbed together. Goes on and on |
| `Pick_Up`* | 3.4 | take 1.45 |  | Something small from the ground, .5 ahead: a shoe. It is looked at, and kept (the hand ends before the chest: `Holds_Small`) |
| `Holds_Small`* | 6.4 loop |  |  | It lies in both hands, and he looks at it |
| `Set_Down`* | 4 | down 1.5 |  | It is put down, .5 ahead, as if it could break; and the hand stays on it |
| `Read_Letter` | 6.4 loop |  |  | The eyes go along the lines, the head a little with them |
| `Drop_Letter` | 4.2 | let go 2.25 |  | He has read it. The hands do not know any more that they hold it |
| `Press_Stone` | 4.6 | touch 1.28, press 1.8, let go 3.4 |  | The hand is laid on a stone (.72 ahead, at the height of the chest) and pressed there: a vow, a name, a door. Lightning may come when it lies |
| `Dig_Hands` | 1.8 loop | scrape 0.2, scrape 1.1 |  | On the knees, with bare hands, the one and the other, .5 ahead. A lap is one pull of each |
| `Dig_Spade`* | 3 loop | dig 0.95, throw 2.05 |  | With a spade in both hands (it hangs in the right hand's slot, its blade along the thumb's back end): in, a foot on it, up, and over the shoulder to the left |
| `Cut_Rope`* | 3.2 | hit 0.92, hit 1.92, parts 1.95 |  | With an axe in the right hand: over the shoulder and down on a rope .62 ahead, .85 high; once more; it parts |
| `Throw_Down` | 2.4 | let go 0.64, lands 0.85 |  | Something is thrown on the ground before somebody's feet, 1 m ahead |
| `Throw_At` | 2.3 | let go 0.64 |  | Something is thrown at somebody, in fury, without aiming |
| `Push_Aside` | 3.4 | touch 0.65, open 1.3 |  | A cloth that hangs in the way is put aside with the back of the hand, and he looks through |
| `Touch_Face` | 3.6 | touch 1.05 |  | A hand on somebody's cheek, .72 ahead: of who is as tall as he. (On a child: `Touch_Child`) |
| `Touch_Child` | 3.6 | touch 0.88 |  | On one knee before a child: the hand on its cheek (.68 ahead, 1.0 high) |

## War

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Look_Round`* | 6 |  |  | After it: he turns his head over the whole field, and the body goes after it. What he sees he takes in slowly |
| `Battle_Cry`* | 3.4 | cry 0.74, cry ends 2.4 |  | The weapon goes up over the head, and everything he has comes out of him. (The mouth is the film's) |
| `Charge_Start`* | 1 | foot 0.95 |  | Down into the knees, the weight goes over the front foot, the first step pushes off. It ends in the first stride: `Running_A` goes on from it (blend .15) |
| `Wounded_Stagger`* | 1.9 loop (0.1 to 0.5 m/s) | foot 0.11, foot 1.06 |  | Wounded, and still going: the one foot drags, the body falls towards every step and is caught again |
| `Wounded_Stand`* | 4.8 loop |  |  | Standing with it, for as long as he can |
| `Tired_Walk`* | 1.7 loop (0.2 to 0.6 m/s) | foot 0.1, foot 0.95 |  | A long way behind him, and the weapon is heavy |
| `Wounded_Crawl`* | 2.4 loop (0.1 to 0.5 m/s) | hand 0.1, hand 1.3 |  | On the belly, elbow by elbow, the one leg pushing, the other only coming along |
| `Startled`* | 2.4 | hear 0.45, see 1.65 |  | Something was heard: the head comes up, looks for it on the one side, on the other, finds it, and the feet already go back. Then turn him and play `Run_Scared` |
| `Refugee_Walk_1` | 1.133 loop (0.3 to 0.7 m/s) | foot 0.07, foot 0.64 |  | Of a crowd that flees, the first: a bundle held to the chest, bent over it, quick small steps |
| `Refugee_Walk_2` | 1.467 loop (0.2 to 0.5 m/s) | foot 0.09, foot 0.81 |  | The second: a sack over the right shoulder, held with that hand, the back bent under it |
| `Refugee_Walk_3` | 1.733 loop (0.1 to 0.3 m/s) | foot 0.1, foot 0.98 |  | The third: the arms hang, the head hangs, one foot is hurt; a look aside now and then at nothing |
| `Walk_LookBack` | 5.2 loop (0.3 to 0.7 m/s) | look 1.98 |  | Four steps: he walks on, turns to look back over the left shoulder, and walks on |
| `Into_Light` | 2.6 loop (0.1 to 0.2 m/s) | foot 0.16, foot 1.46 |  | Slow steps into a light that is too bright: the arm before the eyes. Then, lap after lap, only the steps |
| `Sit_Down`* | 3 | sit 1.28 |  | Down on the ground, as somebody does whose legs have had enough: a hand on the ground first, then all of him at once |
| `Sit_Fire`* | 9 loop |  |  | The arms over the knees, the head sinks, jerks up once, and sinks again |
| `Sit_Eat`* | 9 loop | bite 1.55 |  | Sitting as in `Sit_Fire`, with something in the right hand: a bite now and then, and long nothing, chewing. He looks at none of it |
| `Sit_Up`* | 2.8 |  |  | And up again, over the knee: it costs him |
| `Chained_Stand`* | 6.4 loop |  |  | Standing, the hands bound before the body, the shoulders gone down |
| `Chained_Walk`* | 1.133 loop (0.1 to 0.5 m/s) | foot 0.07, foot 0.64 |  | As long a step as the irons let him |
| `Chains_Off` | 4.4 | let go 0.55 |  | They fall off. He looks at his hands, and rubs the one wrist with the other |

## The small ones, and hands held

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Walk_Line` | 1.1 loop (0.2 to 0.5 m/s) | foot 0.07, foot 0.62 |  | One of many, behind one another: small steps, the eyes on the heels before, a hand on the shoulder or the rope before him |
| `Lead_Child` | 6.4 loop |  | `Led_Child`: 0.0 m ahead, 0.66 m to the left, the same way | Who is grown, with a child at the left hand |
| `Lead_Child_Walk` | 1.3 loop (0.3 to 0.7 m/s) | foot 0.08, foot 0.73 | `Led_Child_Walk`: 0.0 m ahead, 0.66 m to the left, the same way | Who is grown, with a child at the left hand |
| `Led_Child` | 6.4 loop |  | with `Lead_Child` | The child: two steps for one, the arm up, the eyes up at who leads it now and then |
| `Led_Child_Walk` | 0.933 loop (0.4 to 1.1 m/s) | foot 0.06, foot 0.53 | with `Lead_Child_Walk` | The child: two steps for one, the arm up, the eyes up at who leads it now and then |
| `Hand_In_Hand_L` | 6.4 loop |  | `Hand_In_Hand_R`: 0.0 m ahead, 0.64 m to the left, the same way | Two by two: this one has the other at the left |
| `Hand_In_Hand_L_Walk` | 1.3 loop (0.3 to 0.7 m/s) | foot 0.08, foot 0.73 | `Hand_In_Hand_R_Walk`: 0.0 m ahead, 0.64 m to the left, the same way | Two by two: this one has the other at the left |
| `Hand_In_Hand_R` | 6.4 loop |  | with `Hand_In_Hand_L` | And this one at the right |
| `Hand_In_Hand_R_Walk` | 1.3 loop (0.3 to 0.7 m/s) | foot 0.08, foot 0.73 | with `Hand_In_Hand_L_Walk` | And this one at the right |
| `Sleep` | 8 loop |  |  | Deep and slow |
| `Sleep_Back` | 8 loop |  |  | On the back, the head aside; as `Put_In_Bed` leaves it |
| `Wake` | 3.2 |  |  | From `Sleep`: the eyes open at something. It sits up |
| `Shiver`* | 4.8 loop |  |  | Standing in the cold, the arms round oneself, from one foot to the other |
| `Shiver_Sit` | 4.8 loop |  |  | On the ground, the knees drawn up, the arms round them, the face on them |
| `Cry` | 4.8 loop |  |  | As children cry: standing, the fists in the eyes, the whole small body in it |
| `Run_Scared`* | 3.367 loop (1.9 to 7.0 m/s) |  |  | Running as nobody runs who has learned it: the hands before the chest and flying, the head thrown back over the shoulder and round again. Six steps a lap |
| `Wave`* | 2.6 |  |  | The hand goes up and is waved; it does not know yet |
| `Sit_Warm` (cinderhart) | 5.6 | smile 2.1, smile ends 3.4 |  | Sitting as in `Sit_Fire`: her face comes up to the warmth, her eyes half close, and for a breath she smiles. Then it is gone, and the head sinks. (For who can smile: `heads/smile.py`) |

## The dead

| Clip | Seconds | Marks | The other | What |
| --- | --- | --- | --- | --- |
| `Hold_Dying`* | 4.8 loop |  | `Dying_Held`: 0.5 m ahead, 0.3 m to the right, turned 90° to the right |  |
| `Idle_Dead`* | 7 loop |  |  | Swaying a little, as a thing sways that is hung up. Twice in a while something in it pulls |
| `Walking_Dead`* | 1.7 loop (0.2 to 0.8 m/s) | foot 0.1, foot 0.95 |  | The one leg goes, the other is drawn after it; the head falls from side to side with it, always a little late |
| `Walking_Dead_2`* | 1.5 loop (0.2 to 0.8 m/s) | foot 0.09, foot 0.84 |  | The other kind: the knees do not bend any more. Chest first, the arms half before it, the face to the sky |
| `Running_Dead`* | 0.733 loop (1.6 to 7.1 m/s) | foot 0.04, foot 0.41 |  | They run as if they were falling all the time: the trunk far before the legs, the arms trailing |
| `Rise_Dead_1`* | 4.6 | stirs 0.4, stands 3.86 |  | As if a string were tied to the breastbone (who lies on the back) or to the belt (who lies on the face), and somebody pulled at it, three times |
| `Rise_Dead_2`* | 5.4 | stirs 0.45, stands 4.54 |  | An arm slaps on the ground, then the other. The trunk is pushed up from them, turned the wrong way; one knee, one foot. The head hangs behind until all else stands, and is thrown up |
| `Rise_Dead_3`* | 4.8 | stirs 0.55, stands 4.03 |  | All of a piece, like a board that is lifted at one end: the heels stay (or the toes), nothing bends. It stops half way, and trembles. Then it stands, and only then everything in it gives way at once |
