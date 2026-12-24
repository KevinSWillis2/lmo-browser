# Sound credits

Replace any clip by dropping a new MP3 over the same filename. The app serves `/sounds/*.mp3` as static assets.

## Bundled character stingers

| File | Line / sound | Source |
| --- | --- | --- |
| `rayray-up.mp3` | German-accented “Danke schön!” | espeak-ng `de` TTS, rendered to MP3 |
| `kittybumps-up.mp3` | Cat meow | Original synthesized tones (ffmpeg sine sweep). Public domain / CC0 dedication by the project |
| `rathtar-up.mp3` | Mexican-Spanish-accented “Chili has beans!” | Piper `es_MX-claude-high` neural TTS |
| `volbeck-up.mp3` | “Oh, you know him?” | Piper `en_US-lessac-medium` neural TTS |
| `winston-up.mp3` | “If there is hope, it lies in the proles.” | espeak-ng `en-gb` TTS |
| `tyrano-up.mp3` | “Say, Jim! Whoo! ... That's a bad outfit!” | Piper `en_US-lessac-medium` neural TTS |
| `arcanaut-up.mp3` | “Arcanaut online.” | Piper `en_US-lessac-medium` neural TTS |
| `bob/ooh-1.mp3` | Placeholder “Ooh!” | Piper `en_US-lessac-medium` |
| `bob/ooh-2.mp3` | Placeholder “Mmm!” | Piper `en_US-lessac-medium` |
| `bob/ooh-3.mp3` | Placeholder “Well hello.” | espeak-ng `en-gb` |
| `bob/legacy-up-*.mp3` | Existing eBob upvote stingers copied into the random-group folder | Previously bundled project clips |

No copyrighted movie audio is included.

## Bob stingers folder

Upvotes for eBob, names with a whole-word `bob`, and Dennis Hothman play a **random** MP3 from `/sounds/bob/`.

To add more stingers:

1. Slice the source clip into short MP3s.
2. Drop them into `public/sounds/bob/` (any filename ending in `.mp3`).
3. Redeploy. The server lists that folder at `/api/sounds/bob`.

Keep files small (a second or two) so iPhone Safari can decode them quickly.
