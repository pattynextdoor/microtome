# Microtome

**Read Markdown like a book.** Open a `.md` file in the [macOS reader](#macos-reader),
or use [`tome`](#quick-start) to turn it into a single HTML page you can read offline.

In **Chapters**, each sheet is a heading from your document. Pick one to jump,
or press `Esc` to land exactly where you left off.

![Five chapters stacked on registration pins. The first sheet, Anatomy of a letter, is highlighted in crimson and expanded to show two sections.](assets/chapters.png)

## Quick start

From the repository root, with **Blood 0.0.27** installed, try this README:

```sh
blood build tome.main -o ./tome
./tome --interactive README.md -o readme.html
```

Open `readme.html` in your browser. Press `Cmd+K` or `Ctrl+K`, search for
`WebKit`, then press `↓` and `Enter` to jump to the next mention.

For a **script-free** page, leave off `--interactive`:

```sh
./tome README.md -o print.html
```

Both versions embed styles and fonts, but not images. Image paths resolve
from the HTML file. If you move this example, bring `assets/chapters.png` too.

## macOS reader

Prefer to double-click a file? On **macOS 15+** with Apple's Command Line
Tools and Blood 0.0.27, build the app and open this README:

```sh
sh macos/build.sh
open -a "$PWD/target/Microtome.app" README.md
```

The app bundles `tome --interactive` and renders `.md` and `.markdown` in
read-only WebKit windows. It writes no HTML beside your notes. Use `Cmd+O`
to open more files and `Cmd+R` to reload after editing.

**Make it the default:** Drag `target/Microtome.app` into Applications.
Select a Markdown file in Finder, then choose **Get Info → Open with →
Microtome → Change All**. To undo, repeat with your editor. You can still
use **Open With** to edit a file. Plain text and Quick Look are separate.

Relative images and Markdown links work inside the document's folder and
its subfolders. The reader blocks symlinks and paths outside that folder.
Clicked HTTP and HTTPS links open in your default browser.

## Reading controls

In the app and interactive HTML, a crimson line tracks progress. Wide
screens also show the percentage and current chapter.

| Action | Controls |
| --- | --- |
| Browse chapters | **Chapters** → pick a sheet or title. Select the section count to expand it. |
| Move through the outline | `↑` / `↓` for entries, `←` / `→` for groups, `Home` / `End` for first or last chapter. |
| Expand from the keyboard | `Tab` to a section count, then `Enter`. |
| Find a passage | **Search**, `Cmd+K` or `Ctrl+K`. Use `↑` / `↓` to move through matches across pages. |
| Jump or go back | `Enter` jumps to the selection. `Esc` or **Cancel** restores your reading position. |

**Chapters** turns `#` headings into sheets and `##` headings into sections.
Without `#`, each `##` gets a sheet. The overview highlights your current
section and respects reduced motion.

**Search** ignores case and matches literal text across inline formatting,
one heading, paragraph, list item, table cell or code block at a time.
Tap an excerpt to jump to a match. Queries last until you close or reload
the page and never enter browser storage.

**Remember my place** in Chapters saves the heading and your offset within
it locally for that file. Next time, choose **Resume reading** to return.
**Forget position** clears the bookmark and stops saving. Storage can be
temporary or unavailable on `file://`; navigation still works.

## Type and print

Newsreader sets the headings and Source Sans 3 sets the body. The Latin
webfonts and their SIL Open Font License add about 111 KiB per page. Other
scripts use system fonts. Code and section numbers use system monospace.

Numbers move from the margin to above the headings on narrow screens.
Print uses light paper, wraps long code lines and hides the controls.

## CLI reference

```sh
./tome README.md > readme-static.html
printf '# Field notes\n' | ./tome -o notes.html
```

- **Input:** UTF-8, up to 16 MiB before rendering. Pass a regular file,
  omit it or use `-` for stdin. Use `-- -` for a file literally named `-`.
- **Output:** Omit `-o` or use `-o -` for stdout. `-o PATH` replaces a regular
  file atomically after rendering. It refuses symlinks and aliases of the input.
- **Safety:** Never redirect stdout onto your source. The shell truncates
  the file before `tome` starts.

Blood's `md` renderer escapes raw HTML and filters link and image schemes.
Exported pages allow only same-origin images. The interactive page's content
security policy permits one hashed inline script and WebAssembly compilation
(`'wasm-unsafe-eval'`). Without JavaScript, Canvas2D or WebAssembly, the text
remains readable.

## Development

```sh
blood check
blood test --engine native
(cd navigation && blood test --engine native)
```

After building the ad-hoc signed macOS app, run `sh macos/verify.sh` in a
graphical session to check WebKit without installing the app or changing
file associations.

### Rebuild the interactive asset

Normal builds use the checked-in asset. After editing `navigation/`, use
Blood 0.0.27, wasm32-capable Clang, `wasm-ld` and OpenSSL. The checked-in
build uses Clang 23.1.8 and LLD 21.1.8 without LTO. Set `BLOOD_CC` and
`BLOOD_WASM_LD` to the executable paths if they aren't on `PATH`.

```sh
sh navigation/generate.sh
sh navigation/generate.sh --check
```
