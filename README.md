# Microtome

`tome` turns UTF-8 Markdown into a standalone HTML document with embedded styles.
It uses Blood's `md` renderer, escapes raw HTML and filters link and image schemes.
The default page uses no scripts. Images are not bundled; only same-origin images
are allowed, and relative paths resolve from the output file.

Newsreader headings and Source Sans 3 body text work offline. Each page
includes the Latin webfonts and their SIL Open Font License (about 111 KiB
total). Other scripts fall back to system fonts. Code and section numbers
use the system monospace font.

The screen layout numbers top-level `#` chapters and `##` sections in the
margin. On narrow screens the numbers move above the headings. Printing
switches to light paper and wraps long code lines.

With Blood 0.0.27:

```sh
blood pkg lock
blood check
blood test
blood build tome.main -o ./tome

./tome notes.md > notes.html
./tome notes.md -o notes.html
./tome --interactive notes.md -o chapters.html
printf '# Notes\n' | ./tome -o notes.html
```

Omit the input or use `-` for stdin. Use `-- -` to read a file named `-`.
Omit `-o` or use `-o -` for stdout. Input must be a regular file or stdin, up
to 16 MiB. This bounds input, not the size of expanded Markdown.

`-o` replaces a regular file atomically after rendering. It refuses symlinks
and aliases of the input. Never redirect stdout onto your source: the shell
truncates that file before `tome` starts.

## macOS reader

On macOS 15 or later, install Apple's Command Line Tools and Blood 0.0.27.
Build the local, ad-hoc signed app and open a document:

```sh
sh macos/build.sh
open -a "$PWD/target/Microtome.app" notes.md
```

Drag `target/Microtome.app` to your Applications folder. To make it the
default viewer, select a Markdown file in Finder, choose **Get Info → Open
with → Microtome → Change All**. Choose your previous editor the same way
to undo it. **Open With** still lets you edit individual files. Quick Look
and plain-text files are separate.

The app opens `.md` and `.markdown` files in read-only windows using the
bundled `tome --interactive` and WebKit. No server or adjacent HTML file is
needed. Use Command-O to open files and Command-R to reload after editing.
Relative images and Markdown links work in the document's folder and its
subfolders. Symlinks and paths outside that folder are blocked. Clicked
HTTP and HTTPS links open in your default browser.

After building, run `sh macos/verify.sh` in a graphical login session to
check the reader in WebKit without installing it or changing file associations.

## Interactive reading

`--interactive` turns the stacked sheets in the sticky header into a Chapters
button for top-level `#` headings (or `##` if there are no chapters).
The crimson line tracks progress. On wider screens the header also shows
the percentage and current chapter.

Select a sheet or title to jump. Use the section count beside a chapter to
expand its `##` headings. The current section opens highlighted. Tab to the
section count and press Enter to toggle it. Up/Down moves through chapters
and expanded sections, Left/Right switches groups, Home/End selects the
first/last chapter, and Enter jumps. Escape or Cancel restores your reading
position. The overview respects reduced motion and stays out of print.

Choose **Remember my place** in Chapters to save the heading and relative
offset locally for this file. On reopening, **Resume reading** in the header
returns there without an automatic jump. **Forget position** in Chapters
removes the saved position and turns saving off. Browser storage may be
blocked or temporary, particularly on `file://`; navigation still works.

The file works offline, including on `file://`. Its CSP permits one hashed
inline script and WebAssembly compilation (`'wasm-unsafe-eval'`). If scripting,
Canvas2D or WebAssembly is unavailable, the document remains readable.

### Search

Press `Cmd+K` or `Ctrl+K`, or use the search button in the header. Search
matches literal text in headings, paragraphs, lists, tables and code, ignoring
case. Matches can span inline formatting but not separate blocks. Queries stay
in the open page and are not saved to browser storage.

Up/Down selects a match, including across result pages. Press Enter or tap
an excerpt to jump to the highlighted text. Escape or Cancel returns to the
original reading position. Reopen search to continue with the same query.

### Rebuilding the interactive asset

The native build uses the checked-in asset. To rebuild it after changing
`navigation/`, use Blood 0.0.27, wasm32-capable Clang, `wasm-ld` and OpenSSL.
The checked-in build uses Clang 23.1.8 and LLD 21.1.8 without LTO. Set
`BLOOD_CC` and `BLOOD_WASM_LD` to their executable paths if not on `PATH`.

```sh
(cd navigation && blood test --engine native)
sh navigation/generate.sh
sh navigation/generate.sh --check
```