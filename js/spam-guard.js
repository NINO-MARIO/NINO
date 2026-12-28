(function (root) {
  'use strict';

  var GAMBLING = [
    '\u0e40\u0e04\u0e23\u0e14\u0e34\u0e15\u0e1f\u0e23\u0e35', 'เว็บพนัน', 'พนันออนไลน์', 'คาสิโน', 'บาคาร่า', 'สล็อต', 'แทงบอลออนไลน์',
    'เดิมพันกีฬา', 'แทงหวย', 'หวยออนไลน์', 'แทงบอล', 'casino', 'gambling',
    'sportsbook', 'betting', 'slot machine', 'free bets', 'online betting'
  ];
  var PROMO = [
    'รับ\u0e40\u0e04\u0e23\u0e14\u0e34\u0e15\u0e1f\u0e23\u0e35', '\u0e40\u0e04\u0e23\u0e14\u0e34\u0e15\u0e1f\u0e23\u0e35ทันที', '\u0e40\u0e04\u0e23\u0e14\u0e34\u0e15\u0e1f\u0e23\u0e35', 'โบนัสฝากแรก', 'โบนัสสมาชิกใหม่', 'ฝากแรก', 'ฝากถอน',
    'รับโบนัส', 'โบนัสฟรี', 'free credit', 'no deposit bonus', 'welcome bonus',
    'deposit bonus', 'claim bonus', 'win big', 'guaranteed win'
  ];
  var CTA = [
    'สมัครเลย', 'คลิกเลย', 'คลิกที่นี่', 'ฝากเงิน', 'เปิดบัญชี', 'รับสิทธิ์', 'เข้าร่วมตอนนี้',
    'สมัครสมาชิก', 'เล่นเลย', 'register now', 'sign up', 'join now', 'click here', 'deposit now',
    'play now', 'claim now'
  ];
  var AFFILIATE = [
    'affiliate', 'พันธมิตร', 'referral', 'ref_code', 'subid', 'clickid', 'partner_id',
    'utm_affiliate', 'aff_id', 'tracking link'
  ];
  var URGENCY = ['ด่วน', 'วันนี้เท่านั้น', 'จำนวนจำกัด', 'ห้ามพลาด', 'เหลือเวลา', 'limited time', 'act now', 'exclusive offer'];
  var SPONSORED = ['sponsored', 'promoted result', 'advertisement', 'advertorial', 'โฆษณา', 'สนับสนุนโดย'];
  var EDUCATIONAL = [
    'ป้องกันการพนัน', 'ปัญหาการพนัน', 'เลิกพนัน', 'ผลกระทบจากการพนัน', 'การติดพนัน',
    'บำบัด', 'สายด่วน', 'กฎหมายการพนัน', 'โทษของการพนัน', 'ข่าวการพนัน', 'วิจัยการพนัน',
    'งานวิจัย', 'การศึกษา', 'ป้องกัน', 'การป้องกัน', 'นโยบายสาธารณะ', 'สุขภาพจิต',
    'gambling prevention', 'problem gambling', 'gambling addiction', 'treatment',
    'recovery', 'public health', 'research', 'academic study', 'legal analysis',
    'law enforcement', 'regulation', 'news report', 'harm reduction'
  ];
  var REDIRECT_HOSTS = ['bit.ly', 'tinyurl.com', 't.co', 'shorturl.at'];

  function text(value) {
    return String(value == null ? '' : value).normalize('NFKC')
      .replace(/[\u200B-\u200F\uFEFF]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function containsAny(haystack, terms) {
    return terms.some(function (term) { return haystack.indexOf(text(term)) >= 0; });
  }
  function affiliateUrl(value) {
    try {
      var u = new URL(String(value));
      var keys = Array.from(u.searchParams.keys()).map(function (x) { return x.toLowerCase(); });
      return keys.some(function (key) {
        return /^(?:aff|affid|aff_id|ref|refid|ref_id|referral|ref_code|subid|clickid|partner_id|utm_affiliate|campaign_id)$/.test(key);
      }) || REDIRECT_HOSTS.indexOf(u.hostname.toLowerCase()) >= 0 ||
        /\/(?:go|out|redirect|track|click)\//i.test(u.pathname);
    } catch (_) { return false; }
  }

  function classify(item, query) {
    if (!item || typeof item !== 'object') return { category: 'unknown', score: 0, families: [] };
    var title = text(item.title), body = text(item.text), url = text(item.url);
    var content = title + ' ' + body + ' ' + url;
    var gambling = containsAny(content, GAMBLING);
    var promo = containsAny(content, PROMO);
    var cta = containsAny(content, CTA);
    var affiliate = containsAny(content, AFFILIATE) || affiliateUrl(item.url || '');
    var urgency = containsAny(content, URGENCY);
    var sponsored = containsAny(content, SPONSORED);
    var educational = containsAny(content, EDUCATIONAL);
    var families = [];
    var score = 0;
    if (gambling) { families.push('gambling'); score += containsAny(content, ['คาสิโน', 'บาคาร่า', 'สล็อต', 'เว็บพนัน', 'พนันออนไลน์', 'แทงบอลออนไลน์', 'แทงบอล', 'แทงหวย', 'หวยออนไลน์']) ? 3 : 2; }
    if (promo) { families.push('promotion'); score += 2; }
    if (cta) { families.push('call_to_action'); score += 2; }
    if (affiliate) { families.push('affiliate_or_redirect'); score += 2; }
    if (urgency) { families.push('urgency'); score += 1; }
    if (sponsored) { families.push('sponsored_content'); score += 1; }

    // Educational, legal, news and harm-prevention material is not advertising.
    // Keep it unless independent commercial signals establish a real promotional funnel.
    if (educational && !(gambling && (affiliate || (promo && cta)))) {
      return { category: 'clean', score: 0, families: [], educational_context: true, quarantine: false };
    }

    var familyCount = families.length;
    var quarantine = familyCount >= 2 && score >= 5;
    var category = 'clean';
    if (quarantine && gambling && (promo || cta || affiliate)) category = 'gambling_promotion';
    else if (quarantine && score >= 7) category = 'high_confidence_spam';
    else if (quarantine) category = 'suspected_spam';
    else if (familyCount || score) category = 'low_confidence_spam';

    return {
      category: category,
      score: score,
      families: families,
      educational_context: educational,
      quarantine: quarantine,
    };
  }

  function filter(items, query) {
    var kept = [], quarantined = [], counts = {
      checked: 0, kept: 0, quarantined: 0, gambling_promotion: 0, high_confidence_spam: 0, suspected_spam: 0
    };
    (Array.isArray(items) ? items : []).forEach(function (item) {
      counts.checked += 1;
      var result = classify(item, query);
      if (result.quarantine) {
        quarantined.push({ source: String(item && item.src || '').slice(0, 60), category: result.category, score: result.score, families: result.families });
        counts.quarantined += 1;
        if (result.category === 'gambling_promotion') counts.gambling_promotion += 1;
        if (result.category === 'high_confidence_spam') counts.high_confidence_spam += 1;
        if (result.category === 'suspected_spam') counts.suspected_spam += 1;
      } else {
        kept.push(item);
        counts.kept += 1;
      }
    });
    return { items: kept, quarantined: quarantined, counts: counts };
  }

  root.ninoSpamGuard = Object.freeze({ classify: classify, filter: filter });
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ninoSpamGuard;
})(typeof window !== 'undefined' ? window : globalThis);
