# Microtome

`tome` turns UTF-8 Markdown into a standalone HTML document with embedded styles.
It uses Blood's `md` renderer, escapes raw HTML and filters link and image schemes.
The page uses no scripts. Images are not bundled; only same-origin images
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
printf '# Notes\n' | ./tome -o notes.html
```

Omit the input or use `-` for stdin. Use `-- -` to read a file named `-`.
Omit `-o` or use `-o -` for stdout. Input must be a regular file or stdin, up
to 16 MiB. This bounds input, not the size of expanded Markdown.

`-o` replaces a regular file atomically after rendering. It refuses symlinks
and aliases of the input. Never redirect stdout onto your source: the shell
truncates that file before `tome` starts.