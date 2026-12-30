---
'@v12-engine/engine': patch
---

A computer's squad that is strung out on its way no longer stops at the same spot over and over. It gathers where its units can walk to, not in the wood or on the cliff that its middle happens to be, and once it has waited in vain it goes on a good way before it stops again (`TaskState.waited`). A squad sent to fight at a place leaves alone those of its units that are on that very order already.
