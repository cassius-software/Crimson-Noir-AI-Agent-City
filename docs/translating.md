# Translating the page

The page's words live in typed catalogs under `src/lang`. English is the source; every other language is a
translation of it, line by line. This guide is for whoever writes or reviews a translation. MANUAL.md (Languages)
says what a player sees.

## Where the lines are

- `src/lang/en/<namespace>.ts` holds the English lines, each with a note for translators above it (what the line
  is, where it shows, what each value is).
- `src/lang/<tag>/<namespace>.ts` holds one language's lines for that namespace, as `key: [text, fingerprint]`.
  `src/lang/<tag>/index.ts` gathers its namespaces, and `src/lang/catalogs.ts` registers the language.
- `src/lang/locales.ts` lists every language: its tag, its own name (endonym), its English name, its direction and
  its stage.

## The grammar

A line is plain text with values in braces, a small part of the ICU message format that translation tools read:

| Written | Shows |
|---|---|
| `{name}` | a value as it is |
| `{size, number, integer}` | a number in the language's digits and separators, rounded |
| `{n, number, percent}` | 0.5 as 50 % in the language's own way |
| `{n, number, ::.0}`, `{n, number, ::.00}` | a number with exactly one or two decimals (ICU's skeleton): 2.5 km as "2.50" in English, "2,50" in French |
| `{n, plural, one {# line} other {# lines}}` | the branch for the number's plural form in the language; `#` is the number |
| `{on, select, yes {On} other {Off}}` | the branch named by the value |

- Keep every value of the English line, by the same name. Move it anywhere the sentence needs it.
- A select has the same branches as the English one (translate what is inside them).
- A plural gives exactly the forms the language has: `one` and `other` for German; `one`, `many` and `other` for
  French, Spanish and Portuguese (`many` is for round millions: "1 000 000 d’images"); `one`, `few`, `many` and
  `other` for Polish, all six for Arabic. `=0` and other `=N` branches may be added for any language.
- Some values are drawn apart from the words around them: a shop's, a home's or a person's name is bold and keeps its
  own direction (the page wraps it, wherever the language puts it). A value that names a key or a console command
  (`{key}`, `{command}`) is shown as it is: never translate it.
- An apostrophe is an ordinary character. A line may not contain a brace of its own, a `#` outside a plural's
  branch, markup, a web address, or any direction or invisible character (write a no-break space as `\u00a0`).

## The fingerprint

The second item of each entry is the fingerprint of the English line it was translated from (FNV-1a over the
line's UTF-16 code units, base 36, seven characters: `fingerprint()` in `src/lang/catalog.ts`). When the English
line changes, its fingerprint changes, and the old translation is no longer shown: that line shows in English until
it is translated again. `node --test src/lang/catalogs.test.ts` lists every such line with the fingerprint of the
English now; update the text and the fingerprint together.

## Stages

- `source`: English.
- `preview`: offered in the Language item and the console, marked as a preview, never given to a device by itself.
- `auto`: complete and reviewed; a device asking for it gets it without a choice. The catalog test fails an `auto`
  language with a missing or stale line.
- `hidden`: reachable only by tag (`?lang=en-XA`, the pseudo-language that shows which words are not yet translated).

Before the first language moves to `auto`, pin the browser smoke to English (`?lang=en`): it finds buttons by their
English words.

## Before a language is offered

- Its script must be one the 14A screen (`src/02_Define_The_Rules/conduct.ts`) reads, so its players can type to
  Sloane in it. Today that is Latin letters.
- Every line passes the 14A screen and the repository's licence gate (no other owner's names).
- A native speaker has read it. Until then it stays a preview.
