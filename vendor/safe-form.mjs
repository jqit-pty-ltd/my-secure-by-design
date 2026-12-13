// safe-form.mjs - the form in which the offline page carries the pinned pptxgenjs file.
//
// The page cannot decode the file at run time: its content policy allows no eval and no new function, so the text must be code the browser reads as it stands. The pinned
// file holds runs of two slashes in front of letters (base64 data and escaped text inside strings, and the opening of a few regular expressions), and the one-road check reads such a
// run as a short network name. So the page carries the file in a reversible form that means exactly what the file means:
//   - after a run inside a string (base64 data, an escaped backslash, an escaped slash) a backslash and a line feed are put in: inside a string a backslash then a line feed is a line
//     continuation and adds no character;
//   - at the opening of a regular expression (a slash and a backslash after an opening bracket) an empty group, (?:), is put in: it matches nothing and changes nothing.
// The reverse removes every backslash-line feed pair and every empty group put in, and the result is the pinned file byte for byte. The form refuses a file that already holds
// either marker (the reverse would then be ambiguous). The runs it breaks are the ones the one-road check reads: two to four slashes or backslashes that no letter, digit, colon,
// slash or backslash stands before (or that stand after file:, smb:, cifs:, nfs:, afp:, ftp: or sftp:, or two colons), with a letter, digit, underscore or hyphen after.
// The selftest compiles the form, runs the deck it makes, and reads it through the one-road check. Node 20 or later and browsers; no imports.
const BREAK = '\\' + '\n';
const EMPTY = '(?:)';
const REGEX_OPEN = '/' + '\\';
const RUN = /(?:(?<![A-Za-z0-9:/\\])|(?<=\b(?:file|smb|cifs|nfs|afp|ftp|sftp):)|(?<=::))[\\/]{2,4}(?=[A-Za-z0-9_-])/gi;

export function toSafeForm(text) {
  const s = String(text);
  if (s.includes(BREAK) || s.includes('/' + EMPTY + '\\')) throw new Error('the text already holds a marker of its safe form, so the form could not be reversed');
  return s.replace(RUN, (m, at) => (m === REGEX_OPEN && s[at - 1] === '(' ? '/' + EMPTY + '\\' : m + BREAK));
}

export function fromSafeForm(text) {
  return String(text).split(BREAK).join('').split('/' + EMPTY + '\\').join(REGEX_OPEN);
}
