use std::collections::HashMap;
#[cfg(target_arch = "wasm32")]
use js_sys::{Array, Object, Reflect, Uint32Array};
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

const MAX_WORD_UTF16: usize = 30;
const MAX_FREQUENCY: f64 = 9_007_199_254_740_991.0;
const UNKNOWN_COST: f64 = 12.0;

#[derive(Clone, Debug, PartialEq, Eq)]
struct Token { word: String, known: bool }
#[derive(Clone, Copy)]
struct Back { from: usize, known: bool }
#[derive(Default)]
struct TrieNode {
    children: HashMap<char, usize>,
    frequency: Option<f64>,
}
#[derive(Default)]
struct CoreLexicon {
    frequencies: HashMap<String, f64>,
    nodes: Vec<TrieNode>,
    total: f64,
    max_len_utf16: usize,
}
impl CoreLexicon {
    fn add(&mut self, raw: &str, weight: f64) -> bool {
        let word = raw.trim();
        let word_len = word.encode_utf16().count();
        if word.is_empty() || word_len > MAX_WORD_UTF16 { return false; }
        let amount = if weight.is_finite() && weight > 0.0 {
            weight.min(MAX_FREQUENCY)
        } else {
            1.0
        };
        let previous = self.frequencies.get(word).copied().unwrap_or(0.0);
        let next = previous + amount;
        self.frequencies.insert(word.to_owned(), next);
        self.total += amount;
        self.max_len_utf16 = self.max_len_utf16.max(word_len);

        if self.nodes.is_empty() { self.nodes.push(TrieNode::default()); }
        let mut node = 0usize;
        for character in word.chars() {
            let child = if let Some(index) = self.nodes[node].children.get(&character) {
                *index
            } else {
                let index = self.nodes.len();
                self.nodes.push(TrieNode::default());
                self.nodes[node].children.insert(character, index);
                index
            };
            node = child;
        }
        self.nodes[node].frequency = Some(next);
        previous == 0.0
    }

    fn segment_chunk(&self, input: &str, ends: &[u32]) -> Vec<Token> {
        let chars: Vec<char> = input.chars().collect();
        let count = chars.len();
        if count == 0 { return Vec::new(); }

        let mut byte_offsets = Vec::with_capacity(count + 1);
        byte_offsets.push(0usize);
        for character in &chars {
            let next = byte_offsets.last().copied().unwrap_or(0) + character.len_utf8();
            byte_offsets.push(next);
        }

        let mut best = vec![f64::INFINITY; count + 1];
        let mut back: Vec<Option<Back>> = vec![None; count + 1];
        best[0] = 0.0;
        let log_total = self.total.ln();

        for start in 0..count {
            if !best[start].is_finite() { continue; }
            let mut node = 0usize;
            for length in 1..=self.max_len_utf16.min(count - start) {
                let character = chars[start + length - 1];
                let Some(next_node) = self.nodes.get(node)
                    .and_then(|entry| entry.children.get(&character)).copied()
                else { break; };
                node = next_node;
                let end = start + length;
                if ends.get(end - 1).copied().unwrap_or(end as u32) as usize != end {
                    continue;
                }
                if let Some(frequency) = self.nodes[node].frequency {
                    let cost = best[start] + (log_total - frequency.ln());
                    if cost < best[end] {
                        best[end] = cost;
                        back[end] = Some(Back { from: start, known: true });
                    }
                }
            }

            let end = ends.get(start).copied().unwrap_or((start + 1) as u32) as usize;
            if end > start && end <= count {
                let unknown = best[start] + UNKNOWN_COST;
                if unknown < best[end] {
                    best[end] = unknown;
                    back[end] = Some(Back { from: start, known: false });
                }
            }
        }

        let mut tokens = Vec::new();
        let mut position = count;
        while position > 0 {
            let Some(item) = back[position] else { break; };
            let from = item.from;
            let word = input[byte_offsets[from]..byte_offsets[position]].to_owned();
            tokens.push(Token { word, known: item.known });
            position = from;
        }
        tokens.reverse();
        merge_unknown(tokens)
    }
}
fn merge_unknown(pieces: Vec<Token>) -> Vec<Token> {
    let mut merged: Vec<Token> = Vec::with_capacity(pieces.len());
    for piece in pieces {
        if !piece.known && merged.last().is_some_and(|last| !last.known) {
            if let Some(last) = merged.last_mut() { last.word.push_str(&piece.word); }
        } else { merged.push(piece); }
    }
    merged
}
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
pub struct RustLexicon { core: CoreLexicon }
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen]
impl RustLexicon {
    #[wasm_bindgen(constructor)]
    pub fn new() -> RustLexicon { RustLexicon { core: CoreLexicon::default() } }
    pub fn add(&mut self, word: &str, weight: f64) -> bool { self.core.add(word, weight) }
    pub fn has(&self, word: &str) -> bool { self.core.frequencies.contains_key(word) }
    pub fn segment_chunk(&self, input: &str, ends: Uint32Array) -> Array {
        let output = Array::new();
        for token in self.core.segment_chunk(input, &ends.to_vec()) {
            let item = Object::new();
            let _ = Reflect::set(&item, &JsValue::from_str("w"), &JsValue::from_str(&token.word));
            let _ = Reflect::set(&item, &JsValue::from_str("known"), &JsValue::from_bool(token.known));
            output.push(&item);
        }
        output
    }
}
#[cfg(test)]
mod tests {
    use super::{CoreLexicon, Token, MAX_FREQUENCY};
    fn words(items: Vec<Token>) -> Vec<(String, bool)> { items.into_iter().map(|t| (t.word,t.known)).collect() }
    fn boundaries(input: &str) -> Vec<u32> { (1..=input.chars().count()).map(|x|x as u32).collect() }

    #[test]
    fn known_words() {
        let mut lex=CoreLexicon::default();
        for w in ["ฉัน","ชอบ","กิน","ข้าว"] { lex.add(w,1.0); }
        let text="ฉันชอบกินข้าว";
        assert_eq!(words(lex.segment_chunk(text,&boundaries(text))), vec![("ฉัน".into(),true),("ชอบ".into(),true),("กิน".into(),true),("ข้าว".into(),true)]);
    }
    #[test]
    fn adjacent_unknowns_merge() {
        let lex=CoreLexicon::default(); let text="กระต่ายปักกิ่ง";
        assert_eq!(words(lex.segment_chunk(text,&boundaries(text))),vec![("กระต่ายปักกิ่ง".into(),false)]);
    }
    #[test]
    fn dictionary_frequency_is_preserved() {
        let mut lex=CoreLexicon::default();
        lex.add("ก",1000.0);lex.add("่า",1000.0);lex.add("ก่า",1.0);
        assert_eq!(words(lex.segment_chunk("ก่า",&[2,2,3])),vec![("ก่า".into(),true)]);
    }
    #[test]
    fn supplied_unicode_boundaries_are_honored() {
        let mut lex=CoreLexicon::default();
        lex.add("ก",1000.0);lex.add("่้",1000.0);lex.add("ก่้",1.0);
        assert_eq!(words(lex.segment_chunk("ก่้",&[3,3,3])),vec![("ก่้".into(),true)]);
    }
    #[test]
    fn preserves_round_trip() {
        let lex=CoreLexicon::default();
        for text in ["เก่ง","กำ","ภาษาไทย,","NINOรุ่น2","เอกสารไทย123ABC!","a𠮷b"] {
            let result=lex.segment_chunk(text,&boundaries(text));
            let joined:String=result.iter().map(|t|t.word.as_str()).collect();
            assert_eq!(joined,text);
        }
    }
    #[test]
    fn rejects_empty_and_oversized_words() {
        let mut lex=CoreLexicon::default();
        assert!(!lex.add("  ",1.0));assert!(!lex.add("ก".repeat(31).as_str(),1.0));
        assert!(lex.add("ไทย",1.0));assert!(lex.frequencies.contains_key("ไทย"));
    }
    #[test]
    fn invalid_frequency_weights_are_normalized_without_poisoning_scores() {
        let mut lex = CoreLexicon::default();
        for (word, weight) in [
            ("zero", 0.0),
            ("negative", -2.0),
            ("nan", f64::NAN),
            ("positive-infinity", f64::INFINITY),
            ("negative-infinity", f64::NEG_INFINITY),
        ] {
            assert!(lex.add(word, weight));
            assert_eq!(lex.frequencies.get(word), Some(&1.0));
        }
        assert!(lex.add("oversized", f64::MAX));
        assert_eq!(lex.frequencies.get("oversized"), Some(&MAX_FREQUENCY));
        assert!(lex.add("valid", 3.0));
        assert_eq!(lex.frequencies.get("valid"), Some(&3.0));
        assert!(lex.total.is_finite());
        assert!(lex.total > 0.0);
        let text = "ทดสอบระบบ";
        assert!(lex.add(text, MAX_FREQUENCY));
        let result = words(lex.segment_chunk(text, &boundaries(text)));
        assert_eq!(result, vec![(text.into(), true)]);
    }

    #[test]
    fn trie_reuses_prefixes_and_updates_frequency() {
        let mut lex=CoreLexicon::default();
        assert!(lex.add("ภาษา",1.0));
        assert!(lex.add("ภาษาไทย",1.0));
        assert!(!lex.add("ภาษา",3.0));
        assert_eq!(lex.nodes[4].frequency,Some(4.0));
    }
}
