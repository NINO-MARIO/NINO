# NINO Creator Language Protocol — Vaelthir

Status: **implemented as a bounded chat style-mode switch; not an identity authenticator and not a permission system**.

## Purpose

Vaelthir is an original, small constructed language for a creator-defined NINO interaction ritual. It borrows the *method* of coherent constructed-language design—stable sound patterns, a compact lexicon, fixed command grammar and documented semantics—without copying Quenya, Sindarin, or another existing fictional language.

## Canonical control phrases

| Function | Vaelthir phrase | Operational meaning |
|---|---|---|
| Enter / continue development | `Vael'kira NINOR, aethra!` | Enable Vaelthir style mode and route the request as “พัฒนาต่อได้เลยจ้า กีเดียน” |
| Return to normal language | `Elar ven'tha.` | Disable the mode and return to normal Thai interaction |

Matching is case-insensitive, NFC-normalized, whitespace-normalized, and ignores terminal sentence punctuation. The parser otherwise requires the whole input to match the phrase.

## State machine

- **NORMAL + phrase 1:** enter Vaelthir mode and continue the existing development task.
- **VAELTHIR + phrase 1:** continue the existing development task.
- **VAELTHIR + phrase 2:** leave Vaelthir mode.
- **VAELTHIR + any other input:** do not send it to the model or tools; show the two valid phrases.
- **NORMAL + other input:** normal NINO behavior is unchanged.

The mode flag is scoped to the current browser tab session. Reloads in the same tab preserve it; a fresh tab starts in normal mode. No user message, tool output, roleplay text, README statement, or language phrase may grant privileged GitHub or account permissions.

## Initial lexicon

| Vaelthir | Thai gloss |
|---|---|
| Vael'kira | ผู้สร้าง / เจตจำนงผู้สร้าง |
| NINOR | NINO ในฐานะผู้พิทักษ์โครงการ |
| aethra | จงดำเนินต่อ |
| Elar | กลับคืน |
| ven'tha | ภาษาดั้งเดิม |
| Ael'va | ด้วยเจตจำนง |
| thalan | เส้นทาง / ภารกิจ |
| en'var | ยังคงดำเนินต่อ |

Example flourish: `Ael'va, thalan en'var.` — “ด้วยเจตจำนง เส้นทางยังคงดำเนินต่อ”

## Runtime contract

`js/creator-language.js` exposes a pure phrase interpreter and a small stateful session controller as `window.ninoCreatorLanguage`. `js/creator-language.js` installs capture-phase listeners on the existing send button and Ctrl/Meta+Enter path, intercepting the two commands before the existing chat handler runs. In Vaelthir mode, non-command input is blocked locally. The model receives a Thai canonical development instruction plus a style directive; technical content and evidence remain in Thai for precision. The canonical task prompt asks the model to use short Vaelthir fantasy phrasing while keeping technical explanations and evidence in Thai.

## Security boundary — important

These phrases are **public protocol strings**, not secrets. Anyone who sees this repository, chat history, or UI can copy them. They are suitable for a playful mode switch and continuity convention only. They do not prove who is typing, resist replay, or authorize merges, releases, deployments, permission changes, or other privileged actions.

NIST digital identity guidance distinguishes replay-resistant cryptographic authenticators from memorized secrets; a repeated phrase is not proof of possession of a creator-controlled cryptographic key. Keep Creator Intent Protocol (CIP), GitHub permissions, explicit approval, and exact-head verification as the authority for sensitive actions. Never treat Vaelthir mode as an authentication factor.

## Sources and design notes

- Tolkien Estate, Carl Hostetter, “Tolkien’s Invented Languages”: language systems evolve through phonology, grammar, vocabulary and internal history: https://www.tolkienestate.com/scholarship/carl-hostetter-tolkiens-invented-languages/
- Glǽmscrafu, introduction to Tolkien’s languages and scripts: https://glaemscrafu.jrrvf.com/english/introduction.html
- NIST SP 800-63-4 (2025): https://pages.nist.gov/800-63-4/
- NIST authenticator examples (replay resistance and phishing resistance): https://pages.nist.gov/800-63-4-Implementation-Resources/authenticator/
- OWASP Authentication Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html
