# Civilarium: touch device profile sheet

Phase 9 Task 9. The TDD asks for 15-minute profiles at 1× and 20× "on a recorded Mac and a midrange touch device", logging frame times, worker lag, save size and peak memory locally. The Mac runs are in `profiles/`. This sheet is for the touch device run, which is yours.

You need about 70 minutes: four 15-minute sessions, plus setup.

## 1. Record the device

| | |
|---|---|
| Device and model | |
| OS and version | |
| Browser and version | |
| Battery charge at start, and on charger or not | |
| Low power mode on or off | |
| Date | |

## 2. Serve the built game to the device

On the Mac, in the repository:

```
pnpm build
pnpm exec vite preview --host 0.0.0.0 --port 4173
```

Find the Mac's address on your network (System Settings → Wi-Fi → Details → IP address). On the device, both on the same network, open:

```
http://<the Mac's address>:4173/?profile
```

`?profile` turns on the measurements. Nothing is sent anywhere: the numbers stay in the page until you read them.

The offline cache does not start over a plain network address (browsers allow it only on `localhost` or HTTPS). That is expected and does not affect the profile.

## 3. Play each session

Do the four sessions in this order, each in a fresh tab, so each starts a new game:

| Session | On the new-game screen | Speed |
|---|---|---|
| A | Aurel island | 1× |
| B | Aurel island | 20× |
| C | With a rival upriver | 1× |
| D | With a rival upriver | 20× |

Before each new tab, delete the saved games, so each session starts clean: open Saves, delete every save, and confirm. Or clear the site's data in the browser settings.

For 15 minutes, keep the game playing:
- When the island pauses at its first shortage, press Play again.
- When the rival game pauses for the water review, press Play again. Your choice stays as it was.
- Otherwise, leave it running. Don't lock the screen or switch apps: browsers slow down hidden pages, and that would spoil the frame times.

## 4. Read the numbers

At the end of each session, read the summary from the page's console.

- **Android with Chrome:** connect the device to the Mac by USB with USB debugging on. On the Mac, open `chrome://inspect` in Chrome, find the tab and press Inspect.
- **iPhone or iPad with Safari:** turn on Settings → Safari → Advanced → Web Inspector. Connect the device to the Mac, then in Safari on the Mac choose Develop → *your device* → the tab.

In the console, type:

```
civilariumProfile()
```

Copy the whole result into a file named `touch-<session>.json` (for example `touch-A.json`), and note the day the top strip shows.

Safari reports no JavaScript heap, so `peakHeapBytes` will be `null`. For memory on Safari, record a Timelines session with the Memory track in Web Inspector during the session, and note the largest "JavaScript" figure.

## 5. Fill in

| | A: island 1× | B: island 20× | C: rival 1× | D: rival 20× |
|---|---|---|---|---|
| Day reached | | | | |
| fps | | | | |
| Frame time p50 / p95 / p99 / max (ms) | | | | |
| Frames over 30 fps budget (`overBudget.touch`) | | | | |
| Worker lag p95 / max (ticks) | | | | |
| Save size (`saveBytes`) | | | | |
| Peak memory | | | | |
| Did the device get hot or the game stutter? | | | | |

Send me the four files and this table. I'll add them to the release report next to the Mac's.
