---
'@v12-engine/engine': patch
---

The `buff` effect stacks and shields the one of its buff it was about: with `stacking: 'perSource'`, the caster's own, where it stacked the first of it on the target, whoever had put that on (two casters' venoms: the second's stacks went on the first's, its own stayed at none); with `independent`, the new one, where the effect's shield went on the first. `applyBuff` returns that one (the one put on, or the one there that it renewed, replaced or kept), none where it was refused; a refused buff (the `beforeBuff` hook, an unstoppable carrier) is stacked and shielded no more. An overheal's shield goes on the healer's own the same way
