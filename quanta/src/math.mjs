/** Turns the plain-text formulas in content/ into HTML: real superscripts and subscripts, and italic variables. */
const sup = new Map([...'⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁽⁾ⁿⁱᴺᴸᴿᵃᵇᵏᵗˡˢʳˣ'].map((c, i) => [c, [...'0123456789+−()niNLRabktlsrx'][i]]));
const sub = new Map([...'₀₁₂₃₄₅₆₇₈₉₊₋ₐₑₓₖₗₘₙₚₛᵢᵣᵥⱼ'].map((c, i) => [c, [...'0123456789+−aexklmnpsirvj'][i]]));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const upright = new Set('ln or to if in of is at SI CP SP CI eV cm nm Hz km pF mA mV MB FD BE HW FW AP GP EM FT EC SR JK NA Im Re'.split(' '));
const products = new Set('mgh mvr nRT PRT nRl kTV mgl ikx ikr wCv ikz iEt ipx kTR mkT qBr qJm NkT NZe GMm PdV SdT TdS VdP dDt Mgh hkl ijk imn qqq udd uud mvL BLv mgR BIL'.split(' '));

/** Dots, hats and bars over a letter, placed by the style sheet because no font has all the pairs. */
const accents = { '\u0302': 'o-hat', '\u0304': 'o-bar', '\u0307': 'o-dot', '\u0308': 'o-ddot' };
function letters(s, before = '') {
  const t = s.normalize('NFD');
  if (/[\u0302\u0304\u0307\u0308]/.test(t) && !/[éèö]/.test(s)) {
    return t.split(/(.[\u0302\u0304\u0307\u0308])/u).map((part, i) => {
      if (i % 2 === 0) return plainLetters(part, i ? '' : before);
      const [c, mark] = [...part];
      return `<span class="over ${accents[mark]}${/[A-Zθlhkbdt]/.test(c) ? ' tall' : ''}">${/[A-Za-z]/.test(c) ? `<i>${c}</i>` : esc(c)}</span>`;
    }).join('');
  }
  return plainLetters(s, before);
}
function plainLetters(s, before = '') {
  return s.replace(/[A-Za-zℓ]+|[&<>]/g, (w, i) => {
    if (/[&<>]/.test(w)) return esc(w);
    if (w === 'eV' && /^\/[khħ]/.test(s.slice(i + 2))) return '<i>eV</i>'; // e times V, not the unit
    const prev = i ? s[i - 1] : before;
    if (products.has(w) || (w.length <= 2 && !upright.has(w) && prev !== '¤')) return `<i>${w}</i>`;
    return w;
  });
}

/** One formula, or one run of mathematics inside a sentence. */
export function math(s) {
  let out = '';
  let plain = '';
  let lastSup = false;
  const flush = () => { if (plain) { out += letters(plain, lastSup ? '¤' : ''); lastSup = false; } plain = ''; };
  const chars = [...s];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const script = (map, tag) => { let run = ''; while (map.has(chars[i])) run += map.get(chars[i++]); i--; const first = !out && !plain; flush(); out += `<${tag}>${letters(run)}</${tag}>`; lastSup = tag === 'sup' && (first || /[\s(,]$|→ ?$/.test(out.replace(/<sup>[^<]*<\/sup>$/, ''))); };
    if (sup.has(c)) script(sup, 'sup');
    else if (sub.has(c)) script(sub, 'sub');
    else if ((c === '^' || c === '_') && chars[i + 1]) {
      const tag = c === '^' ? 'sup' : 'sub';
      let inner = '';
      if (chars[i + 1] === '{') { let depth = 1; i += 2; for (; depth; i++) { if (chars[i] === '{') depth++; if (chars[i] === '}' && !--depth) break; inner += chars[i]; } } else { const m = /^(∞|[A-Za-zα-ωεθ0-9]+)/u.exec(chars.slice(i + 1).join('')); if (!m) { plain += c; continue; } inner = m[0]; i += [...inner].length; }
      flush();
      out += `<${tag}>${math(inner)}</${tag}>`;
    } else plain += c;
  }
  flush();
  return out.replace(/ ; /g, '<span class="or">;</span> ');
}

const strong = /[\u0302\u0304\u0307\u0308ẋẏẑŷȳṗĤ=∝≤≥√∫∮∑Σ∂∇⟨⟩≈≠≪≫⊕⊗⊥∥∞±_^{}ħα-ωΔΓΛΦΨΩ∪∩Å′̂̄⁰¹²³⁴-⁹⁺⁻ⁿ₀-₉ₐ-ₜᵢᵣᵥⱼ×−·]/u;
const joined = /^[½A-Za-z0-9()[\]|+/=.]*[+=/(][½A-Za-z0-9()[\]|+/=.]*[%,;:]*$/;
/** A function such as f(x), or a product that is always maths. */
const named = /^[(]?([A-Za-z]{1,2}\([A-Za-z0-9ε, ]{1,5}\)|(sin|cos|tan|exp)\([^ ]+\)(\/[a-z])?|½?kT(\/[A-Zε])?|ka|np|mg|mgR|mvL|vB|nR|RC|LC|ωt|d[UHFGSVPTQEtxrkp])[.,;:)]*$/;
const op = /^[=≈<>→∝+−×·≤≥≪≫⊥:;…∪∩⇔⇒↔]+$/;
/** A sentence: only its mathematics is set as mathematics. Write $…$ round maths it would miss. */
export function prose(s) {
  return s.split('$').map((part, i) => (i % 2 ? `<span class="m${part.length < 24 ? ' k' : ''}">${math(part)}</span>` : sentence(part))).join('');
}
function sentence(s) {
  if (!s) return '';
  const t = s.split(' ');
  const isMath = t.map((w) => named.test(w) || (joined.test(w) && !/[A-Za-z]{3}/.test(w) && /[+=/]/.test(w) && /[A-Za-z]/.test(w) && !/^(C|I|m|km|N)\/[a-z]+\W*$/.test(w)) || strong.test(w) && !/^[A-Za-z]{3,}[–-]/.test(w) && !/^[−+]?[\d.,]+%?[.,;)]?$/.test(w));
  t.forEach((w, i) => { if (op.test(w) && !/^[:;…]$/.test(w)) { isMath[i] = true; for (const j of [i - 1, i + 1]) if (t[j] && /^[(|]?[A-Za-z0-9|.()/,]{1,7}[.,;:)]*$/.test(t[j]) && !/[a-z]{4,}|^(and|or|be|is|to|of|in|by|for|at|as|if|the|are|has|so)\b/.test(t[j])) isMath[j] = true; } if (/^[(]?(?!A$|I$)[B-Zb-z][,.;:)]{0,3}$/.test(w)) isMath[i] = true; });
  let out = '';
  for (let i = 0; i < t.length; i++) {
    if (!isMath[i]) { out += (i ? ' ' : '') + esc(t[i]); continue; }
    let j = i; while (isMath[j + 1]) j++;
    const run = t.slice(i, j + 1).join(' ');
    const tail = /[.,;:]$/.exec(run)?.[0] ?? '';
    const body = tail ? run.slice(0, -1) : run;
    out += `${i ? ' ' : ''}<span class="m${body.length < 24 ? ' k' : ''}">${math(body)}</span>${tail}`;
    i = j;
  }
  return out;
}
