# Rose

<img src="icon.png" width="280" alt="A red rose made of words, on a black background">

A rose made of the words "I love you" in 172 languages and dialects, each in its own script. The words drift in the dark, gather into a bud, and bloom. Touch a petal and its word floats up so you can read it.

**Live:** https://date-proposal-eta-liard.vercel.app

Plain WebGL in one HTML file. No framework, no dependencies, no build step.

## Run it

```bash
python3 -m http.server 8000
```

Open http://localhost:8000. Add `?t=12` to freeze the bloom at second 12, which helps when changing how it looks.

| Control | What it does |
|---|---|
| Tap or click a petal | Read that word |
| Move the cursor, or drag a finger | Push the letters gently aside |
| Drag | Turn the rose (3D only) |
| Pinch or scroll | Zoom |
| Enter | Read a random petal, once the page itself has focus |
| R | Replay from the start |

It respects the system's reduced motion setting. Where the browser refuses to draw 3D, or gives up halfway, the same rose is typed in small ASCII letters instead, with the same story.

## Make it yours

The settings are near the top of the script in `index.html`.

| Setting | What it changes |
|---|---|
| `OPENING` | The two opening lines |
| `MUSIC`, `VOLUME` | Background song and how loud it is. Lives at `music/song.mp3` |
| `PETALS_TO_READ` | How many petals are read before the ending |
| `HER_LANGUAGE` | The language of the last petal. Must match a name in `PHRASES` |
| `INTRO` | Seconds the opening lines take |
| `DURATION` | Seconds from first word to full bloom |
| `SIZE` | Size of the words on the flower |
| `PHRASES` | The languages and their phrases |

The ending text is in the HTML just above the script, and in `storyBegins()`.

After adding or changing a phrase, rebuild the fonts. This needs Python, Node and npm:

```bash
pip install fonttools brotli
```

```bash
python3 tools/build-fonts.py
```

If you host your own copy, change the `og:image` address in `index.html` too.

## How it works

1. The browser draws every phrase whole into one texture, so joined scripts like Hindi and Arabic stay joined.
2. Each phrase becomes a ribbon. A shader flies it in and bends it along a petal, leaf or the stem.
3. On a tap, the ribbons are drawn once off screen, each in its own flat colour. The colour under the finger says which word was touched.

4. Without WebGL, a tiny film of the bare rose is read, never shown. It says which small letter gets which colour, and the letters are drawn at the screen's full sharpness.

## Files

| Path | What it is |
|---|---|
| `index.html` | The whole site |
| `fonts/` | Noto and Cormorant Garamond, cut down to the characters used |
| `tools/build-fonts.py` | Rebuilds `fonts/` |
| `film/` | The rose's colours over time, for browsers without 3D |
| `tools/record-film.js` | Records `film/` again. Do this after changing how the rose looks, `INTRO` or `DURATION` |
| `music/` | The background song, `song.mp3` |
| `manifest.json`, `icon.png` | Home screen app |
| `preview.jpg` | Link preview image |

Every push to `main` deploys through Vercel.

## About the translations

The phrases come from the [Wiktionary entry for "I love you"](https://en.wiktionary.org/wiki/I_love_you), leaving out anything marked there as needing review. That is one source, not a panel of native speakers, so corrections are welcome.

Some languages change with who is speaking. Amharic, Hebrew, Hindi, Punjabi and Vietnamese are written here as a man speaking to a woman.

## License

Code: [MIT](LICENSE). Fonts: SIL Open Font License, see [fonts/OFL.txt](fonts/OFL.txt).
