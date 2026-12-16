# Fastest Log Secret Redactor: Mask PII & Keys

[![make.fun · u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![rank](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/Richat1801/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f-entry/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)
[![reward](https://make.fun/badge/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f/Richat1801/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f-entry/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f)

Entry for the make.fun bounty
[u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f](https://make.fun/c/u-bryanphan-fastest-log-secret-redactor-mask-pii-keys-6f4a7b4f):
replace every API key, email address and 16-digit card number in a log, in
that order, leaving every other byte untouched. Least CPU time wins.

## Approach

The key and card passes are the brief's regexes, rewritten only in ways that
keep the same language (`(?:[sp]k|mfk)` for `(sk|pk|mfk)`, the card's `{3}`
group unrolled).

The email pass is not the brief's regex
`/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g`. That pattern is
quadratic on long runs of local-part characters containing no `@` (URLs,
ids, JSON keys): at every position inside such a run it consumes the rest of
the run, fails to find `@`, and backtracks. Instead the pass walks `@` to
`@` with `indexOf` and reconstructs exactly what the regex would match:

- local part: the maximal `[A-Za-z0-9._%+-]` run ending at the `@`, never
  reaching back before the previous match's end (so the `.x@y.org` left
  after `a@b.com` in `a@b.com.x@y.org` is still found);
- domain: the maximal `[A-Za-z0-9.-]` run after the `@`, taking the last dot
  with a non-empty domain part before it and at least two letters after it,
  with the TLD the maximal letter run after that dot (so `a@b.co1` matches
  `a@b.co`, and `a@b.co.x1` also matches `a@b.co`);
- a failed `@` is skipped outright: a shorter local part ending there faces
  the same domain, and a match using a later `@` cannot start at or before
  this one because the local-part class excludes `@`.

Each `@` scans only its own local/domain runs, disjoint from the next `@`'s,
so the pass is linear.

The file is read and written as latin1. Every character the patterns name
is ASCII and latin1 maps bytes 1:1 to code points, with bytes >= 0x80
non-word/non-class either way, so matches land on exactly the same bytes as
UTF-8 decoding would give and the output is byte-identical — while avoiding
UTF-8 decode/encode of a mostly-ASCII megabyte string. The entry also uses
CommonJS `require` instead of an ESM import to skip the ESM loader.

## Verification

- All 4 public examples from the kit (including the 1.8 MB practice log)
  reproduce byte-for-byte.
- 58,086 adversarial cases (fragment pairs/soups, random character soup,
  targeted email and card-group generators, non-ASCII, CRLF, keys inside
  words/emails, email+card adjacency, second `@`, digit after TLD, five
  card groups) match the brief's three-`replace` reference byte-for-byte.
- Synthetic dense and sparse ~1.8 MB logs also match the reference.

## Benchmark (local, practice log, in-process, best of interleaved rounds)

| pipeline | time |
| --- | --- |
| brief's three `replace` calls (latin1) | ~131 ms |
| this entry (decode + 3 passes + encode) | ~11 ms |

The email regex alone was ~128 ms of the reference pipeline; the `indexOf`
scan is ~1–3 ms. Absolute numbers are from a shared, throttled VM and only
the ratio is meaningful.

## Run

`node main.ts` with `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` set (falling
back to `/input` and `/output`): reads the only file in the input directory,
writes the redacted log to the output directory with a `.out` suffix.
Node.js 22, standard library only.

## License

MIT
