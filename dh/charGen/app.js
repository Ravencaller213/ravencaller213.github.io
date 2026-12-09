/* Daggerheart character generator. Static, no build step.
   Data lives in /dh/charGen/data/*.json. The character object carries copied rules text,
   so a saved character prints the same even if data files change. */
(function () {
  'use strict';
  const BASE = 'charGen/data/';
  const LS_KEY = 'dhCharGen.v1';
  const CLASS_FILES = ['witch'];
  const SETTING_FILES = ['andaluria'];
  const DOMAIN_FILES = ['dread', 'sage'];
  const D = { core: null, classes: {}, settings: {}, domains: {} };
  let C = null; // current character

  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';
  const fmt = n => (n > 0 ? '+' + n : String(n));
  const getJSON = async f => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };

  /* ---------------- derived ---------------- */
  const tierOf = l => l <= 1 ? 1 : l <= 4 ? 2 : l <= 7 ? 3 : 4;
  const spell = c => +(c.traits[c.spellcastTrait] || 0);
  function derived(c) {
    const sp = spell(c), a = c.armor || {}, base = a.base || [0, 0];
    const bonus = a.thresholdBonus === 'spellcast' ? sp : 0;
    const extra = +(c.thresholdExtra || 0);
    const major = base[0] + c.level + bonus + extra, severe = base[1] + c.level + bonus + extra;
    const score = Math.min(12, (+a.score || 0) + (+(c.secondary && c.secondary.armorBonus) || 0));
    return { sp, major, severe, score, tier: tierOf(c.level), traitName: cap(c.spellcastTrait) };
  }

  /* ---------------- small renderers ---------------- */
  function pips(n, total, cls = '', on = 0) {
    let h = '<div class="pips">';
    for (let i = 0; i < total; i++) h += `<span class="pip ${cls} ${i < on ? 'on' : ''} ${i >= n ? 'dash' : ''}"></span>`;
    return h + '</div>';
  }
  function box(cls = '') { return `<span class="pip ${cls}"></span>`; }
  function rich(t) {
    const lines = String(t || '').split('\n'); let out = '', ul = false;
    for (const l of lines) {
      const li = /^\s*[-•]\s+(.*)/.exec(l);
      if (li) { if (!ul) { out += '<ul>'; ul = true; } out += '<li>' + inl(li[1]) + '</li>'; }
      else { if (ul) { out += '</ul>'; ul = false; } if (l.trim()) out += '<p>' + inl(l) + '</p>'; }
    }
    return out + (ul ? '</ul>' : '');
  }
  const inl = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  function feat(f, extra = '') {
    return `<div class="feat"><p><b class="nm2">${esc(f.name)}${f.level ? ' &middot; level ' + f.level : ''}.</b> ${inl(f.text)} ${extra}</p></div>`;
  }
  function tokenRow(label) { return `<div class="rowline"><span class="lab" style="width:auto">${label}</span><div class="pips">${box('round').repeat(6)}</div></div>`; }

  /* ---------------- sheet ---------------- */
  const SKILLS = {}; // filled from core
  function header(c, d, kick, title, sub, withMeta) {
    const meta = withMeta ? `<div class="meta">
      <div><b>Pronouns</b>${esc(c.pronouns)}</div>
      <div><b>Heritage</b>${esc(c.ancestry)} &middot; ${esc(c.community)}${c.communityDetail ? ' (' + esc(c.communityDetail) + ')' : ''}</div>
      <div><b>Subclass</b>${esc(c.subclassName)}</div>
      <div><b>Spellcast trait</b>${d.traitName} (${fmt(d.sp)})</div>
      <div class="lvl"><b>LEVEL</b><span>${c.level}</span></div></div>` : '';
    return `<div class="stripe"></div><div class="hdr"><div><div class="kick">${kick}</div><div class="nm">${title}</div><div class="hl">${sub}</div></div>${meta}</div>`;
  }
  function footer(c, n) {
    const lab = c.footerLabel ? ' &middot; ' + esc(c.footerLabel) : '';
    return `<div class="foot"><span>${esc(c.name)}${lab} &middot; Unofficial fan-made sheet for personal use</span><span>Page ${n} of 4 &middot; Daggerheart &copy; Darrington Press</span></div>`;
  }

  function page1(c, d) {
    const traits = D.core.traits.map(t => {
      const sc = t.id === c.spellcastTrait;
      return `<div class="trait ${sc ? 'sc' : ''}"><div class="tn">${t.name.toUpperCase()}</div><div class="tv">${fmt(+c.traits[t.id] || 0)}</div><div class="sk">${t.skills.join('<br>')}</div>${sc ? '<div class="tn" style="margin-top:2px">SPELLCAST</div>' : ''}</div>`;
    }).join('');
    const hopeStars = '<div class="pips">' + [...Array(6)].map((_, i) => `<span class="pip star">${i < c.hope ? '&#9733;' : '&#9734;'}</span>`).join('') + '</div>';
    const hexMax = d.sp, hexN = Math.max(hexMax, 0);
    const hex = `<div class="rowline"><span class="lab" style="width:auto">Currently hexed</span><div class="pips">${[...Array(6)].map((_, i) => box('round' + (i >= hexN ? ' dash' : ''))).join('')}</div></div>`;
    const sub = (c.subclassFeatures || []).map(f => feat(f) + (f.tokens ? `<div class="rowline"><span class="lab" style="width:auto">Tokens</span><div class="pips">${box('round').repeat(6)}</div></div>` : '')).join('');
    const cls = (c.classFeatures || []).filter(f => f.kind !== 'hope').map(f => {
      let h = feat(f, f.used ? '<span class="lab">&nbsp;used</span> ' + box() : '');
      if (f.tracker === 'hex') h += hex;
      if (f.table) h += `<table class="tbl">${f.table.map(r => `<tr><td>${esc(r[0])}</td><td>${inl(r[1])}</td></tr>`).join('')}</table>`;
      return h;
    }).join('');
    const charm = (c.classFeatures || []).find(f => f.kind === 'hope');
    const exps = (c.experiences || []).map(e => `<div class="exp"><span><b>${esc(e.name)}</b>${e.short ? ' <em>&middot; ' + esc(e.short) + '</em>' : ''}</span><span class="m">${fmt(+e.mod || 0)}</span></div>`).join('');
    const a = c.armor || {}, p = c.primary || {}, s = c.secondary || {};
    const wp = (lab, w) => `<div class="wp"><div class="wh">${lab}</div><div class="wb"><div class="wr"><div><i>Name</i><span>${esc(w.name)}</span></div><div><i>Trait &amp; range</i><span>${esc(w.trait)} &middot; ${esc(w.range)}</span></div><div><i>Damage dice &amp; type</i><span>${esc(w.damage)}</span></div></div><p style="margin-top:4px"><b class="lab">Feature</b> ${inl(w.feature || '')}</p></div></div>`;
    const heritage = [...(c.heritageFeatures || []), ...(c.communityFeatures || [])].map(f => feat(f, f.used ? '<span class="lab">used</span> ' + box() : '')).join('');
    const invW = [1, 2].map(() => `<div class="wp"><div class="wh">Inventory weapon &nbsp;&nbsp; &#9633; Primary &nbsp; &#9633; Secondary</div><div class="wb"><div class="wr"><div><i>Name</i>&nbsp;</div><div><i>Trait &amp; range</i></div><div><i>Damage dice &amp; type</i></div></div><p style="margin-top:4px"><b class="lab">Feature</b></p></div></div>`).join('');
    const goldLab = c.goldMode === 'handfuls' ? 'HANDFULS' : (c.goldUnit || 'GP');
    const sess = (c.communityFeatures || []).some(f => f.sessionBox) ? `<div class="rowline"><span class="lab" style="width:auto">${esc((c.communityFeatures.find(f => f.sessionBox) || {}).name || '')} used this session</span>${box()}</div>` : '';
    return `<section class="sheet">${header(c, d, `${esc(c.className.toUpperCase())} &middot; ${c.domains.map(x => esc(x.toUpperCase())).join(' &amp; ')}`, esc(c.name), esc(c.headline || ''), true)}
    <div class="body"><div class="tr6">${traits}</div>
    <div class="two" style="grid-template-columns:1.02fr .98fr">
     <div>
      <div class="ev"><div class="box fill"><div class="lab">Evasion</div><div class="big">${c.evasion}</div></div><div class="box fill"><div class="lab">Armor score</div><div class="big">${d.score}</div>${pips(d.score, Math.max(6, d.score))}</div></div>
      <div class="box"><h2>Damage &amp; health</h2>
        <div class="thr"><div><div class="lab">Minor</div><div class="v">&lt;${d.major}</div><div class="s">Mark 1 HP</div></div><div><div class="lab">Major</div><div class="v">${d.major}</div><div class="s">Mark 2 HP</div></div><div><div class="lab">Severe</div><div class="v">${d.severe}</div><div class="s">Mark 3 HP</div></div></div>
        <p class="note-s">${esc(a.name)} ${a.base ? a.base[0] + ' / ' + a.base[1] : ''} + Level ${c.level}${a.thresholdBonus === 'spellcast' ? ' + ' + (a.feature || '').split(':')[0] + ' ' + d.sp + ' (' + d.traitName + ')' : ''}${+c.thresholdExtra ? ' + ' + c.thresholdExtra : ''} = ${d.major} / ${d.severe}</p>
        <div class="rowline"><span class="lab">HP</span>${pips(c.hpSlots, 12)}</div>
        <div class="rowline"><span class="lab">Stress</span>${pips(c.stressSlots, 12)}</div>
        <p class="note-s" style="margin-top:3px">Mark an Armor Slot to drop a hit one tier (one slot per hit).</p>
        <div class="rowline"><span class="lab">Hope</span>${hopeStars}</div>
        <p class="note-s">Spend a Hope to use an Experience or help an ally.</p>
        ${charm ? feat(charm) : ''}
      </div>
      <div class="box"><h2>Experience</h2>${exps}</div>
      <div class="box fill"><div class="rowline" style="justify-content:space-between"><span class="lab" style="width:auto">Gold &middot; ${goldLab}</span><span class="big" style="font-size:18px">${esc(c.gold)}</span></div>${c.goldNote ? `<p class="note-s">${esc(c.goldNote)}</p>` : ''}</div>
      <div class="box"><h2>Class feature</h2>${cls}<h2 style="margin-top:6px">${esc(c.subclassName)} &middot; Subclass</h2>${sub}</div>
     </div>
     <div>
      <div class="box" style="padding-bottom:4px"><h2>Active weapons</h2><p class="note-s" style="margin-top:-3px">Action roll: 2d12 + trait &nbsp;&middot;&nbsp; Proficiency ${c.proficiency}</p>${wp('Primary', p)}${wp('Secondary', s)}
        <div class="wp"><div class="wh">Active armor</div><div class="wb"><div class="wr"><div><i>Name</i><span>${esc(a.name)}</span></div><div><i>Base thresholds</i><span>${a.base ? a.base[0] + ' / ' + a.base[1] : ''}</span></div><div><i>Base score</i><span>${a.score}</span></div></div><p style="margin-top:4px"><b class="lab">Feature</b> ${inl(a.feature || '')}</p></div></div></div>
      <div class="box"><h2>Heritage &middot; ${esc(c.ancestry)}${c.communityFeatures && c.communityFeatures.length ? ' &amp; ' + esc(c.community) : ''}</h2>${heritage}${sess}</div>
      <div class="box"><h2>Inventory</h2><ul class="pl">${(c.inventory || []).map(i => `<li>${inl(i)}</li>`).join('')}</ul></div>
      ${invW}
     </div></div></div>${footer(c, 1)}</section>`;
  }

  function dcard(k) {
    const rc = k.recall == null || k.recall === '' ? '&ndash;' : k.recall;
    return `<div class="dc ${k.loadout ? '' : 'out'}"><div class="t"><div class="lv">${k.level}</div><div><div class="cn">${esc(k.name)}</div><div class="ct">${esc(k.domain)} &middot; ${esc((k.type || '').replace(/\/.*/, ''))}</div></div><div class="rc">RECALL<b>${rc}</b></div></div>
     <div class="tx">${rich(k.effect)}</div><div class="ld">${box()} ${k.loadout ? 'IN LOADOUT' : 'VAULT'}</div></div>`;
  }
  function page2(c, d) {
    const cards = (c.domainCards || []).slice(0, 9);
    const later = (c.laterUnlocks || []).map(f => `<div class="feat"><p><b class="nm2">${esc(f.name)} &middot; level ${f.level}</b><br>${inl(f.text)}</p></div>`).join('');
    const qr = [['Spellcast Roll', `2d12 ${fmt(d.sp)}`], [`Hex cap`, `${d.traitName.slice(0, 3).toUpperCase()} (${d.sp})`], ['Commune dice', `${d.traitName.slice(0, 3).toUpperCase()} d6 (${d.sp}d6)`], ['Damage thresholds', `${d.major} / ${d.severe}`], ['Armor Slots', d.score], ['Evasion · HP · Stress · Hope', `${c.evasion} · ${c.hpSlots} · ${c.stressSlots} · ${c.hope}`]];
    const bk = c.backup ? `<h2>${esc(c.backup.title)} &middot; backup</h2>${(c.backup.features || []).map(f => feat(f)).join('')}<p class="note-s">${esc(c.backup.note || '')}</p>` : '';
    const ex = (c.experiences || []).map(e => `<div class="sec"><h3>${esc(e.name)} ${fmt(+e.mod || 0)}</h3><p>${inl(e.note || '')}</p></div>`).join('');
    const arm = (c.armory || []).map(r => `<tr><td>${esc(r.item)}${r.slot ? `<small>${esc(r.slot)}</small>` : ''}</td><td>${inl(r.stats)}</td><td class="note-s">${inl(r.note || '')}</td></tr>`).join('');
    return `<section class="sheet">${header(c, d, 'THE CRAFT', 'Spells, reference numbers and the armory', esc(c.name) + ' &middot; ' + esc(c.headline || ''), false)}
     <div class="body"><h2>Domain cards &middot; ${c.domains.map(esc).join(' &amp; ')}</h2><div class="cards">${cards.map(dcard).join('')}</div>
     <p class="note-s" style="margin:5px 0 8px">Ticked = in your loadout (five active cards max). Unticked = vaulted or not taken yet. Swap free at the start of a rest; otherwise mark Stress equal to Recall.${c.cardNote ? ' &middot; ' + esc(c.cardNote) : ''}</p>
     ${later ? `<div class="box"><h2>${esc(c.subclassName)} &middot; later unlocks</h2><div class="three">${later}</div></div>` : ''}
     <div class="three" style="grid-template-columns:1fr 1fr 1fr">
       <div class="box"><h2>Spellcast quick reference</h2><div class="kv">${qr.map(r => `<span>${r[0]}</span><span>${r[1]}</span>`).join('')}</div><p class="note-s" style="margin-top:5px">${esc(c.quickRefNote || '')}</p></div>
       <div class="box">${bk}</div>
       <div class="box"><h2>Experiences</h2>${ex}<p class="note-s">Spend a Hope to add an Experience to a relevant roll.</p></div>
     </div>
     <div class="box"><h2>Armory &middot; swap-ins</h2><table class="tbl armory">${arm}</table><p class="note-s">${esc(c.armoryNote || '')}</p></div>
     </div>${footer(c, 2)}</section>`;
  }

  function page3(c, d) {
    const desc = (c.description || []).map(r => `<p><b>${esc(r[0])}:</b> ${inl(r[1])}</p>`).join('');
    const bg = (c.background || []).map(b => `<div class="sec"><h3>${esc(b[0])}</h3>${rich(b[1])}</div>`).join('');
    const q = arr => (arr || []).map(x => `<div class="q">${inl(x)}</div>`).join('');
    return `<section class="sheet">${header(c, d, 'THE STORY', 'Where ' + esc(c.name) + ' came from and what she carries'.replace('she carries', 'they carry').replace(/^/, ''), 'Background &middot; appearance &middot; connections &middot; table rules', false)}
     <div class="body"><div class="two" style="grid-template-columns:1.1fr .9fr">
      <div><div class="box fill tight"><p>${inl(c.summary || '')}</p></div>
       <div class="box"><h2>Background</h2>${bg}</div>
       ${(c.threads || []).length ? `<div class="box fill"><h2>Threads for the GM</h2><ul class="pl">${c.threads.map(t => `<li>${inl(t)}</li>`).join('')}</ul></div>` : ''}</div>
      <div><div class="box tight"><h2>Description</h2>${desc}</div>
       <div class="box"><h2>Connections</h2>${q(c.connections)}</div>
       <div class="box"><h2>Still to write</h2>${q(c.stillToWrite)}</div>
       <div class="box fill"><h2>Table rules that touch ${esc(c.name)}</h2><ul class="pl">${(c.tableRules || []).map(t => `<li>${inl(t)}</li>`).join('')}</ul></div></div>
     </div></div>${footer(c, 3)}</section>`;
  }

  function page4(c, d) {
    const cols = D.core.advancement.map(t => `<div class="col"><h3>${esc(t.title)}</h3><div class="sub">${esc(t.subtitle)}</div>${t.options.map(o => `<div class="opt"><div class="pips">${box().repeat(o.boxes)}</div><div>${esc(o.label)}</div></div>`).join('')}</div>`).join('');
    return `<section class="sheet">${header(c, d, 'ADVANCEMENT', 'Levels 2 to 10', 'Tiers &middot; notes', false)}
     <div class="body"><div class="adv">${cols}</div><p class="note-s" style="margin:8px 0">${esc(D.core.advancementNote)}</p>
     <div class="box"><h2>Notes</h2><div class="lines" style="min-height:${c.notes ? 120 : 470}px">${c.notes ? `<div style="padding:6px;white-space:pre-wrap">${esc(c.notes)}</div>` : ''}</div></div>
     </div>${footer(c, 4)}</section>`;
  }

  function renderSheet() {
    const d = derived(C);
    $('#sheets').innerHTML = [page1, page2, page3, page4].map(f => f(C, d)).join('');
    document.title = `${C.name || 'Character'} — Daggerheart sheet`;
    try { localStorage.setItem(LS_KEY, JSON.stringify(C)); } catch (e) { }
    fit();
  }
  function fit() {
    const pv = $('#preview'), w = pv.clientWidth - 36, s = Math.min(1, w / 816);
    const wrap = $('#sheets'); wrap.style.transform = s < 1 ? `scale(${s})` : '';
    wrap.style.width = '816px'; wrap.style.margin = '0 auto';
    wrap.style.height = s < 1 ? (wrap.scrollHeight * s) + 'px' : '';
  }

  /* ---------------- editor ---------------- */
  const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
  function setP(o, p, v) { const ks = p.split('.'); const l = ks.pop(); let t = o; for (const k of ks) { if (t[k] == null) t[k] = /^\d+$/.test(ks[ks.indexOf(k) + 1] || l) ? [] : {}; t = t[k]; } t[l] = v; }
  const CONV = {
    lines: { to: v => (v || []).join('\n'), from: s => s.split('\n').map(x => x.trim()).filter(Boolean) },
    kv: { to: v => (v || []).map(r => r[0] + ': ' + r[1]).join('\n'), from: s => s.split('\n').filter(x => x.trim()).map(x => { const i = x.indexOf(':'); return i < 0 ? ['', x.trim()] : [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }) },
    blocks: { to: v => (v || []).map(r => r[0] + '\n' + r[1]).join('\n\n'), from: s => s.split(/\n\s*\n/).filter(x => x.trim()).map(b => { const l = b.trim().split('\n'); return [l.shift().trim(), l.join('\n').trim()]; }) }
  };
  function field(label, path, o = {}) {
    const v = getP(C, path), conv = o.conv ? CONV[o.conv] : null;
    const val = conv ? conv.to(v) : (v == null ? '' : v);
    const at = `data-p="${path}"${o.conv ? ` data-conv="${o.conv}"` : ''}${o.type === 'number' ? ' data-num="1"' : ''}`;
    if (o.area) return `<label>${label}</label><textarea ${at} rows="${o.rows || 4}">${esc(val)}</textarea>`;
    if (o.options) return `<label>${label}</label><select ${at}>${o.options.map(x => `<option ${x === val ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
    return `<label>${label}</label><input ${at} type="${o.type || 'text'}" value="${esc(val)}">`;
  }
  const sec = (title, body, open) => `<details ${open ? 'open' : ''}><summary>${title}</summary><div class="body">${body}</div></details>`;

  function settingNotes() {
    const s = D.settings[C.settingId]; if (!s) return '';
    const bits = [];
    const cn = (s.communityNotes || {})[C.community], an = (s.ancestryNotes || {})[C.ancestry], kn = (s.classNotes || {})[C.className];
    if (cn) bits.push(`<b>${esc(C.community)}.</b> ${esc(cn.text)}<ul>${cn.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul>`);
    if (an) bits.push(`<b>${esc(C.ancestry)}.</b> ${esc(an)}`);
    if (kn) bits.push(`<b>${esc(C.className)}.</b> ${esc(kn.text)}<ul>${kn.questions.map(q => `<li>${esc(q)}</li>`).join('')}</ul>`);
    return bits.length ? `<div class="hint">${bits.join('<br><br>')}</div>` : '';
  }

  function buildEditor() {
    const core = D.core, cl = D.classes[C.classId], st = D.settings[C.settingId];
    const anc = core.ancestries.map(a => a.name), com = core.communities.map(a => a.name);
    const sc = cl ? cl.subclasses.map(s => s.name.replace(/ Witch$/, '')) : [C.subclassName];
    const html = [];
    html.push(`<h1>Character generator</h1><div class="sub">Daggerheart &middot; edits update the sheet live &middot; Print &rarr; Save as PDF</div>
     <div class="btns"><button class="primary" id="b-print">Print / Save as PDF</button><button id="b-save">Save JSON</button><button id="b-load">Load JSON</button><button id="b-sample">Load sample (Mirela)</button><button id="b-new">New Witch</button></div>
     <input type="file" id="f-load" accept=".json,application/json" style="display:none">`);
    html.push(sec('Setting &amp; rules', `
      <label>Campaign setting</label><select id="s-setting"><option value="">None (neutral)</option>${SETTING_FILES.filter(k => D.settings[k]).map(k => `<option value="${k}" ${k === C.settingId ? 'selected' : ''}>${esc(D.settings[k].name)}</option>`).join('')}</select>
      <div class="row c2">${field('Gold mode', 'goldMode', { options: ['flat', 'handfuls'] })}${field('Gold value', 'gold')}</div>
      ${field('Gold note', 'goldNote')}${field('Sheet footer label', 'footerLabel')}
      <div class="hint">Flat shows a plain total (house rule). Handfuls shows Daggerheart's handfuls/bags/chests as plain text. ${st ? esc(st.credit) : ''}</div>`, true));
    html.push(sec('Identity &amp; heritage', `
      <div class="row c2">${field('Name', 'name')}${field('Pronouns', 'pronouns')}</div>
      <div class="row c2">${field('Player', 'player')}${field('Level', 'level', { type: 'number' })}</div>
      ${field('Headline', 'headline')}
      <div class="row c2">${field('Ancestry', 'ancestry', { options: [...new Set([C.ancestry, ...anc])] })}${field('Community', 'community', { options: [...new Set([C.community, ...com])] })}</div>
      <div class="row c2">${field('Community detail', 'communityDetail')}<div><label>Subclass</label><select id="s-sub">${sc.map(x => `<option ${x === C.subclassName ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div></div>
      <div class="btns"><button id="b-heritage">Fill heritage features from data</button></div>
      ${settingNotes()}`, true));
    html.push(sec('Traits', `<div class="row c3">${core.traits.map(t => field(t.name, 'traits.' + t.id, { type: 'number' })).join('')}</div>
      <div class="hint">Starting array: +2, +1, +1, 0, 0, −1 in any order. Spellcast trait: ${field('', 'spellcastTrait', { options: core.traits.map(t => t.id) })}</div>`));
    html.push(sec('Stats', `<div class="row c3">${field('Evasion', 'evasion', { type: 'number' })}${field('HP slots', 'hpSlots', { type: 'number' })}${field('Stress slots', 'stressSlots', { type: 'number' })}${field('Hope', 'hope', { type: 'number' })}${field('Proficiency', 'proficiency', { type: 'number' })}${field('Threshold extra', 'thresholdExtra', { type: 'number' })}</div>`));
    const eq = st && st.equipment ? `<div class="btns"><select id="s-eq" style="width:auto;flex:1">${['primaryWeapons', 'secondaryWeapons', 'armor'].map(g => st.equipment[g].map((w, i) => `<option value="${g}:${i}">${esc(w.name)} (${g === 'armor' ? 'armor' : g === 'primaryWeapons' ? 'primary' : 'secondary'})</option>`).join('')).join('')}</select><button id="b-eq">Apply (tier ${tierOf(C.level)})</button></div>` : '';
    const w = (k, l) => `<div class="row c2">${field(l + ' name', k + '.name')}${field('Trait', k + '.trait')}${field('Range', k + '.range')}${field('Damage', k + '.damage')}</div>${field('Feature', k + '.feature', { area: 1, rows: 2 })}`;
    html.push(sec('Weapons &amp; armor', `${eq}${w('primary', 'Primary')}${w('secondary', 'Secondary')}${field('Secondary armor-score bonus', 'secondary.armorBonus', { type: 'number' })}
      <div class="row c2">${field('Armor name', 'armor.name')}${field('Base score', 'armor.score', { type: 'number' })}${field('Base major', 'armor.base.0', { type: 'number' })}${field('Base severe', 'armor.base.1', { type: 'number' })}</div>${field('Armor feature', 'armor.feature', { area: 1, rows: 2 })}
      ${field('Add Spellcast trait to thresholds?', 'armor.thresholdBonus', { options: ['', 'spellcast'] })}`));
    html.push(sec('Experiences', [0, 1].map(i => `<div class="row c2">${field('Experience ' + (i + 1), `experiences.${i}.name`)}${field('Modifier', `experiences.${i}.mod`, { type: 'number' })}</div>${field('Note', `experiences.${i}.note`, { area: 1, rows: 2 })}`).join('')));
    html.push(sec('Inventory', field('One item per line', 'inventory', { area: 1, rows: 7, conv: 'lines' })));
    html.push(sec('Domain cards', `<div class="hint">Loadout holds up to ${core.defaults.loadoutMax}. Page 2 prints the first 9 cards.</div><div id="cards"></div>
      <div class="btns"><select id="s-addcard" style="width:auto;flex:1"></select><button id="b-addcard">Add card</button><button id="b-custom">Add custom</button></div>`, true));
    html.push(sec('Story', `${field('Summary', 'summary', { area: 1, rows: 5 })}${field('Background (title line, then text; blank line between)', 'background', { area: 1, rows: 10, conv: 'blocks' })}${field('Description (Key: value per line)', 'description', { area: 1, rows: 8, conv: 'kv' })}${field('Threads for the GM', 'threads', { area: 1, rows: 4, conv: 'lines' })}${field('Connections', 'connections', { area: 1, rows: 4, conv: 'lines' })}${field('Still to write', 'stillToWrite', { area: 1, rows: 4, conv: 'lines' })}${field('Table rules', 'tableRules', { area: 1, rows: 5, conv: 'lines' })}${field('Notes (page 4)', 'notes', { area: 1, rows: 4 })}`));
    html.push(sec('Extras', `${field('Armory note', 'armoryNote', { area: 1, rows: 2 })}${field('Quick-reference note', 'quickRefNote', { area: 1, rows: 2 })}${field('Card note', 'cardNote')}`));
    $('#editor').innerHTML = html.join('');
    buildCards(); fillAddList();
  }

  function buildCards() {
    $('#cards').innerHTML = (C.domainCards || []).map((k, i) => `<div class="cardrow"><div class="top"><label style="margin:0;display:flex;gap:4px;align-items:center;text-transform:none"><input type="checkbox" data-p="domainCards.${i}.loadout" ${k.loadout ? 'checked' : ''}> loadout</label><b style="flex:1">${esc(k.name)}</b><button data-rm="${i}">Remove</button></div>
      <div class="row c3">${field('Name', `domainCards.${i}.name`)}${field('Domain', `domainCards.${i}.domain`)}${field('Level', `domainCards.${i}.level`, { type: 'number' })}${field('Type', `domainCards.${i}.type`)}${field('Recall', `domainCards.${i}.recall`, { type: 'number' })}</div>
      ${field('Effect', `domainCards.${i}.effect`, { area: 1, rows: 4 })}</div>`).join('');
  }
  function fillAddList() {
    const doms = C.domains.map(x => x.toLowerCase()), sel = $('#s-addcard'); if (!sel) return;
    sel.innerHTML = doms.map(dn => (D.domains[dn] ? D.domains[dn].cards.filter(c => c.level <= C.level + 1).map(c => `<option value="${dn}:${c.id}">${esc(c.domain)} L${c.level} — ${esc(c.name)}</option>`).join('') : '')).join('');
  }

  function wire() {
    const ed = $('#editor');
    const onChange = e => {
      const t = e.target, p = t.dataset.p; if (!p) return;
      let v = t.type === 'checkbox' ? t.checked : t.value;
      if (t.dataset.num) v = v === '' ? '' : +v;
      if (t.dataset.conv) v = CONV[t.dataset.conv].from(v);
      setP(C, p, v);
      if (p === 'level') { renderSheet(); fillAddList(); } else renderSheet();
    };
    ed.addEventListener('input', onChange); ed.addEventListener('change', onChange);
    ed.addEventListener('click', e => {
      const t = e.target;
      if (t.dataset.rm != null) { C.domainCards.splice(+t.dataset.rm, 1); buildCards(); renderSheet(); }
      switch (t.id) {
        case 'b-print': window.print(); break;
        case 'b-save': download(); break;
        case 'b-load': $('#f-load').click(); break;
        case 'b-sample': loadChar('characters/mirela.json'); break;
        case 'b-new': newWitch(); break;
        case 'b-addcard': addCard(); break;
        case 'b-custom': C.domainCards.push({ id: 'custom-' + Date.now(), name: 'New card', domain: C.domains[0], level: 1, type: 'Spell', recall: 1, effect: '', loadout: false }); buildCards(); renderSheet(); break;
        case 'b-eq': applyEq(); break;
        case 'b-heritage': fillHeritage(); break;
      }
    });
    ed.addEventListener('change', e => {
      if (e.target.id === 's-setting') { C.settingId = e.target.value; const s = D.settings[C.settingId]; C.footerLabel = s ? s.sheetFooter : ''; buildEditor(); renderSheet(); }
      if (e.target.id === 's-sub') applySubclass(e.target.value);
      if (e.target.id === 'f-load') readFile(e.target.files[0]);
      if (['ancestry', 'community'].includes(e.target.dataset.p)) { buildEditor(); }
    });
    $('#editor').addEventListener('change', e => { if (e.target.id === 'f-load') readFile(e.target.files[0]); });
    window.addEventListener('resize', fit);
  }

  /* ---------------- actions ---------------- */
  function addCard() {
    const v = $('#s-addcard').value; if (!v) return; const [dn, id] = v.split(':');
    const c = D.domains[dn].cards.find(x => x.id === id); if (!c) return;
    const n = JSON.parse(JSON.stringify(c)); delete n.source; n.effect = n.effect || ''; n.loadout = (C.domainCards.filter(k => k.loadout).length) < D.core.defaults.loadoutMax;
    C.domainCards.push(n); buildCards(); renderSheet();
  }
  function applyEq() {
    const st = D.settings[C.settingId]; if (!st) return; const [g, i] = $('#s-eq').value.split(':'); const w = st.equipment[g][+i], t = tierOf(C.level) - 1;
    if (g === 'armor') { C.armor = { name: w.name, base: w.thresholds[t], score: w.score[t], feature: w.feature, thresholdBonus: C.armor && C.armor.thresholdBonus === 'spellcast' ? '' : '' }; }
    else {
      const o = { name: w.name, trait: w.trait, range: w.range, damage: `${w.dice[t]} ${w.type === 'mag' ? 'magic' : 'physical'}`, feature: w.feature || 'None. ' + w.burden + '.' };
      if (g === 'primaryWeapons') C.primary = o; else C.secondary = Object.assign(o, /\+\d armor|Protective/i.test(o.feature) ? { armorBonus: 1 } : {});
    }
    buildEditor(); renderSheet();
  }
  function fillHeritage() {
    const a = D.core.ancestries.find(x => x.name === C.ancestry), m = D.core.communities.find(x => x.name === C.community);
    C.heritageFeatures = a && a.features ? JSON.parse(JSON.stringify(a.features)) : [];
    C.communityFeatures = m && m.features ? JSON.parse(JSON.stringify(m.features)) : [];
    buildEditor(); renderSheet();
  }
  function applySubclass(name) {
    const cl = D.classes[C.classId], s = cl.subclasses.find(x => x.name.replace(/ Witch$/, '') === name); if (!s) return;
    if (!confirm('Replace subclass features with the ' + name + ' defaults?')) { buildEditor(); return; }
    C.subclassId = s.id; C.subclassName = name; C.spellcastTrait = s.spellcastTrait; C.subclassFeatures = JSON.parse(JSON.stringify(s.foundation));
    C.laterUnlocks = JSON.parse(JSON.stringify([...(s.specialization || []), ...(s.mastery || [])]));
    buildEditor(); renderSheet();
  }
  function newWitch() {
    const cl = D.classes.witch, s = cl.subclasses[0], k = D.core.defaults;
    C = {
      schema: 1, name: 'New Character', pronouns: '', player: '', level: 1, headline: '', classId: 'witch', className: cl.name, subclassId: s.id, subclassName: s.name.replace(/ Witch$/, ''),
      domains: cl.domains.slice(), ancestry: 'Human', community: 'Wanderborne', communityDetail: '', spellcastTrait: s.spellcastTrait,
      traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, evasion: cl.startingStats.evasion, hpSlots: cl.startingStats.hp, stressSlots: k.stressStart, hope: k.hopeStart, proficiency: 1,
      primary: { name: '', trait: '', range: '', damage: '', feature: '' }, secondary: { name: '', trait: '', range: '', damage: '', feature: '' },
      armor: { name: '', base: [0, 0], score: 0, feature: '' }, experiences: [{ name: '', mod: 2, note: '' }, { name: '', mod: 2, note: '' }],
      heritageFeatures: [], communityFeatures: [], gold: '1', goldMode: k.goldMode, goldUnit: k.goldUnit, goldNote: '', inventory: k.startingInventory.slice(),
      classFeatures: JSON.parse(JSON.stringify(cl.classFeatures)), subclassFeatures: JSON.parse(JSON.stringify(s.foundation)), laterUnlocks: JSON.parse(JSON.stringify([...(s.specialization || []), ...(s.mastery || [])])),
      domainCards: [], settingId: '', footerLabel: '', description: [], summary: '', background: [], threads: [], connections: [], stillToWrite: [], tableRules: [], armory: [], notes: ''
    };
    fillHeritage(); buildEditor(); renderSheet();
  }
  async function loadChar(path) { C = await getJSON(path); buildEditor(); renderSheet(); }
  function readFile(f) { if (!f) return; const r = new FileReader(); r.onload = () => { try { C = JSON.parse(r.result); buildEditor(); renderSheet(); } catch (e) { alert('Could not read that file: ' + e.message); } }; r.readAsText(f); }
  function download() {
    const b = new Blob([JSON.stringify(C, null, 2)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = (C.name || 'character').toLowerCase().replace(/\W+/g, '-') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    try {
      D.core = await getJSON('core.json');
      await Promise.all([
        ...CLASS_FILES.map(async k => D.classes[k] = await getJSON('classes/' + k + '.json')),
        ...SETTING_FILES.map(async k => { try { D.settings[k] = await getJSON('settings/' + k + '.json'); } catch (e) { } }),
        ...DOMAIN_FILES.map(async k => { try { D.domains[k] = await getJSON('domains/' + k + '.json'); } catch (e) { } })
      ]);
    } catch (e) { $('#sheets').innerHTML = '<p style="color:#f88;padding:20px">Could not load rules data: ' + esc(e.message) + '. This page needs to be served over http(s).</p>'; return; }
    wire();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { }
    if (saved && saved.schema) { C = saved; buildEditor(); renderSheet(); }
    else await loadChar('characters/mirela.json');
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
