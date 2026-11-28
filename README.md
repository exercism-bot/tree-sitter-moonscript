# tree-sitter-moonscript

This is a [tree-sitter](https://tree-sitter.github.io/) grammar for [MoonScript](https://moonscript.org/), the language that compiles to Lua.
Exercism's [representer](https://github.com/exercism/representer) uses it to parse students' MoonScript solutions.

## What it covers

The grammar follows MoonScript 0.5, the current release.
It is written from MoonScript's own reference grammar (`moonscript/parse/grammar.moon`) and parses:

- statements: assignment, update assignment (`+=`, `..=` and the rest), `local`, `import ... from`, `export`, `return`, `break` and `continue`
- line decorators: `x if y`, `x unless y`, `x for ...` and `x for ... when ...`
- functions with `->` and `=>`, default parameters, `@` parameters and destructuring parameters
- calls with parentheses, with `!`, and without parentheses (`print a, b`), including arguments that continue on indented lines after a trailing comma
- method calls with `\`, `.field` and `\method` inside `with` blocks, indexing and slices
- table literals, implicit tables (`key: value` with no braces), table blocks, comprehensions and table comprehensions
- `if`, `unless`, `elseif`, `else`, `switch`/`when`, `for`, `while`, `with`, `do` and `class`, both as statements and as expressions
- strings with `#{}` interpolation, single-quoted strings, Lua long strings (`[[...]]` and `[==[...]==]`), numbers and comments

An external scanner in `src/scanner.c` tracks indentation, and decides whether a `-` is a unary minus (`f -1` calls `f` with `-1`) or a subtraction (`f - 1` and `f-1`).

## What it does not parse yet

- Block arguments with no arguments before them, as in `f` followed by an indented `key: value` table on the next line.
- A `for`, `while` or `if` expression used as an argument without parentheses (`f for x in *t do x`). The grammar reads the `for` as a line decorator.
- A long string that opens with `[[` and holds text on the same line, if it closes on a later line. The scanner reads `[[` as a nested comprehension in that case.
- Statements separated by `;`.

## Building and testing

You need Node.js and a C compiler.

```sh
npx tree-sitter-cli@0.25.10 generate
npx tree-sitter-cli@0.25.10 test
npx tree-sitter-cli@0.25.10 parse path/to/file.moon
```

The generated parser in `src/` is committed. After changing `grammar.js`, run `generate` and commit `src/` with it. CI fails if `src/` doesn't match the grammar.

The corpus tests in `test/corpus/` use code from the example solutions in [exercism/moonscript](https://github.com/exercism/moonscript) and hand-written snippets.

## Licence

MIT. See [LICENSE](LICENSE).
