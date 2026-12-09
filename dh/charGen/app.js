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
  function feat(f, extra = '', d = '') {
    return `<div class="feat" data-d="${d}"><p><b class="nm2">${esc(f.name)}${f.level ? ' &middot; level ' + f.level : ''}.</b> ${inl(f.text)} ${extra}</p></div>`;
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
      return `<div class="trait ${sc ? 'sc' : ''}" data-d="tr:${t.id}"><div class="tn">${t.name.toUpperCase()}</div><div class="tv">${fmt(+c.traits[t.id] || 0)}</div><div class="sk">${t.skills.join('<br>')}</div>${sc ? '<div class="tn" style="margin-top:2px">SPELLCAST</div>' : ''}</div>`;
    }).join('');
    const hopeStars = '<div class="pips">' + [...Array(6)].map((_, i) => `<span class="pip star">${i < c.hope ? '&#9733;' : '&#9734;'}</span>`).join('') + '</div>';
    const hexMax = d.sp, hexN = Math.max(hexMax, 0);
    const hex = `<div class="rowline"><span class="lab" style="width:auto">Currently hexed</span><div class="pips">${[...Array(6)].map((_, i) => box('round' + (i >= hexN ? ' dash' : ''))).join('')}</div></div>`;
    const sub = (c.subclassFeatures || []).map((f, i) => feat(f, '', 'sf:' + i) + (f.tokens ? `<div class="rowline"><span class="lab" style="width:auto">Tokens</span><div class="pips">${box('round').repeat(6)}</div></div>` : '')).join('');
    const cls = (c.classFeatures || []).map((f, i) => [f, i]).filter(x => x[0].kind !== 'hope').map(([f, i]) => {
      let h = feat(f, f.used ? '<span class="lab">&nbsp;used</span> ' + box() : '', 'cf:' + i);
      if (f.tracker === 'hex') h += hex;
      if (f.table) h += `<table class="tbl">${f.table.map(r => `<tr><td>${esc(r[0])}</td><td>${inl(r[1])}</td></tr>`).join('')}</table>`;
      return h;
    }).join('');
    const charm = (c.classFeatures || []).find(f => f.kind === 'hope');
    const exps = (c.experiences || []).map((e, i) => `<div class="exp" data-d="ex:${i}"><span><b>${esc(e.name)}</b>${e.short ? ' <em>&middot; ' + esc(e.short) + '</em>' : ''}</span><span class="m">${fmt(+e.mod || 0)}</span></div>`).join('');
    const a = c.armor || {}, p = c.primary || {}, s = c.secondary || {};
    const wp = (lab, w, k) => `<div class="wp" data-d="w:${k}"><div class="wh">${lab}</div><div class="wb"><div class="wr"><div><i>Name</i><span>${esc(w.name)}</span></div><div><i>Trait &amp; range</i><span>${esc(w.trait)} &middot; ${esc(w.range)}</span></div><div><i>Damage dice &amp; type</i><span>${esc(w.damage)}</span></div></div><p style="margin-top:4px"><b class="lab">Feature</b> ${inl(w.feature || '')}</p></div></div>`;
    const heritage = [...(c.heritageFeatures || []), ...(c.communityFeatures || [])].map((f, i) => feat(f, f.used ? '<span class="lab">used</span> ' + box() : '', 'hf:' + i)).join('');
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
        ${charm ? feat(charm, '', 'cf:' + c.classFeatures.indexOf(charm)) : ''}
      </div>
      <div class="box"><h2>Experience</h2>${exps}</div>
      <div class="box fill"><div class="rowline" style="justify-content:space-between"><span class="lab" style="width:auto">Gold &middot; ${goldLab}</span><span class="big" style="font-size:18px">${esc(c.gold)}</span></div>${c.goldNote ? `<p class="note-s">${esc(c.goldNote)}</p>` : ''}</div>
      <div class="box"><h2>Class feature</h2>${cls}<h2 style="margin-top:6px">${esc(c.subclassName)} &middot; Subclass</h2>${sub}</div>
     </div>
     <div>
      <div class="box" style="padding-bottom:4px"><h2>Active weapons</h2><p class="note-s" style="margin-top:-3px">Action roll: 2d12 + trait &nbsp;&middot;&nbsp; Proficiency ${c.proficiency}</p>${wp('Primary', p, 'primary')}${wp('Secondary', s, 'secondary')}
        <div class="wp" data-d="armor"><div class="wh">Active armor</div><div class="wb"><div class="wr"><div><i>Name</i><span>${esc(a.name)}</span></div><div><i>Base thresholds</i><span>${a.base ? a.base[0] + ' / ' + a.base[1] : ''}</span></div><div><i>Base score</i><span>${a.score}</span></div></div><p style="margin-top:4px"><b class="lab">Feature</b> ${inl(a.feature || '')}</p></div></div></div>
      <div class="box"><h2>Heritage &middot; ${esc(c.ancestry)}${c.communityFeatures && c.communityFeatures.length ? ' &amp; ' + esc(c.community) : ''}</h2>${heritage}${sess}</div>
      <div class="box"><h2>Inventory</h2><ul class="pl">${(c.inventory || []).map((i, n) => `<li data-d="inv:${n}">${inl(i)}</li>`).join('')}</ul></div>
      ${invW}
     </div></div></div>${footer(c, 1)}</section>`;
  }

  function dcard(k, idx) {
    const rc = k.recall == null || k.recall === '' ? '&ndash;' : k.recall;
    return `<div class="dc ${k.loadout ? '' : 'out'}" style="--dc:${dcColor(k.domain)}" data-d="card:${idx}"><div class="t"><div class="lv">${k.level}</div><div><div class="cn">${esc(k.name)}</div><div class="ct">${esc(k.domain)} &middot; ${esc((k.type || '').replace(/\/.*/, ''))}</div></div><div class="rc">RECALL<b>${rc}</b></div></div>
     <div class="tx">${rich(k.effect)}</div><div class="ld">${box()} ${k.loadout ? 'IN LOADOUT' : 'VAULT'}</div></div>`;
  }
  function page2(c, d) {
    const cards = (c.domainCards || []).map((k, i) => ({ k, i })).sort((a, b) => (b.k.loadout ? 1 : 0) - (a.k.loadout ? 1 : 0)).slice(0, 9);
    const later = (c.laterUnlocks || []).map((f, i) => `<div class="feat" data-d="lu:${i}"><p><b class="nm2">${esc(f.name)} &middot; level ${f.level}</b><br>${inl(f.text)}</p></div>`).join('');
    const qr = [['Spellcast Roll', `2d12 ${fmt(d.sp)}`], [`Hex cap`, `${d.traitName.slice(0, 3).toUpperCase()} (${d.sp})`], ['Commune dice', `${d.traitName.slice(0, 3).toUpperCase()} d6 (${d.sp}d6)`], ['Damage thresholds', `${d.major} / ${d.severe}`], ['Armor Slots', d.score], ['Evasion · HP · Stress · Hope', `${c.evasion} · ${c.hpSlots} · ${c.stressSlots} · ${c.hope}`]];
    const bk = c.backup ? `<h2>${esc(c.backup.title)} &middot; backup</h2>${(c.backup.features || []).map(f => feat(f)).join('')}<p class="note-s">${esc(c.backup.note || '')}</p>` : '';
    const ex = (c.experiences || []).map(e => `<div class="sec"><h3>${esc(e.name)} ${fmt(+e.mod || 0)}</h3><p>${inl(e.note || '')}</p></div>`).join('');
    const arm = (c.armory || []).map(r => `<tr><td>${esc(r.item)}${r.slot ? `<small>${esc(r.slot)}</small>` : ''}</td><td>${inl(r.stats)}</td><td class="note-s">${inl(r.note || '')}</td></tr>`).join('');
    return `<section class="sheet">${header(c, d, 'THE CRAFT', 'Spells, reference numbers and the armory', esc(c.name) + ' &middot; ' + esc(c.headline || ''), false)}
     <div class="body"><h2>Domain cards &middot; ${c.domains.map(esc).join(' &amp; ')}</h2><div class="cards">${cards.map(x => dcard(x.k, x.i)).join('')}</div>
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
    const qa = g => (c.qa || []).filter(x => x.group === g);
    const qh = arr => arr.map(x => `<div class="q"><b>${inl(x.q)}</b>${x.a ? '<br>' + inl(x.a).replace(/\n/g, '<br>') : ''}</div>`).join('');
    const desc = (c.description || []).filter(r => r[1]).map(r => `<p><b>${esc(r[0])}:</b> ${inl(r[1])}</p>`).join('');
    const bg = (c.background || []).map(b => `<div class="sec"><h3>${esc(b[0])}</h3>${rich(b[1])}</div>`).join('');
    const others = (c.qa || []).filter(x => !['Background', 'Connections', 'Still to write'].includes(x.group));
    return `<section class="sheet">${header(c, d, 'THE STORY', 'Where ' + esc(c.name) + ' came from', 'Background &middot; appearance &middot; connections &middot; table rules', false)}
     <div class="body"><div class="two" style="grid-template-columns:1.1fr .9fr">
      <div>${c.summary ? `<div class="box fill tight"><p>${inl(c.summary)}</p></div>` : ''}
       <div class="box"><h2>Background</h2>${bg}${qh(qa('Background'))}</div>
       ${(c.threads || []).length ? `<div class="box fill"><h2>Threads for the GM</h2><ul class="pl">${c.threads.map(t => `<li>${inl(t)}</li>`).join('')}</ul></div>` : ''}</div>
      <div><div class="box tight"><h2>Description</h2>${desc}</div>
       <div class="box"><h2>Connections</h2>${qh(qa('Connections'))}</div>
       ${qa('Still to write').length ? `<div class="box"><h2>Still to write</h2>${qh(qa('Still to write'))}</div>` : ''}
       ${others.length ? `<div class="box"><h2>More questions</h2>${qh(others)}</div>` : ''}
       ${(c.tableRules || []).length ? `<div class="box fill"><h2>Table rules that touch ${esc(c.name)}</h2><ul class="pl">${c.tableRules.map(t => `<li>${inl(t)}</li>`).join('')}</ul></div>` : ''}</div>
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
    const el = $('#sheets'), host = $('#center'); if (!el || UI.tab !== 'sheet') { if (el) { el.style.transform = ''; el.style.height = ''; } return; }
    const s = Math.min(1, (host.clientWidth - 28) / 816);
    el.style.width = '816px'; el.style.transformOrigin = 'top left'; el.style.transform = s < 1 ? `scale(${s})` : ''; el.style.height = '';
    el.style.height = s < 1 ? (el.scrollHeight * s) + 'px' : '';
    el.style.marginLeft = s < 1 ? '14px' : 'auto'; el.style.marginRight = s < 1 ? '' : 'auto';
  }

  /* ---------------- state & helpers ---------------- */
  const UI = { tab: 'sheet', detail: null, domSort: 'class', domClass: null, domOff: {}, domQ: '', domMax: 10, shopCat: 'weapons', shopQ: '', shopSel: new Set() };
  const TABS = [['settings', 'Settings'], ['sheet', 'Character Sheet'], ['domains', 'Domains'], ['equipment', 'Equipment'], ['background', 'Background'], ['description', 'Description']];
  const getP = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
  function setP(o, p, v) { const ks = p.split('.'); const l = ks.pop(); let t = o; ks.forEach((k, n) => { if (t[k] == null) t[k] = /^\d+$/.test(ks[n + 1] || l) ? [] : {}; t = t[k]; }); t[l] = v; }
  function field(label, path, o = {}) {
    const v = getP(C, path), val = v == null ? '' : v;
    const at = `data-p="${path}"${o.type === 'number' ? ' data-num="1"' : ''}`;
    const lab = label ? `<label>${label}</label>` : '';
    if (o.area) return `${lab}<textarea ${at} rows="${o.rows || 4}">${esc(val)}</textarea>`;
    if (o.options) return `${lab}<select ${at}>${o.options.map(x => `<option ${x === val ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
    return `${lab}<input ${at} type="${o.type || 'text'}" value="${esc(val)}">`;
  }
  const toast = m => { const t = $('#toast'); t.textContent = m; t.className = 'show'; clearTimeout(toast.h); toast.h = setTimeout(() => t.className = '', 2600); };
  const loadoutN = () => C.domainCards.filter(k => k.loadout).length;
  const maxLoad = () => D.core.defaults.loadoutMax;
  function normalize(c) {
    c.domainCards = c.domainCards || []; c.inventory = c.inventory || []; c.description = c.description || []; c.background = c.background || [];
    c.experiences = c.experiences || []; c.threads = c.threads || []; c.tableRules = c.tableRules || [];
    if (!c.qa) {
      c.qa = [];
      (c.connections || []).forEach(q => c.qa.push({ group: 'Connections', q, a: '' }));
      (c.stillToWrite || []).forEach(q => c.qa.push({ group: 'Still to write', q, a: '' }));
    }
    return c;
  }

  const DOM_COLORS = { arcana: '#8b5cf6', blade: '#d6453d', bone: '#b8a98a', codex: '#4f7fe0', grace: '#e0689a', midnight: '#5b5fc7', sage: '#4fa56a', splendor: '#e3b341', valor: '#e8803a', dread: '#a3223b' };
  const dcColor = d => DOM_COLORS[String(d || '').toLowerCase()] || '#d9a65a';
  function cardFace(c, foot, cls) {
    const types = String(c.type || '').split('/').map(x => x.trim()).filter(Boolean);
    const rc = c.recall == null || c.recall === '' ? '\u2013' : c.recall;
    return `<div class="gc ${cls || ''}" style="--dc:${dcColor(c.domain)}"><div class="gc-band"><span>${esc(c.domain)}</span><span class="gc-rc">Recall <b>${rc}</b></span></div>
      <div class="gc-head"><div class="gc-lv">${esc(c.level)}</div><div><h4>${esc(c.name)}</h4><div class="gc-types">${types.map(t => `<i>${esc(t)}</i>`).join('')}</div></div></div>
      <div class="gc-rule"><span>\u25c6</span></div><div class="gc-tx rich">${rich(c.effect) || '<p class="hint">No text yet.</p>'}</div>${foot ? `<div class="gc-foot">${foot}</div>` : ''}</div>`;
  }

  /* ---------------- ribbon / panes ---------------- */
  function renderRibbon() {
    $('#tabs').innerHTML = TABS.map(([k, l]) => `<button class="tab ${UI.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('');
  }
  function sideCard(k, i) {
    return `<div class="sc cc ${UI.detail && UI.detail.k === 'card' && UI.detail.i === i ? 'sel' : ''}" style="--dc:${dcColor(k.domain)}" data-d="card:${i}"><div><b>${esc(k.name)}</b><small>${esc(k.domain)} &middot; L${k.level} &middot; Recall ${k.recall == null || k.recall === '' ? '–' : k.recall}</small></div><button data-mv="${i}" title="${k.loadout ? 'Move to vault' : 'Move to loadout'}">${k.loadout ? 'Vault →' : '← Load'}</button></div>`;
  }
  function renderLeft() {
    if (UI.tab === 'equipment') {
      const p = C.primary || {}, s = C.secondary || {}, a = C.armor || {};
      const g = (lab, key, n, sub) => `<div class="sc" data-d="${key}"><div><small>${lab}</small><b>${esc(n || '—')}</b><small>${esc(sub || '')}</small></div></div>`;
      $('#left').innerHTML = `<h3>Current gear</h3>${g('Primary', 'w:primary', p.name, [p.trait, p.range, p.damage].filter(Boolean).join(' · '))}${g('Secondary', 'w:secondary', s.name, [s.trait, s.range, s.damage].filter(Boolean).join(' · '))}${g('Armor', 'armor', a.name, a.base ? a.base[0] + ' / ' + a.base[1] + ' · score ' + a.score : '')}<div class="hint">Click an item to view or edit it. Equipping from the shop sends the old item to inventory.</div>`;
      return;
    }
    const ks = C.domainCards.map((k, i) => [k, i]).filter(x => x[0].loadout);
    $('#left').innerHTML = `<h3>Loadout <span class="cnt ${ks.length > maxLoad() ? 'bad' : ''}">${ks.length}/${maxLoad()}</span></h3>${ks.map(x => sideCard(x[0], x[1])).join('') || '<div class="hint">No active cards.</div>'}<div class="hint">Swap free at the start of a rest; otherwise mark Stress equal to Recall.</div>`;
  }
  function renderRight() {
    $('#right').innerHTML = `<div id="detail"></div><div id="lists"></div>`;
    renderDetail(); renderLists();
  }
  function renderLists() {
    if (UI.tab === 'equipment') {
      $('#lists').innerHTML = `<h3>Inventory <span class="cnt">${C.inventory.length}</span></h3>${C.inventory.map((t, n) => `<div class="sc" data-d="inv:${n}"><div><b>${esc(String(t).split(' · ')[0])}</b></div><button data-rminv="${n}" title="Remove">×</button></div>`).join('') || '<div class="hint">Empty.</div>'}`;
      return;
    }
    const ks = C.domainCards.map((k, i) => [k, i]).filter(x => !x[0].loadout);
    $('#lists').innerHTML = `<h3>Vault <span class="cnt">${ks.length}</span></h3>${ks.map(x => sideCard(x[0], x[1])).join('') || '<div class="hint">No vaulted cards.</div>'}`;
  }
  function refreshSides() { renderLeft(); renderLists(); }

  /* ---------------- detail pane ---------------- */
  function featList(kind) {
    return kind === 'cf' ? ['classFeatures'] : kind === 'sf' ? ['subclassFeatures'] : kind === 'lu' ? ['laterUnlocks'] : null;
  }
  function detailHTML(dt) {
    const [k, rest] = dt.split(':'), i = +rest;
    const close = '<button class="x" data-close="1">Close</button>';
    const wf = key => `<div class="row c2">${field('Name', key + '.name')}${field('Trait', key + '.trait')}${field('Range', key + '.range')}${field('Damage', key + '.damage')}</div>${field('Feature', key + '.feature', { area: 1, rows: 3 })}`;
    switch (k) {
      case 'card': {
        const c = C.domainCards[i]; if (!c) return '';
        return `<div class="dh"><span class="meta">Domain card</span>${close}</div>${cardFace(c)}
         <div class="btns"><button data-mv="${i}">${c.loadout ? 'Move to vault' : 'Move to loadout'}</button><button data-rmcard="${i}">Remove card</button></div>
         <details><summary>Edit</summary><div class="body">${field('Name', `domainCards.${i}.name`)}<div class="row c2">${field('Domain', `domainCards.${i}.domain`)}${field('Level', `domainCards.${i}.level`, { type: 'number' })}${field('Type', `domainCards.${i}.type`)}${field('Recall', `domainCards.${i}.recall`, { type: 'number' })}</div>${field('Effect', `domainCards.${i}.effect`, { area: 1, rows: 7 })}</div></details>`;
      }
      case 'cf': case 'sf': case 'lu': {
        const key = featList(k)[0] + '.' + i, f = getP(C, key); if (!f) return '';
        return `<div class="dh"><h3>${esc(f.name)}</h3>${close}</div><div class="meta">${k === 'cf' ? 'Class feature' : k === 'sf' ? esc(C.subclassName) + ' · subclass' : esc(C.subclassName) + ' · later unlock' + (f.level ? ' (level ' + f.level + ')' : '')}</div><div class="rich">${rich(f.text)}${f.table ? '<ul>' + f.table.map(r => `<li><b>${esc(r[0])}</b> ${inl(r[1])}</li>`).join('') + '</ul>' : ''}</div>
         <details><summary>Edit</summary><div class="body">${field('Name', key + '.name')}${field('Text', key + '.text', { area: 1, rows: 6 })}</div></details>`;
      }
      case 'hf': {
        const all = [...(C.heritageFeatures || []), ...(C.communityFeatures || [])], f = all[i]; if (!f) return '';
        const key = i < (C.heritageFeatures || []).length ? `heritageFeatures.${i}` : `communityFeatures.${i - C.heritageFeatures.length}`;
        return `<div class="dh"><h3>${esc(f.name)}</h3>${close}</div><div class="meta">Heritage</div><div class="rich">${rich(f.text)}</div><details><summary>Edit</summary><div class="body">${field('Name', key + '.name')}${field('Text', key + '.text', { area: 1, rows: 4 })}</div></details>`;
      }
      case 'w': {
        const key = dt.split(':')[1], w = C[key]; if (!w) return '';
        return `<div class="dh"><h3>${esc(w.name || key)}</h3>${close}</div><div class="meta">${key === 'primary' ? 'Primary weapon' : 'Secondary weapon'}</div><div class="rich"><p>${esc([w.trait, w.range, w.damage].filter(Boolean).join(' · '))}</p>${rich(w.feature)}</div><details open><summary>Edit</summary><div class="body">${wf(key)}${key === 'secondary' ? field('Armor-score bonus', 'secondary.armorBonus', { type: 'number' }) : ''}</div></details>`;
      }
      case 'armor': {
        const a = C.armor || {};
        return `<div class="dh"><h3>${esc(a.name || 'Armor')}</h3>${close}</div><div class="meta">Armor &middot; base ${a.base ? a.base[0] + ' / ' + a.base[1] : ''} &middot; score ${a.score}</div><div class="rich">${rich(a.feature)}</div><details open><summary>Edit</summary><div class="body">${field('Name', 'armor.name')}<div class="row c3">${field('Base major', 'armor.base.0', { type: 'number' })}${field('Base severe', 'armor.base.1', { type: 'number' })}${field('Base score', 'armor.score', { type: 'number' })}</div>${field('Feature', 'armor.feature', { area: 1, rows: 3 })}${field('Adds Spellcast trait to thresholds?', 'armor.thresholdBonus', { options: ['', 'spellcast'] })}</div></details>`;
      }
      case 'ex': {
        const e = C.experiences[i]; if (!e) return '';
        return `<div class="dh"><h3>${esc(e.name)} ${fmt(+e.mod || 0)}</h3>${close}</div><div class="meta">Experience</div><div class="rich">${rich(e.note)}<p class="hint">Spend a Hope to add an Experience to a relevant roll.</p></div><details><summary>Edit</summary><div class="body">${field('Name', `experiences.${i}.name`)}${field('Modifier', `experiences.${i}.mod`, { type: 'number' })}${field('Note', `experiences.${i}.note`, { area: 1, rows: 3 })}</div></details>`;
      }
      case 'inv': {
        const t = C.inventory[i]; if (t == null) return '';
        return `<div class="dh"><h3>${esc(String(t).split(' · ')[0])}</h3>${close}</div><div class="rich">${inl(t)}</div><div class="btns"><button data-rminv="${i}">Remove</button></div><details><summary>Edit</summary><div class="body">${field('Text', 'inventory.' + i, { area: 1, rows: 3 })}</div></details>`;
      }
      case 'shop': {
        const [, cat, n] = dt.split(':'), x = shopEntries()[cat] && shopEntries()[cat][+n]; if (!x) return '';
        const stats = cat === 'weapons' ? `${esc(x.trait)} \u00b7 ${esc(x.range)} \u00b7 ${esc(x.damage)}` : cat === 'armor' ? `Base ${x.base[0]} / ${x.base[1]} \u00b7 score ${x.score}` : '';
        const eq = cat === 'weapons' ? `<button class="primary" data-shop="eq:weapons:${n}">Equip as ${x.slot}</button>` : cat === 'armor' ? `<button class="primary" data-shop="eq:armor:${n}">Equip</button>` : '';
        return `<div class="dh"><h3>${esc(x.name)}</h3>${close}</div><div class="meta">${cat === 'weapons' ? esc(x.slot) + ' weapon' : cat === 'armor' ? 'Armor' : 'Item'}${x.source ? ' \u00b7 ' + esc(x.source) : ''}</div><div class="rich"><p><b>${stats}</b></p>${rich(x.feature || x.text || '')}</div><div class="btns">${eq}<button data-shop="inv:${cat}:${n}">Add to inventory</button></div>`;
      }
      case 'tr': {
        const t = D.core.traits.find(x => x.id === rest); if (!t) return '';
        return `<div class="dh"><h3>${t.name} ${fmt(+C.traits[t.id] || 0)}</h3>${close}</div><div class="meta">Trait${t.id === C.spellcastTrait ? ' · Spellcast trait' : ''}</div><div class="rich"><p>${t.skills.join(', ')}</p></div><div class="body">${field('Modifier', 'traits.' + t.id, { type: 'number' })}</div>`;
      }
    }
    return '';
  }
  function renderDetail() {
    const el = $('#detail'); if (!el) return;
    const dt = UI.detail ? UI.detail.raw : null;
    el.innerHTML = dt ? `<div class="dbox">${detailHTML(dt)}</div>` : '<div class="hint" style="margin-bottom:10px">Click an item, ability or card on the sheet to see its details here.</div>';
  }
  function showDetail(raw) {
    const [k, r] = raw.split(':'); UI.detail = { raw, k, i: +r };
    renderDetail(); renderLeft(); renderLists(); document.querySelectorAll('.srow').forEach(r => r.classList.toggle('sel', r.dataset.d === raw)); if (narrow()) drawer('right');
  }

  /* ---------------- center views ---------------- */
  const sec = (title, body, open) => `<details ${open ? 'open' : ''}><summary>${title}</summary><div class="body">${body}</div></details>`;
  function settingNotes() {
    const s = D.settings[C.settingId]; if (!s) return '';
    const bits = [], cn = (s.communityNotes || {})[C.community], an = (s.ancestryNotes || {})[C.ancestry], kn = (s.classNotes || {})[C.className];
    if (cn) bits.push(`<b>${esc(C.community)}.</b> ${esc(cn.text)}`); if (an) bits.push(`<b>${esc(C.ancestry)}.</b> ${esc(an)}`); if (kn) bits.push(`<b>${esc(C.className)}.</b> ${esc(kn.text)}`);
    return bits.length ? `<div class="hint">${bits.join('<br><br>')}</div>` : '';
  }
  function viewSettings() {
    const core = D.core, cl = D.classes[C.classId], st = D.settings[C.settingId];
    const anc = [...new Set([C.ancestry, ...core.ancestries.map(a => a.name)])], com = [...new Set([C.community, ...core.communities.map(a => a.name)])];
    const sc = cl ? cl.subclasses.map(s => s.name.replace(/ Witch$/, '')) : [C.subclassName];
    return `<div class="view-in"><h2>Settings</h2><p class="hint">The mechanical information the game needs. Everything here feeds the sheet.</p>
    <div class="btns"><button id="b-sample">Load sample (Mirela)</button><button id="b-new">New Witch</button><button id="b-load">Load JSON</button><button id="b-save">Save JSON</button></div>
    <div class="grid2">
     <div class="panel"><h3>Campaign &amp; rules</h3>
      <label>Campaign setting</label><select id="s-setting"><option value="">None (neutral)</option>${SETTING_FILES.filter(k => D.settings[k]).map(k => `<option value="${k}" ${k === C.settingId ? 'selected' : ''}>${esc(D.settings[k].name)}</option>`).join('')}</select>
      <div class="row c2">${field('Gold mode', 'goldMode', { options: ['flat', 'handfuls'] })}${field('Gold value', 'gold')}</div>${field('Gold note', 'goldNote')}${field('Sheet footer label', 'footerLabel')}
      <div class="hint">Flat shows a plain total (house rule). ${st ? esc(st.credit) : ''}</div></div>
     <div class="panel"><h3>Identity</h3>
      <div class="row c2">${field('Name', 'name')}${field('Pronouns', 'pronouns')}${field('Player', 'player')}${field('Level', 'level', { type: 'number' })}</div>${field('Headline', 'headline')}</div>
     <div class="panel"><h3>Heritage, class &amp; subclass</h3>
      <div class="row c2">${field('Ancestry', 'ancestry', { options: anc })}${field('Community', 'community', { options: com })}${field('Community detail', 'communityDetail')}<div><label>Subclass</label><select id="s-sub">${sc.map(x => `<option ${x === C.subclassName ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div></div>
      <div class="row c2"><div><label>Class</label><select disabled><option>${esc(C.className)}</option></select></div>${field('Spellcast trait', 'spellcastTrait', { options: core.traits.map(t => t.id) })}</div>
      <div class="btns"><button id="b-heritage">Fill heritage features from data</button></div>${settingNotes()}</div>
     <div class="panel"><h3>Traits</h3><div class="row c3">${core.traits.map(t => field(t.name, 'traits.' + t.id, { type: 'number' })).join('')}</div><div class="hint">Starting array: +2, +1, +1, 0, 0, −1 in any order.</div></div>
     <div class="panel"><h3>Stats</h3><div class="row c3">${field('Evasion', 'evasion', { type: 'number' })}${field('HP slots', 'hpSlots', { type: 'number' })}${field('Stress slots', 'stressSlots', { type: 'number' })}${field('Hope', 'hope', { type: 'number' })}${field('Proficiency', 'proficiency', { type: 'number' })}${field('Threshold extra', 'thresholdExtra', { type: 'number' })}</div></div>
     <div class="panel"><h3>Experiences</h3>${[0, 1].map(i => `<div class="row c2">${field('Experience ' + (i + 1), `experiences.${i}.name`)}${field('Modifier', `experiences.${i}.mod`, { type: 'number' })}</div>${field('Note', `experiences.${i}.note`, { area: 1, rows: 2 })}`).join('')}</div>
    </div></div>`;
  }

  function viewDomains() {
    const all = Object.values(D.domains).flatMap(d => d.cards);
    const cd = D.core.classDomains, classes = Object.keys(cd), vc = UI.domClass || C.className, mine = (cd[vc] || []).map(x => x.toLowerCase());
    const domNames = [...new Set(Object.values(cd).flat())].sort(), have = new Set(Object.keys(D.domains));
    let list = all.filter(c => !UI.domOff[c.domain] && c.level <= UI.domMax && (!UI.domQ || (c.name + ' ' + c.effect + ' ' + c.type).toLowerCase().includes(UI.domQ)));
    if (UI.domSort === 'class') list.sort((a, b) => (mine.includes(b.domain.toLowerCase()) - mine.includes(a.domain.toLowerCase())) || a.domain.localeCompare(b.domain) || a.level - b.level || a.name.localeCompare(b.name));
    else if (UI.domSort === 'level') list.sort((a, b) => a.level - b.level || a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name));
    else list.sort((a, b) => a.domain.localeCompare(b.domain) || a.level - b.level);
    const owned = id => C.domainCards.findIndex(k => k.id === id);
    const tiles = list.map(c => {
      const o = owned(c.id), m = mine.includes(c.domain.toLowerCase());
      const foot = o >= 0 ? `<span class="own">${C.domainCards[o].loadout ? 'In loadout' : 'In vault'}</span><button data-mv="${o}">${C.domainCards[o].loadout ? 'To vault' : 'To loadout'}</button><button data-rmcard="${o}">Remove</button>` : `<button data-addcard="${c.id}:1">Add to loadout</button><button data-addcard="${c.id}:0">Add to vault</button>`;
      return cardFace(c, foot, (m ? 'mine ' : '') + (o >= 0 ? 'owned' : ''));
    }).join('');
    const miss = domNames.filter(n => !have.has(n.toLowerCase()));
    return `<div class="view-in"><h2>Domains</h2>
     <div class="panel"><div class="row c3"><div><label>Sort</label><select id="d-sort">${[['class', 'Class domains first'], ['all', 'By domain'], ['level', 'By level']].map(x => `<option value="${x[0]}" ${UI.domSort === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></div>
      <div><label>Treat as class</label><select id="d-class">${classes.map(c => `<option ${c === vc ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div><label>Max level</label><select id="d-max">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<option ${n === UI.domMax ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <label>Search</label><input id="d-q" value="${esc(UI.domQ)}" placeholder="name, text or type">
      <div class="chips">${[...have].sort().map(h => { const n = cap(h); return `<label class="chip"><input type="checkbox" data-doff="${n}" ${UI.domOff[n] ? '' : 'checked'}> ${n}${mine.includes(h) ? ' ★' : ''}</label>`; }).join('')}</div>
      <div class="hint">★ = a domain of ${vc}. Switch "Treat as class" to explore multiclass options. ${miss.length ? 'Not transcribed yet: ' + miss.join(', ') + '.' : ''}</div>
      <div class="btns"><button id="b-custom">Add custom card</button></div></div>
     <div class="cgrid">${tiles || '<div class="hint">No cards match.</div>'}</div></div>`;
  }

  function shopEntries() {
    const t = tierOf(C.level) - 1, st = D.settings[C.settingId], sh = D.core.shop, out = { weapons: [], armor: [], items: [] };
    sh.weapons.forEach(w => out.weapons.push(Object.assign({}, w)));
    sh.armor.forEach(a => out.armor.push({ name: a.name, base: a.thresholds, score: a.score, feature: a.feature, thresholdBonus: a.thresholdBonus, source: a.source }));
    sh.items.forEach(i => out.items.push(i));
    if (st && st.equipment) {
      const wt = (g, slot) => st.equipment[g].forEach(w => out.weapons.push({ name: w.name, slot, trait: w.trait, range: w.range, damage: `${w.dice[t]} ${w.type === 'mag' ? 'magic' : 'physical'}`, feature: w.feature || 'None. ' + w.burden + '.', armorBonus: /Protective/.test(w.feature || '') ? 1 : 0, source: st.name }));
      wt('primaryWeapons', 'primary'); wt('secondaryWeapons', 'secondary');
      st.equipment.armor.forEach(a => out.armor.push({ name: a.name, base: a.thresholds[t], score: a.score[t], feature: a.feature, source: st.name }));
    }
    return out;
  }
  const invLine = (cat, x) => cat === 'weapons' ? [x.name, [x.trait, x.range, x.damage].filter(Boolean).join(' \u00b7 '), x.feature].filter(Boolean).join(' \u00b7 ') : cat === 'armor' ? `${x.name} \u00b7 base ${x.base[0]} / ${x.base[1]}, score ${x.score} \u00b7 ${x.feature || ''}` : (x.text ? x.name + ' \u00b7 ' + x.text : x.name);
  function viewEquipment() {
    const e = shopEntries(), cat = UI.shopCat, q = UI.shopQ;
    const cats = [['weapons', 'Weapons'], ['armor', 'Armor'], ['items', 'Items']];
    const rows = e[cat].map((x, i) => [x, i]).filter(r => !q || JSON.stringify(r[0]).toLowerCase().includes(q));
    const cols = cat === 'weapons' ? ['Name', 'Slot', 'Trait \u00b7 Range', 'Damage', 'Source'] : cat === 'armor' ? ['Name', 'Thresholds', 'Score', 'Feature', 'Source'] : ['Name', 'Details'];
    const cells = x => cat === 'weapons' ? [x.name, x.slot, `${x.trait} \u00b7 ${x.range}`, x.damage, x.source] : cat === 'armor' ? [x.name, x.base[0] + ' / ' + x.base[1], x.score, (x.feature || '').split(':')[0], x.source] : [x.name, x.text];
    const key = i => cat + ':' + i, selN = UI.shopSel.size, allOn = rows.length && rows.every(r => UI.shopSel.has(key(r[1])));
    const body = rows.map(([x, i]) => `<tr class="srow ${UI.detail && UI.detail.raw === 'shop:' + key(i) ? 'sel' : ''}" data-d="shop:${key(i)}"><td class="ck"><input type="checkbox" data-shopsel="${key(i)}" ${UI.shopSel.has(key(i)) ? 'checked' : ''}></td>${cells(x).map(c => `<td>${esc(c == null ? '' : c)}</td>`).join('')}</tr>`).join('');
    return `<div class="view-in"><h2>Equipment shop</h2><p class="hint">${esc(D.core.shop.note)}${C.settingId ? ' Weapon and armor stats follow your level (tier ' + tierOf(C.level) + ').' : ''} Tick items to add several at once, or click one to see it and equip it.</p>
     <div class="panel"><div class="btns">${cats.map(([k, l]) => `<button class="tab ${cat === k ? 'on' : ''}" data-shopcat="${k}">${l}</button>`).join('')}</div>
      <div class="row c2"><div><label>Search</label><input id="e-q" value="${esc(q)}"></div><div class="btns" style="align-self:end"><button class="primary" id="b-addsel" ${selN ? '' : 'disabled'}>Add ${selN || ''} selected to inventory</button><button id="b-clrsel" ${selN ? '' : 'disabled'}>Clear</button></div></div></div>
     <table class="stbl"><thead><tr><th class="ck"><input type="checkbox" id="shop-all" ${allOn ? 'checked' : ''} title="Select all shown"></th>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${cols.length + 1}" class="hint">Nothing matches.</td></tr>`}</tbody></table>
     <div class="panel"><h3>Custom item</h3><div class="row c2"><div><label>Name</label><input id="ci-name"></div><div><label>Details</label><input id="ci-text"></div></div><div class="btns"><button id="b-ci">Add to inventory</button></div></div></div>`;
  }

  const SUGGEST_GROUPS = ['Background', 'Connections', 'Still to write'];
  function viewBackground() {
    const groups = [...new Set([...SUGGEST_GROUPS, ...C.qa.map(x => x.group)])];
    const blocks = groups.map(g => {
      const rows = C.qa.map((x, i) => [x, i]).filter(r => r[0].group === g);
      return `<div class="panel"><h3>${esc(g)}</h3>${rows.map(([x, i]) => `<div class="qa">${x.custom ? `<div class="top"><input data-p="qa.${i}.q" value="${esc(x.q)}" placeholder="Your question"><button data-rmqa="${i}">×</button></div>` : `<div class="top"><b>${esc(x.q)}</b><button data-rmqa="${i}" title="Remove">×</button></div>`}<textarea data-p="qa.${i}.a" rows="3" placeholder="Answer">${esc(x.a)}</textarea></div>`).join('') || '<div class="hint">No questions yet.</div>'}</div>`;
    }).join('');
    return `<div class="view-in"><h2>Background</h2><p class="hint">Answer the creation questions, then add your own. Answers print on page 3.</p>
     <div class="panel"><div class="row c3"><div><label>Group</label><select id="qa-group">${groups.map(g => `<option>${esc(g)}</option>`).join('')}</select></div><div style="grid-column:span 2"><label>Custom question</label><input id="qa-q" placeholder="Type a question"></div></div>
      <div class="btns"><button id="b-qa">Add custom question</button><button id="b-suggest">Add suggested questions</button></div></div>
     ${blocks}
     <div class="panel"><h3>Backstory</h3>${field('', 'summary', { area: 1, rows: 4 })}<div class="hint">Summary above. Sections below: title on the first line, text after, blank line between.</div><textarea id="bg-blocks" rows="10">${esc((C.background || []).map(r => r[0] + '\n' + r[1]).join('\n\n'))}</textarea></div></div>`;
  }
  function viewDescription() {
    const rows = C.description.map((r, i) => `<div class="qa"><div class="top"><input data-p="description.${i}.0" value="${esc(r[0])}" placeholder="Field"><button data-rmdesc="${i}">×</button></div><textarea data-p="description.${i}.1" rows="2">${esc(r[1])}</textarea></div>`).join('');
    return `<div class="view-in"><h2>Description</h2><p class="hint">Appearance, personality and anything else about how the character comes across. Prints on page 3.</p>
     <div class="panel">${rows || '<div class="hint">No fields yet.</div>'}<div class="btns"><button id="b-adddesc">Add field</button><button id="b-commondesc">Add common fields</button></div></div>
     <div class="panel"><h3>Threads for the GM</h3><textarea id="th-lines" rows="4">${esc(C.threads.join('\n'))}</textarea><h3>Table rules</h3><textarea id="tr-lines" rows="4">${esc(C.tableRules.join('\n'))}</textarea><h3>Notes (page 4)</h3>${field('', 'notes', { area: 1, rows: 4 })}</div></div>`;
  }
  const VIEWS = { settings: viewSettings, domains: viewDomains, equipment: viewEquipment, background: viewBackground, description: viewDescription };
  function renderCenter() {
    const v = $('#view'), s = $('#sheets');
    if (UI.tab === 'sheet') { v.style.display = 'none'; s.classList.remove('off'); v.innerHTML = ''; fit(); }
    else { const keep = UI.lastTab === UI.tab ? $('#center').scrollTop : 0; s.classList.add('off'); v.style.display = ''; v.innerHTML = VIEWS[UI.tab](); $('#center').scrollTop = keep; }
    UI.lastTab = UI.tab;
  }
  function renderAll() { renderRibbon(); renderLeft(); renderRight(); renderCenter(); renderSheet(); }
  function drawer(w) { const b = document.body; const was = b.classList.contains('open-' + w); b.classList.remove('open-left', 'open-right'); if (w !== 'close' && !was) b.classList.add('open-' + w); }
  const narrow = () => window.matchMedia('(max-width:1250px)').matches;
  function setTab(t) { drawer('close'); UI.tab = t; UI.detail = null; renderRibbon(); renderLeft(); renderRight(); renderCenter(); }

  /* ---------------- events ---------------- */
  function wire() {
    const root = document;
    const onInput = e => {
      const t = e.target, p = t.dataset && t.dataset.p;
      if (p) {
        let v = t.type === 'checkbox' ? t.checked : t.value; if (t.dataset.num) v = v === '' ? '' : +v;
        setP(C, p, v); renderSheet();
        if (e.type === 'change') { refreshSides(); if (p === 'level' && UI.tab === 'equipment') renderCenter(); if (/^(ancestry|community|spellcastTrait)$/.test(p) && UI.tab === 'settings') renderCenter(); }
        return;
      }
      if (t.id === 'bg-blocks') { C.background = t.value.split(/\n\s*\n/).filter(x => x.trim()).map(b => { const l = b.trim().split('\n'); return [l.shift().trim(), l.join('\n').trim()]; }); renderSheet(); }
      if (t.id === 'th-lines') { C.threads = t.value.split('\n').map(x => x.trim()).filter(Boolean); renderSheet(); }
      if (t.id === 'tr-lines') { C.tableRules = t.value.split('\n').map(x => x.trim()).filter(Boolean); renderSheet(); }
      if (t.id === 'd-q') { UI.domQ = t.value.toLowerCase(); const pos = t.selectionStart; renderCenter(); const n = $('#d-q'); n.focus(); n.setSelectionRange(pos, pos); }
      if (t.id === 'e-q') { UI.shopQ = t.value.toLowerCase(); const pos = t.selectionStart; renderCenter(); const n = $('#e-q'); n.focus(); n.setSelectionRange(pos, pos); }
    };
    root.addEventListener('input', onInput); root.addEventListener('change', e => {
      onInput(e); const t = e.target;
      if (t.id === 's-setting') { C.settingId = t.value; const s = D.settings[C.settingId]; C.footerLabel = s ? s.sheetFooter : C.footerLabel; renderAll(); }
      if (t.id === 's-sub') applySubclass(t.value);
      if (t.id === 'f-load') readFile(t.files[0]);
      if (t.id === 'd-sort') { UI.domSort = t.value; renderCenter(); }
      if (t.id === 'd-class') { UI.domClass = t.value; renderCenter(); }
      if (t.id === 'd-max') { UI.domMax = +t.value; renderCenter(); }
      if (t.dataset && t.dataset.shopsel) { t.checked ? UI.shopSel.add(t.dataset.shopsel) : UI.shopSel.delete(t.dataset.shopsel); renderCenter(); }
      if (t.id === 'shop-all') { document.querySelectorAll('[data-shopsel]').forEach(c => t.checked ? UI.shopSel.add(c.dataset.shopsel) : UI.shopSel.delete(c.dataset.shopsel)); renderCenter(); }
      if (t.dataset && t.dataset.doff) { UI.domOff[t.dataset.doff] = !t.checked; renderCenter(); }
    });
    root.addEventListener('click', e => {
      const t = e.target, b = t.closest('button'), d = t.closest('[data-d]');
      if (t.closest('.backdrop')) { drawer('close'); return; }
      if (b) {
        const ds = b.dataset;
        if (ds.drawer) { drawer(ds.drawer); return; }
        if (ds.tab) return setTab(ds.tab);
        if (ds.mv != null) { toggleLoad(+ds.mv); return; }
        if (ds.rmcard != null) { C.domainCards.splice(+ds.rmcard, 1); UI.detail = null; renderAll2(); return; }
        if (ds.addcard) { addCard(...ds.addcard.split(':')); return; }
        if (ds.rminv != null) { C.inventory.splice(+ds.rminv, 1); UI.detail = null; renderAll2(); return; }
        if (ds.rmqa != null) { C.qa.splice(+ds.rmqa, 1); renderCenter(); renderSheet(); return; }
        if (ds.rmdesc != null) { C.description.splice(+ds.rmdesc, 1); renderCenter(); renderSheet(); return; }
        if (ds.close) { UI.detail = null; renderDetail(); renderLeft(); renderLists(); return; }
        if (ds.shopcat) { UI.shopCat = ds.shopcat; renderCenter(); return; }
        if (ds.shop) { shopAct(ds.shop); return; }
      }
      switch (b && b.id) {
        case 'b-print': window.print(); return;
        case 'b-save': download(); return;
        case 'b-load': $('#f-load').click(); return;
        case 'b-sample': loadChar('characters/mirela.json'); return;
        case 'b-new': newWitch(); return;
        case 'b-heritage': fillHeritage(); return;
        case 'b-custom': C.domainCards.push({ id: 'custom-' + Date.now(), name: 'New card', domain: C.domains[0], level: 1, type: 'Spell', recall: 1, effect: '', loadout: false }); showDetail('card:' + (C.domainCards.length - 1)); renderAll2(); return;
        case 'b-ci': { const n = $('#ci-name').value.trim(); if (!n) return; const x = $('#ci-text').value.trim(); C.inventory.push(x ? n + ' · ' + x : n); $('#ci-name').value = ''; $('#ci-text').value = ''; renderAll2(); toast('Added ' + n); return; }
        case 'b-qa': { const q = $('#qa-q').value.trim(); if (!q) return; C.qa.push({ group: $('#qa-group').value, q, a: '', custom: true }); renderCenter(); renderSheet(); return; }
        case 'b-suggest': suggest(); return;
        case 'b-addsel': addSelected(); return;
        case 'b-clrsel': UI.shopSel.clear(); renderCenter(); return;
        case 'b-adddesc': C.description.push(['', '']); renderCenter(); return;
        case 'b-commondesc': { const have = C.description.map(r => r[0].toLowerCase()); ['Eyes', 'Hair', 'Skin', 'Build', 'Height', 'Clothes', 'Attitude', 'Personality', 'Mannerisms', 'Voice'].forEach(k => { if (!have.includes(k.toLowerCase())) C.description.push([k, '']); }); renderCenter(); return; }
      }
      if (d && !b && !t.closest('input,textarea,select')) showDetail(d.dataset.d);
    });
    window.addEventListener('resize', fit); document.addEventListener('keydown', e => { if (e.key === 'Escape') drawer('close'); });
  }
  function renderAll2() { renderLeft(); renderRight(); if (UI.tab === 'domains' || UI.tab === 'equipment') renderCenter(); renderSheet(); }
  function toggleLoad(i) {
    const k = C.domainCards[i]; if (!k) return;
    if (!k.loadout && loadoutN() >= maxLoad()) { toast(`Loadout is full (${maxLoad()}). Move a card to the vault first, or pay its Recall in Stress.`); return; }
    k.loadout = !k.loadout; renderAll2();
  }
  function addCard(id, load) {
    if (C.domainCards.some(k => k.id === id)) return;
    const c = Object.values(D.domains).flatMap(d => d.cards).find(x => x.id === id); if (!c) return;
    const n = JSON.parse(JSON.stringify(c)); delete n.source; n.loadout = load === '1' && loadoutN() < maxLoad();
    if (load === '1' && !n.loadout) toast('Loadout is full, so it went to the vault.');
    C.domainCards.push(n); renderAll2();
  }
  function shopAct(a) {
    const [act, cat, i] = a.split(':'), x = shopEntries()[cat][+i]; if (!x) return;
    const stash = (o, label) => { if (o && o.name) C.inventory.push(label(o)); };
    if (act === 'inv') { C.inventory.push(invLine(cat, x)); toast('Added ' + x.name); }
    else if (cat === 'weapons') { const key = x.slot; stash(C[key], o => invLine('weapons', o)); const n = { name: x.name, trait: x.trait, range: x.range, damage: x.damage, feature: x.feature }; if (key === 'secondary') n.armorBonus = x.armorBonus || 0; C[key] = n; toast(x.name + ' equipped'); }
    else { stash(C.armor, o => `${o.name} \u00b7 base ${o.base[0]} / ${o.base[1]}, score ${o.score} \u00b7 ${o.feature || ''}`); C.armor = { name: x.name, base: x.base.slice(), score: x.score, feature: x.feature || '', thresholdBonus: x.thresholdBonus || '' }; toast(x.name + ' equipped'); }
    renderAll2();
  }
  function addSelected() {
    const e = shopEntries(); let n = 0;
    UI.shopSel.forEach(k => { const [cat, i] = k.split(':'), x = e[cat] && e[cat][+i]; if (x) { C.inventory.push(invLine(cat, x)); n++; } });
    UI.shopSel.clear(); renderAll2(); toast(n + ' item' + (n === 1 ? '' : 's') + ' added to inventory');
  }

  function suggest() {
    const cl = D.classes[C.classId], st = D.settings[C.settingId], have = new Set(C.qa.map(x => x.q)), add = (g, q) => { if (q && !have.has(q)) { have.add(q); C.qa.push({ group: g, q, a: '' }); } };
    ((cl && cl.backgroundQuestions) || []).forEach(q => add(/dream|advice/i.test(q) ? 'Connections' : 'Background', q));
    if (st) {
      const cn = (st.communityNotes || {})[C.community], kn = (st.classNotes || {})[C.className];
      (cn ? cn.questions : []).forEach(q => add('Background', q)); (kn ? kn.questions : []).forEach(q => add('Background', q));
      (st.groupQuestions || []).forEach(q => add('Connections', q));
    }
    renderCenter(); renderSheet(); toast('Suggested questions added');
  }
  function fillHeritage() {
    const a = D.core.ancestries.find(x => x.name === C.ancestry), m = D.core.communities.find(x => x.name === C.community);
    C.heritageFeatures = a && a.features ? JSON.parse(JSON.stringify(a.features)) : []; C.communityFeatures = m && m.features ? JSON.parse(JSON.stringify(m.features)) : [];
    renderAll(); toast('Heritage features filled');
  }
  function applySubclass(name) {
    const cl = D.classes[C.classId], s = cl.subclasses.find(x => x.name.replace(/ Witch$/, '') === name); if (!s) return;
    if (!confirm('Replace subclass features with the ' + name + ' defaults?')) { renderCenter(); return; }
    C.subclassId = s.id; C.subclassName = name; C.spellcastTrait = s.spellcastTrait; C.subclassFeatures = JSON.parse(JSON.stringify(s.foundation));
    C.laterUnlocks = JSON.parse(JSON.stringify([...(s.specialization || []), ...(s.mastery || [])])); renderAll();
  }
  function newWitch() {
    const cl = D.classes.witch, s = cl.subclasses[0], k = D.core.defaults;
    C = normalize({
      schema: 1, name: 'New Character', pronouns: '', player: '', level: 1, headline: '', classId: 'witch', className: cl.name, subclassId: s.id, subclassName: s.name.replace(/ Witch$/, ''),
      domains: cl.domains.slice(), ancestry: 'Human', community: 'Wanderborne', communityDetail: '', spellcastTrait: s.spellcastTrait,
      traits: { agility: 0, strength: 0, finesse: 0, instinct: 0, presence: 0, knowledge: 0 }, evasion: cl.startingStats.evasion, hpSlots: cl.startingStats.hp, stressSlots: k.stressStart, hope: k.hopeStart, proficiency: 1,
      primary: { name: '', trait: '', range: '', damage: '', feature: '' }, secondary: { name: '', trait: '', range: '', damage: '', feature: '' },
      armor: { name: '', base: [0, 0], score: 0, feature: '' }, experiences: [{ name: '', mod: 2, note: '' }, { name: '', mod: 2, note: '' }],
      heritageFeatures: [], communityFeatures: [], gold: '1', goldMode: k.goldMode, goldUnit: k.goldUnit, goldNote: '', inventory: k.startingInventory.slice(),
      classFeatures: JSON.parse(JSON.stringify(cl.classFeatures)), subclassFeatures: JSON.parse(JSON.stringify(s.foundation)), laterUnlocks: JSON.parse(JSON.stringify([...(s.specialization || []), ...(s.mastery || [])])),
      domainCards: [], settingId: '', footerLabel: '', description: [], summary: '', background: [], threads: [], tableRules: [], armory: [], notes: ''
    });
    fillHeritage(); setTab('settings');
  }
  async function loadChar(path) { C = normalize(await getJSON(path)); UI.detail = null; renderAll(); }
  function readFile(f) { if (!f) return; const r = new FileReader(); r.onload = () => { try { C = normalize(JSON.parse(r.result)); UI.detail = null; renderAll(); } catch (e) { alert('Could not read that file: ' + e.message); } }; r.readAsText(f); }
  function download() {
    const b = new Blob([JSON.stringify(C, null, 2)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = (C.name || 'character').toLowerCase().replace(/\W+/g, '-') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    try {
      D.core = await getJSON('core.json');
      const doms = D.core.domainFiles || [];
      await Promise.all([
        ...CLASS_FILES.map(async k => D.classes[k] = await getJSON('classes/' + k + '.json')),
        ...SETTING_FILES.map(async k => { try { D.settings[k] = await getJSON('settings/' + k + '.json'); } catch (e) { } }),
        ...doms.map(async k => { try { D.domains[k] = await getJSON('domains/' + k + '.json'); } catch (e) { } })
      ]);
    } catch (e) { $('#sheets').innerHTML = '<p style="color:#f88;padding:20px">Could not load rules data: ' + esc(e.message) + '. This page needs to be served over http(s).</p>'; return; }
    wire();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { }
    if (saved && saved.schema) { C = normalize(saved); renderAll(); }
    else await loadChar('characters/mirela.json');
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
