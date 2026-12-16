// Fastest Log Secret Redactor.
//
// The brief's three passes, in order: keys, emails, cards. Two of them are
// the brief's regexes (rewritten only in ways that keep the same language:
// (?:[sp]k|mfk) for (sk|pk|mfk), and the card's {3} group unrolled).
//
// The email pass is NOT the regex /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g.
// That pattern is quadratic on long runs of local-part characters with no
// '@' in them (URLs, ids, JSON keys): at every position inside such a run it
// consumes the rest of the run, fails to find '@', and backtracks. On the
// kit's 1.8 MB practice log it costs ~50x the other two passes combined.
// Instead this pass walks '@' to '@' with indexOf and reconstructs exactly
// what the regex would match:
//   - local part: the maximal run of [A-Za-z0-9._%+-] ending at the '@',
//     never reaching back before the end of the previous match (the regex
//     search resumes there, so a match starting inside that run — e.g. the
//     ".x@y.org" left after "a@b.com" in "a@b.com.x@y.org" — is found too);
//   - domain: the maximal run of [A-Za-z0-9.-] after the '@'; the regex's
//     greedy [A-Za-z0-9.-]+ gives back characters until a dot and at least
//     two letters can end the match, i.e. it takes the LAST dot in the run
//     that has a non-empty domain part before it and >= 2 letters after it,
//     and the TLD is the maximal letter run after that dot (so "a@b.co1"
//     matches "a@b.co", and "a@b.co.x1" also matches "a@b.co").
//   - a failed '@' can be skipped outright: a shorter local part ending at
//     the same '@' faces the same domain, and a match using a later '@'
//     cannot start at or before this one because the local-part class
//     excludes '@'.
// Each '@' scans only its own local/domain runs, which are disjoint from
// the next '@'s, so the pass is linear.
//
// The file is read and written as latin1: every character the patterns name
// is ASCII, latin1 maps bytes 1:1 to code points, and bytes >= 0x80 are
// non-word, non-class characters either way, so matches land on exactly the
// same bytes as decoding UTF-8 would give, and the output is byte-identical
// (the rules explicitly allow working on the bytes). This also avoids the
// UTF-8 decode/encode of a mostly-ASCII megabyte string.
// CommonJS require, not an ESM import: with no package.json the .ts entry
// runs as CommonJS, and skipping the ESM loader saves a few ms of the CPU
// this bounty is scored on.
const { readFileSync, writeFileSync, readdirSync } = require('node:fs');

const LOCAL = new Uint8Array(256);
const DOMAIN = new Uint8Array(256);
const LETTER = new Uint8Array(256);
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789._%+-')
  LOCAL[c.charCodeAt(0)] = 1;
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789.-')
  DOMAIN[c.charCodeAt(0)] = 1;
for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz')
  LETTER[c.charCodeAt(0)] = 1;

function redactEmails(t) {
  let out = '';
  const n = t.length;
  let resume = 0; // regex search position: end of the previous match
  let copied = 0; // output has been emitted up to here
  for (;;) {
    const at = t.indexOf('@', resume);
    if (at < 0) break;
    let s = at;
    while (s > resume && LOCAL[t.charCodeAt(s - 1)]) s--;
    if (s === at) { resume = at + 1; continue; }
    let e = at + 1;
    while (e < n && DOMAIN[t.charCodeAt(e)]) e++;
    let end = -1;
    for (let d = e - 1; d > at + 1; d--) {
      if (t.charCodeAt(d) !== 46) continue; // '.'
      let j = d + 1;
      while (j < e && LETTER[t.charCodeAt(j)]) j++;
      if (j - d > 2) { end = j; break; } // at least two TLD letters
    }
    if (end < 0) { resume = at + 1; continue; }
    out += t.slice(copied, s) + '[EMAIL]';
    copied = end;
    resume = end;
  }
  return copied === 0 ? t : out + t.slice(copied);
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
const text = readFileSync(inDir + '/' + name, 'latin1');
const out = redactEmails(text.replace(/(?:[sp]k|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]'))
  .replace(/\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g, '[CARD]');
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out, 'latin1');
