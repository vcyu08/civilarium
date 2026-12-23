# Civilarium — Known limits

*Started in Phase 9 Task 9; completed, and shown in the game, in Phase 9 Task 12.*

## Saves grow with history

A save holds the whole history of its game, so it grows the longer the game runs. No document sets a limit on save size.

Measured on the test Mac (Phase 9 Task 9, 15-minute sessions on the built game):

| Session | Day reached | Save size | Peak page memory |
|---|---|---|---|
| Island, 1× | 897 | 1.3 MB | 40 MB |
| Island, 20× | 17,940 (about 49 years) | 26.9 MB | 136 MB |
| Rival, 1× | 894 | 1.5 MB | 41 MB |
| Rival, 20× | 16,175 (about 45 years) | 27.6 MB | 122 MB |

The page's memory rises with the save. The worker's memory is not included, because the browser reports only the page's.
