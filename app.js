(function () {
  'use strict';

  var RESET = ':root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}html{scroll-padding-top:env(safe-area-inset-top,0px)}body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,sans-serif;background:#fff;color:#000}img{max-width:100%}[hidden]:not([hidden=until-found i]){display:none!important}';
  var FONT_LINK = 'https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600&family=JetBrains+Mono:wght@400;500&family=Syne:wght@700&display=swap';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var safeUrl = function (u) {
    return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/i.test(u.trim()) ? u.trim() : '';
  };
  var rich = function (t) { return esc(t).replace(/\*([^*]+)\*/g, '<span class="hl">$1</span>'); };
  var toLines = function (t) { return t.split('\n').map(function (s) { return s.trim(); }).filter(Boolean); };
  var toCommas = function (t) { return t.split(',').map(function (s) { return s.trim(); }).filter(Boolean); };
  var uid = function () { return Math.random().toString(36).slice(2, 8); };

  var COPY = {
    ctaPrimary: 'Get in touch', ctaSecondary: 'View work',
    showBanner: true, bannerLeft: 'simple', bannerRight: 'complex',
    bannerNote: 'One thread. Every rule, edge case and request on the right.', bannerHint: 'Drag the line to untangle it →',
    workKicker: '✦ Selected work', workTitle: 'Complex workflows, made simple.', workCount: '4',
    expKicker: '✦ Experience', expTitle: 'Where I\'ve worked.', expCount: '3',
    skillsKicker: '✦ Skills', skillsTitle: 'What I bring to a team.',
    contactTitle: 'Let\'s work together.', contactText: 'Open to product design roles where design sits close to the business.',
    footer: 'Made by'
  };
  function T(k) { var v = state.copy && state.copy[k]; return v === undefined || v === null ? COPY[k] : v; }
  var expanded = { work: false, exp: false };
  var root = $('#root');
  var state = JSON.parse($('#data').textContent);
  if (!state.copy) state.copy = {};
  Object.keys(COPY).forEach(function (k) { if (state.copy[k] === undefined) state.copy[k] = COPY[k]; });
  delete state.profile.cv;
  var mode = 'site';
  var tab = 'profile';
  var canEdit = false;
  var canPublish = false;
  var dirty = false;
  var openCards = new Set();
  var caps = {};

  async function use(name) {
    if (Object.prototype.hasOwnProperty.call(caps, name)) return caps[name];
    try {
      caps[name] = window.claude && window.claude.use ? await window.claude.use(name) : null;
    } catch (e) { caps[name] = null; }
    return caps[name];
  }

  /* ---------- republish: the page rebuilds itself from its state ---------- */
  function pageContent() {
    var json = JSON.stringify(state).replace(/</g, '\\u003c');
    return '<title>' + esc(state.profile.name) + ' Portfolio</title>\n' +
      '<meta name="claude:viewport-fit-sides" content="cover">\n' +
      '<link rel="stylesheet" href="' + FONT_LINK + '">\n' +
      '<link rel="stylesheet" href="style.css">\n' +
      '<div id="root"></div>\n' +
      '<script type="application/json" id="data">' + json + '</script>\n' +
      '<script src="app.js"></script>\n';
  }
  function buildDocument() {
    return '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>' +
      RESET + '</style></head><body>\n' + pageContent() + '\n</body></html>';
  }

  /* ---------- public site ---------- */
  function linkBtn(url, label) {
    var u = safeUrl(url);
    return u ? '<a class="btn" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label) + '</a>' : '';
  }

  function src(v) { v = String(v || ''); return /^(\/(?!_blob)|images\/|https:\/\/)/.test(v) ? v : '/_blob/' + v; }
  function img(id, alt, cls) {
    return id ? '<img' + (cls ? ' class="' + cls + '"' : '') + ' loading="lazy" src="' + esc(src(id)) + '" alt="' + esc(alt || '') + '">' : '';
  }
  function published() { return state.projects.filter(function (x) { return x.published; }); }

  function projectHTML(pr) {
    var n = published().indexOf(pr) + 1;
    return '<a class="entry" href="#p/' + esc(pr.id) + '" aria-label="Open case study: ' + esc(pr.title) + '">' +
      '<div class="pvis">' +
      (pr.cover ? img(pr.cover, '') :
        '<span class="pnum">' + (n < 10 ? '0' : '') + n + '</span>') +
      (pr.domain ? '<span class="pdom">' + esc(pr.domain) + '</span>' : '') +
      '</div><div class="pcap"><span class="what"><strong>' + esc(pr.title) + '</strong>' +
      '<em>' + esc([pr.org, pr.role, pr.year].filter(Boolean).join(' · ')) + '</em>' +
      (pr.summary ? '<span class="psum">' + esc(pr.summary) + '</span>' : '') + '</span>' +
      '<span class="go" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17L17 7M9 7h8v8"/></svg></span></div></a>';
  }

  /* ---------- case study page ---------- */
  function caseHTML(pr) {
    var p = state.profile, list = published(), idx = list.indexOf(pr);
    var secs = (pr.sections || []).filter(function (s) { return s && (s.title || s.text || s.before || s.after || s.image); }).slice(0, 3);
    var first = String(p.name || '').split(' ')[0].toLowerCase();
    var out = '<header class="bar"><div class="wrap barin"><a class="brand" href="#top">' + esc(first) + '</a>' +
      '<nav aria-label="Sections"><a href="#work">← all work</a></nav>' +
      (canEdit ? '<button class="btn small" data-act="dash">Dashboard</button>' : '') + '</div></header>';
    out += '<main class="case" id="case"><div class="wrap">';
    out += '<section class="phead">' +
      '<a class="back" href="#work">← Back to work</a>' +
      (pr.domain ? '<p class="kicker">✦ ' + esc(pr.domain) + '</p>' : '') +
      '<h1>' + esc(pr.title) + '</h1>' +
      (pr.summary ? '<p class="sub">' + esc(pr.summary) + '</p>' : '') +
      '<dl class="meta">' +
      (pr.org ? '<div><dt>Company</dt><dd>' + esc(pr.org) + '</dd></div>' : '') +
      (pr.role ? '<div><dt>Role</dt><dd>' + esc(pr.role) + '</dd></div>' : '') +
      (pr.year ? '<div><dt>Year</dt><dd>' + esc(pr.year) + '</dd></div>' : '') +
      (pr.tags && pr.tags.length ? '<div><dt>Focus</dt><dd>' + esc(pr.tags.join(', ')) + '</dd></div>' : '') +
      '</dl></section>';
    if (pr.cover) out += '<figure class="phero">' + img(pr.cover, pr.title) + '</figure>';

    if (secs.length > 1) {
      out += '<nav class="snav" aria-label="Case study sections">' + secs.map(function (s, i) {
        return '<button type="button" data-act="goto" data-to="s-' + i + '"' + (i === 0 ? ' class="on"' : '') + '><span>0' + (i + 1) + '</span>' + esc(s.title || 'Section ' + (i + 1)) + '</button>';
      }).join('') + '</nav>';
    }

    var facts = '';
    if (pr.problem) facts += '<div><dt>Context</dt><dd>' + esc(pr.problem) + '</dd></div>';
    if (pr.decisions && pr.decisions.length) facts += '<div><dt>What I did</dt><dd><ul>' + pr.decisions.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ul></dd></div>';
    if (pr.outcome) facts += '<div><dt>Outcome</dt><dd>' + esc(pr.outcome) + '</dd></div>';
    if (facts) out += '<section class="overview"><dl>' + facts + '</dl></section>';

    secs.forEach(function (s, i) {
      var pair = s.layout !== 'single' && (s.before || s.after);
      var text = '<div class="cs-text"><p class="cs-num">0' + (i + 1) + '</p>' + (s.title ? '<h2>' + esc(s.title) + '</h2>' : '') +
        (s.text ? toLines(s.text).map(function (para) { return '<p>' + esc(para) + '</p>'; }).join('') : '') + '</div>';
      if (pair) {
        out += '<section class="cs pair" id="s-' + i + '"><div class="cs-media">' +
          (s.before ? '<figure>' + img(s.before, 'Before: ' + (s.title || pr.title)) + '<figcaption>Before</figcaption></figure>' : '') +
          (s.after ? '<figure class="after">' + img(s.after, 'After: ' + (s.title || pr.title)) + '<figcaption>After</figcaption></figure>' : '') +
          '</div>' + text + '</section>';
      } else {
        out += '<section class="cs single' + (i % 2 ? ' flip' : '') + (s.image ? '' : ' noimg') + '" id="s-' + i + '">' +
          (s.image ? '<div class="cs-media"><figure>' + img(s.image, s.title || pr.title) + '</figure></div>' : '') + text + '</section>';
      }
    });

    var prev = list[(idx - 1 + list.length) % list.length], next = list[(idx + 1) % list.length];
    if (list.length > 1) {
      out += '<nav class="pnext" aria-label="More projects">' +
        '<a href="#p/' + esc(prev.id) + '"><span>← Previous</span><strong>' + esc(prev.title) + '</strong></a>' +
        '<a href="#p/' + esc(next.id) + '" class="nx"><span>Next →</span><strong>' + esc(next.title) + '</strong></a></nav>';
    }
    out += '<footer class="foot"><span>' + esc(T('footer')) + ' ' + esc(p.name) + '</span><span class="mono">' + esc(p.location || '') + ' · <span id="clock"></span></span></footer></div></main>';
    return out;
  }

  function flowHTML() {
    return '<figure class="viz" aria-label="One tangled thread. A slider sweeps across it and the thread straightens into a clean interface.">' +
      '<div class="vstage"><canvas aria-hidden="true"></canvas>' +
      '<button class="handle" type="button" aria-label="Drag to untangle" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="hl1"></span><span class="knob">⟷</span></button>' +
      '<span class="vlab l">' + esc(T('bannerLeft')) + '</span><span class="vlab r">' + esc(T('bannerRight')) + '</span></div>' +
      '<figcaption><span>' + esc(T('bannerNote')) + '</span><span class="hint">' + esc(T('bannerHint')) + '</span></figcaption></figure>';
  }

  var ICONS = ['M4 12h16M12 4v16', 'M5 7h14M5 12h14M5 17h9', 'M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z', 'M4 5h16v11H4zM9 20h6', 'M8 9l-4 3 4 3M16 9l4 3-4 3'];
  function moreBtn(key, total, noun) {
    return '<div class="more"><button type="button" class="btn" data-act="more" data-what="' + key + '" aria-expanded="' + expanded[key] + '">' +
      (expanded[key] ? 'Show less' : 'Show all ' + total + ' ' + noun) + '<span class="mchev" aria-hidden="true"></span></button></div>';
  }
  function siteHTML() {
    var p = state.profile;
    var shown = state.projects.filter(function (x) { return x.published; });
    var nav = ['<a href="#top">home</a>', '<a href="#about">about</a>'];
    if (shown.length) nav.push('<a href="#work">work</a>');
    if (state.skills.length) nav.push('<a href="#skills">skills</a>');
    nav.push('<a href="#contact">contact</a>');
    var first = String(p.name || '').split(' ')[0].toLowerCase();

    var out = '<header class="bar"><div class="wrap barin"><a class="brand" href="#top">' + esc(first) + '</a>' +
      '<nav aria-label="Sections" id="mnav">' + nav.join('') + '</nav>' +
      (canEdit ? '<button class="btn small" data-act="dash">Dashboard</button>' : '') +
      '<button class="menu" type="button" data-act="menu" aria-expanded="false" aria-controls="mnav" aria-label="Open menu"><i></i><i></i></button></div></header>';

    out += '<main id="top"><div class="wrap">' +
      '<section class="hero"><div class="hgrid' + (p.photo ? ' withphoto' : '') + '"><div class="htext">' +
      ((p.chips && p.chips.length) ? '<ul class="chips top">' + p.chips.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '') +
      (p.available ? '<span class="pill">Open to opportunities</span>' : '') +
      '<h1>' + rich(p.headline) + '</h1>' +
      (p.sub ? '<p class="sub">' + esc(p.sub) + '</p>' : '') +
      '<p class="links">' + (T('ctaPrimary') ? '<a class="btn primary" href="#contact">' + esc(T('ctaPrimary')) + ' <span aria-hidden="true">›</span></a>' : '') +
      (T('ctaSecondary') ? '<a class="btn" href="#work">' + esc(T('ctaSecondary')) + '</a>' : '') + '</p></div>' +
      (p.photo ? '<div class="hphoto"><img src="' + esc(src(p.photo)) + '" alt="Portrait of ' + esc(p.name) + '" fetchpriority="high"></div>' : '') + '</div>' +
      (T('showBanner') ? '<div class="stage">' + flowHTML() + '</div>' : '') + '</section>';

    var stats = state.stats.filter(function (s) { return s.value; });
    out += '<section class="block" id="about">' +
      (p.about ? '<p class="about">' + rich(p.about) + '</p>' : '') +
      (stats.length ? '<div class="stats">' + stats.map(function (s) {
        return '<div class="stat"><b>' + esc(s.value) + '</b><span>' + esc(s.label) + '</span></div>';
      }).join('') + '</div>' : '') + '</section>';

    if (shown.length) {
      var wc = Math.max(1, parseInt(T('workCount'), 10) || 4), wl = expanded.work ? shown : shown.slice(0, wc);
      out += '<section class="block" id="work">' + (T('workKicker') ? '<p class="kicker">' + esc(T('workKicker')) + '</p>' : '') +
        (T('workTitle') ? '<h2>' + esc(T('workTitle')) + '</h2>' : '') +
        '<div class="list">' + wl.map(projectHTML).join('') + '</div>' +
        (shown.length > wc ? moreBtn('work', shown.length, 'projects') : '') + '</section>';
    }

    if (state.experience.length) {
      var ec = Math.max(1, parseInt(T('expCount'), 10) || 3), el = expanded.exp ? state.experience : state.experience.slice(0, ec);
      out += '<section class="block" id="experience">' + (T('expKicker') ? '<p class="kicker">' + esc(T('expKicker')) + '</p>' : '') +
        (T('expTitle') ? '<h2>' + esc(T('expTitle')) + '</h2>' : '') + '<div class="jobs">' + el.map(function (j) {
        return '<div class="job"><div class="when">' + esc(j.period) + '</div><div><h3>' + esc(j.role) + '</h3><p class="org">' + esc(j.org) + '</p>' +
          (j.bullets && j.bullets.length ? '<ul>' + j.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' : '') + '</div></div>';
      }).join('') + '</div>' + (state.experience.length > ec ? moreBtn('exp', state.experience.length, 'roles') : '') + '</section>';
    }

    if (state.skills.length) {
      out += '<section class="block" id="skills">' + (T('skillsKicker') ? '<p class="kicker">' + esc(T('skillsKicker')) + '</p>' : '') +
        (T('skillsTitle') ? '<h2>' + esc(T('skillsTitle')) + '</h2>' : '') + '<div class="svc">' +
        state.skills.map(function (g, i) {
          return '<div class="scard"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[i % ICONS.length] + '"/></svg>' +
            '<h3>' + esc(g.group) + '</h3><p>' + esc((g.items || []).join(', ')) + '</p></div>';
        }).join('') + '</div>' +
        (state.credentials && state.credentials.length ? '<ul class="creds">' + state.credentials.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' : '') +
        '</section>';
    }

    out += '<section class="block cta" id="contact">' + (T('contactTitle') ? '<h2>' + esc(T('contactTitle')) + '</h2>' : '') +
      (T('contactText') ? '<p class="sub">' + esc(T('contactText')) + '</p>' : '') +
      (p.email ? '<p class="mailrow"><span id="mail">' + esc(p.email) + '</span><button class="btn small" data-act="copy">Copy email</button></p>' : '') +
      '<p class="links">' + linkBtn(p.linkedin, 'LinkedIn') + linkBtn(p.behance, 'Behance') + '</p></section>';

    out += '<footer class="foot"><span>' + esc(T('footer')) + ' ' + esc(p.name) + '</span><span class="mono">' + esc(p.location || '') + ' · <span id="clock"></span></span></footer></div></main>';
    return out;
  }
  function tick() {
    var c = document.getElementById('clock'); if (!c) return;
    try { c.textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit' }) + ' local time'; } catch (e) {}
  }
  setInterval(tick, 30000);

  /* ---------- dashboard ---------- */
  function field(label, path, val, o) {
    o = o || {};
    var id = 'f_' + path.replace(/\./g, '_');
    var attrs = 'id="' + id + '" data-k="' + path + '"' + (o.kind ? ' data-kind="' + o.kind + '"' : '');
    var control = o.rows
      ? '<textarea ' + attrs + ' rows="' + o.rows + '">' + esc(val) + '</textarea>'
      : '<input ' + attrs + ' type="' + (o.type || 'text') + '" value="' + esc(val) + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + '>';
    return '<div class="field' + (o.wide ? ' wide' : '') + '"><label for="' + id + '">' + esc(label) + '</label>' + control +
      (o.hint ? '<small>' + esc(o.hint) + '</small>' : '') + '</div>';
  }

  function listActions(list, i, len) {
    return '<div class="actions">' +
      '<button class="btn small" data-act="up" data-list="' + list + '" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + '>Move up</button>' +
      '<button class="btn small" data-act="down" data-list="' + list + '" data-i="' + i + '"' + (i === len - 1 ? ' disabled' : '') + '>Move down</button>' +
      '<button class="btn small danger" data-act="del" data-list="' + list + '" data-i="' + i + '">Delete</button></div>';
  }

  function imageBlock(path, id, label) {
    return '<div class="media">' +
      (id ? '<img class="thumb" src="' + esc(src(id)) + '" alt="">' : '') +
      '<div class="field"><label>' + esc(label) + '</label><input type="file" accept="image/png,image/jpeg,image/webp" data-up="' + path + '">' +
      (id ? '<button class="btn small" style="justify-self:start" data-act="clear" data-path="' + path + '">Remove image</button>' : '') + '</div></div>';
  }

  function projCard(pr, i, len) {
    var k = 'projects.' + i + '.';
    return '<details class="pcard" data-card="p:' + esc(pr.id) + '"' + (openCards.has('p:' + pr.id) ? ' open' : '') + '>' +
      '<summary><span class="ptitle">' + esc(pr.title || 'Untitled') + '</span><span class="pstate ' + (pr.published ? 'live' : 'draft') + '">' + (pr.published ? 'Published' : 'Draft') + '</span></summary>' +
      '<div class="pbody">' +
      '<label class="check"><input type="checkbox" data-k="' + k + 'published"' + (pr.published ? ' checked' : '') + '> Show on the site</label>' +
      '<div class="grid2">' +
      field('Title', k + 'title', pr.title) + field('Organization', k + 'org', pr.org) +
      field('Your role', k + 'role', pr.role) + field('Period', k + 'year', pr.year) +
      field('Domain tag', k + 'domain', pr.domain) + field('Link, https only (optional)', k + 'link', pr.link) +
      field('Summary', k + 'summary', pr.summary, { wide: true, rows: 3 }) +
      field('Context', k + 'problem', pr.problem, { wide: true, rows: 3, hint: 'Optional. Empty fields stay hidden on the site.' }) +
      field('What I did, one per line', k + 'decisions', (pr.decisions || []).join('\n'), { wide: true, rows: 4, kind: 'lines' }) +
      field('Outcome', k + 'outcome', pr.outcome, { wide: true, rows: 2 }) +
      field('Tags, comma separated', k + 'tags', (pr.tags || []).join(', '), { wide: true, kind: 'commas' }) +
      '</div>' + imageBlock(k + 'cover', pr.cover, 'Card image') +
      sectionsEditor(pr, i) +
      listActions('projects', i, len) + '</div></details>';
  }

  function sectionsEditor(pr, i) {
    var secs = pr.sections || [], base = 'projects.' + i + '.sections';
    return '<div class="seced"><p class="h3">Case study page <small>· up to 3 sections</small></p>' +
      secs.map(function (s, n) {
        var k = base + '.' + n + '.', single = s.layout === 'single';
        return '<div class="secbox"><div class="sechead"><strong>Section ' + (n + 1) + '</strong>' +
          '<div class="seg" role="group" aria-label="Images">' +
          '<button type="button" class="' + (single ? '' : 'on') + '" data-act="layout" data-path="' + k + 'layout" data-v="pair">Before &amp; after</button>' +
          '<button type="button" class="' + (single ? 'on' : '') + '" data-act="layout" data-path="' + k + 'layout" data-v="single">One image</button></div></div>' +
          '<div class="grid2">' + field('Section title', k + 'title', s.title || '', { wide: true }) +
          field(single ? 'Text, shown beside the image' : 'Text, shown under the images', k + 'text', s.text || '', { wide: true, rows: 4, hint: 'A new line starts a new paragraph.' }) + '</div>' +
          (single ? imageBlock(k + 'image', s.image, 'Image') :
            '<div class="pairup">' + imageBlock(k + 'before', s.before, 'Before') + imageBlock(k + 'after', s.after, 'After') + '</div>') +
          listActions(base, n, secs.length) + '</div>';
      }).join('') +
      (secs.length < 3 ? '<div class="actions"><button class="btn small" data-act="add" data-list="' + base + '">Add section</button></div>' : '') +
      '</div>';
  }

  function jobCard(j, i, len) {
    var k = 'experience.' + i + '.';
    return '<details class="pcard" data-card="e:' + esc(j.id) + '"' + (openCards.has('e:' + j.id) ? ' open' : '') + '>' +
      '<summary><span class="ptitle">' + esc((j.role || 'Role') + (j.org ? ' · ' + j.org : '')) + '</span></summary>' +
      '<div class="pbody"><div class="grid2">' +
      field('Role', k + 'role', j.role) + field('Organization', k + 'org', j.org) + field('Period', k + 'period', j.period) +
      field('Highlights, one per line', k + 'bullets', (j.bullets || []).join('\n'), { wide: true, rows: 5, kind: 'lines' }) +
      '</div>' + listActions('experience', i, len) + '</div></details>';
  }

  function panel() {
    var p = state.profile;
    if (tab === 'profile') {
      return '<div class="grid2">' +
        field('Name', 'profile.name', p.name) + field('Role line', 'profile.role', p.role, { hint: 'Small line above the headline.' }) +
        field('Headline', 'profile.headline', p.headline, { wide: true, hint: 'Wrap a word in *asterisks* to highlight it.' }) +
        field('Intro', 'profile.sub', p.sub, { wide: true, rows: 3 }) +
        field('About paragraph', 'profile.about', p.about || '', { wide: true, rows: 4, hint: 'Large paragraph under the banner. Wrap words in *asterisks* to highlight them.' }) +
        field('Chips above the headline, comma separated', 'profile.chips', (p.chips || []).join(', '), { wide: true, kind: 'commas' }) +
        field('Email', 'profile.email', p.email, { type: 'email' }) + field('Location', 'profile.location', p.location) +
        field('LinkedIn URL', 'profile.linkedin', p.linkedin, { ph: 'https://www.linkedin.com/in/...' }) +
        field('Behance URL', 'profile.behance', p.behance, { ph: 'https://www.behance.net/...' }) +
        '</div>' +
        '<label class="check"><input type="checkbox" data-k="profile.available"' + (p.available ? ' checked' : '') + '> Show “Open to opportunities” on the site</label>' +
        imageBlock('profile.photo', p.photo, 'Portrait, shown beside the headline. A PNG or WebP with a transparent background looks best.');
    }
    if (tab === 'text') {
      var c = function (label, key, o) { return field(label, 'copy.' + key, T(key), o); };
      return '<p class="notice">Every heading and label on the public page. Leave a field empty to hide it.</p>' +
        '<p class="h3">Top of the page</p><div class="grid2">' + c('Main button', 'ctaPrimary') + c('Second button', 'ctaSecondary') + '</div>' +
        '<p class="h3">Banner</p><label class="check"><input type="checkbox" data-k="copy.showBanner"' + (T('showBanner') ? ' checked' : '') + '> Show the animated banner</label>' +
        '<div class="grid2">' + c('Label on the left', 'bannerLeft') + c('Label on the right', 'bannerRight') +
        c('Caption', 'bannerNote', { wide: true }) + c('Hint', 'bannerHint', { wide: true }) + '</div>' +
        '<p class="h3">Work</p><div class="grid2">' + c('Small label', 'workKicker') + c('Projects shown before “Show all”', 'workCount', { type: 'number' }) + c('Heading', 'workTitle', { wide: true }) + '</div>' +
        '<p class="h3">Experience</p><div class="grid2">' + c('Small label', 'expKicker') + c('Roles shown before “Show all”', 'expCount', { type: 'number' }) + c('Heading', 'expTitle', { wide: true }) + '</div>' +
        '<p class="h3">Skills</p><div class="grid2">' + c('Small label', 'skillsKicker') + c('Heading', 'skillsTitle') + '</div>' +
        '<p class="h3">Contact</p><div class="grid2">' + c('Heading', 'contactTitle') + c('Text', 'contactText', { wide: true, rows: 2 }) + '</div>' +
        '<p class="h3">Footer</p><div class="grid2">' + c('Text before your name', 'footer') + '</div>';
    }
    if (tab === 'projects') {
      return '<p class="notice">Company policy: do not upload Figma links or screenshots of iZam screens. Covers are for personal or EYouth work only. Unpublished projects stay hidden from visitors.</p>' +
        '<div class="actions"><button class="btn small primary" data-act="add" data-list="projects">Add project</button></div>' +
        state.projects.map(function (pr, i) { return projCard(pr, i, state.projects.length); }).join('');
    }
    if (tab === 'experience') {
      return '<div class="actions"><button class="btn small primary" data-act="add" data-list="experience">Add role</button></div>' +
        state.experience.map(function (j, i) { return jobCard(j, i, state.experience.length); }).join('');
    }
    var s = '<p class="h3">Numbers under the intro</p>' +
      state.stats.map(function (st, i) {
        return '<div class="statrow">' + field('Value', 'stats.' + i + '.value', st.value) + field('Label', 'stats.' + i + '.label', st.label) +
          '<button class="btn small danger" data-act="del" data-list="stats" data-i="' + i + '">Delete</button></div>';
      }).join('') +
      '<div class="actions"><button class="btn small" data-act="add" data-list="stats">Add number</button></div>' +
      '<p class="h3">Skill groups</p>' +
      state.skills.map(function (g, i) {
        return '<div class="grid2">' + field('Group', 'skills.' + i + '.group', g.group) +
          field('Items, comma separated', 'skills.' + i + '.items', (g.items || []).join(', '), { kind: 'commas' }) + '</div>' +
          '<div class="actions"><button class="btn small danger" data-act="del" data-list="skills" data-i="' + i + '">Delete group</button></div>';
      }).join('') +
      '<div class="actions"><button class="btn small" data-act="add" data-list="skills">Add group</button></div>' +
      '<p class="h3">Education and certifications</p>' +
      field('One per line', 'credentials', (state.credentials || []).join('\n'), { wide: true, rows: 6, kind: 'lines' });
    return s;
  }

  function dashHTML() {
    var tabs = [['profile', 'Profile'], ['text', 'Page text'], ['projects', 'Projects'], ['experience', 'Experience'], ['skills', 'Skills & numbers']];
    return '<header class="bar"><div class="wrap barin"><strong class="brand">Dashboard</strong>' +
      '<span class="status" id="status" role="status"></span><span class="spacer"></span>' +
      '<button class="btn small" data-act="site">View site</button>' +
      (canPublish ? '<button class="btn small primary" id="pub" data-act="publish">Publish changes</button>' : '') +
      '</div></header><main class="wrap dash"><p class="note" id="note" role="status" aria-live="polite">Changes appear on the live page only after you press Publish changes.</p>' +
      '<div class="tabs" role="tablist">' + tabs.map(function (t) {
        return '<button role="tab" aria-selected="' + (tab === t[0]) + '" class="tab' + (tab === t[0] ? ' on' : '') + '" data-act="tab" data-tab="' + t[0] + '">' + t[1] + '</button>';
      }).join('') + '</div><div class="panel">' + panel() + '</div></main>';
  }

  /* ---------- render + state ---------- */
  function updateStatus() {
    var s = $('#status'); if (s) s.textContent = dirty ? 'Unsaved changes' : 'All changes published';
    var b = $('#pub'); if (b) b.disabled = !dirty;
  }
  function note(t) { var n = $('#note'); if (n) n.textContent = t; }
  function markDirty() { dirty = true; updateStatus(); }


  /* ---------- motion: banner sort loop, scroll reveal, active nav ---------- */
  var flowTimer = null, io = null, navIo = null;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function motion() {
    clearTimeout(flowTimer);
    if (io) io.disconnect();
    if (navIo) navIo.disconnect();
    if (reduce || !('IntersectionObserver' in window)) { document.documentElement.classList.remove('anim'); startViz(); return; }
    document.documentElement.classList.add('anim');

    // reveal on scroll
    var items = root.querySelectorAll('.kicker, .block h2, .about, .stat, .entry, .job, .scard, .creds, .cta .sub, .cta .mailrow, .cta .links, .stage, .phero, .overview, .cs-media figure, .cs-text, .pnext');
    io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    items.forEach(function (el) {
      el.classList.add('rv');
      var sib = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
      if (/stat|entry|scard|job/.test(el.className) || el.tagName === 'FIGURE') el.style.transitionDelay = Math.min(sib, 5) * 80 + 'ms';
      io.observe(el);
    });

    // active link in the nav
    var links = root.querySelectorAll('.bar nav a');
    navIo = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var id = e.target.id;
        links.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    root.querySelectorAll('#top, #about, #work, #experience, #skills, #contact').forEach(function (s) { navIo.observe(s); });
    var sbtn = root.querySelectorAll('.snav button');
    if (sbtn.length) {
      var spy = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) sbtn.forEach(function (b) { b.classList.toggle('on', b.dataset.to === e.target.id); }); });
      }, { rootMargin: '-40% 0px -55% 0px' });
      root.querySelectorAll('.cs').forEach(function (s) { spy.observe(s); });
      var oldNav = navIo; navIo = { disconnect: function () { oldNav.disconnect(); spy.disconnect(); } };
    }

    startViz();
  }


  /* ---------- banner: drag a line across one tangled thread and it becomes an interface ---------- */
  var viz = null;
  function startViz() {
    if (viz) { viz.stop(); viz = null; }
    var fig = root.querySelector('.viz'); if (!fig) return;
    var stage = fig.querySelector('.vstage'), cv = fig.querySelector('canvas'), handle = fig.querySelector('.handle');
    var ctx = cv.getContext('2d'); if (!ctx) return;
    var N = 1400, TAU = Math.PI * 2, W = 1, H = 1, raf = 0, running = true, visible = true;
    var cs = getComputedStyle(document.documentElement);
    var C_MUT = cs.getPropertyValue('--muted').trim() || '#9396AD';
    var C_ACC = cs.getPropertyValue('--accent').trim() || '#7B82FE';
    var C_INK = cs.getPropertyValue('--ink').trim() || '#ECEDF5';
    var chaos = [], order = [];   // order[i] = [x, y, penUp, tone]  tone 0 ink, 1 accent

    function scribble() {
      var o = [];
      for (var i = 0; i < N; i++) {
        var t = i / N;
        o.push([0.5 + 0.34 * Math.sin(TAU * 5 * t + 0.7) + 0.09 * Math.sin(TAU * 17 * t) + 0.04 * Math.cos(TAU * 31 * t),
                0.5 + 0.30 * Math.sin(TAU * 4 * t) + 0.10 * Math.cos(TAU * 13 * t) + 0.05 * Math.sin(TAU * 29 * t + 1)]);
      }
      return o;
    }
    function interfacePath() {
      var segs = [], ar = W / H;
      function rect(x0, y0, x1, y1, tone) { segs.push({ pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], tone: tone }); }
      function line(x0, y0, x1, y1, tone) { segs.push({ pts: [[x0, y0], [x1, y1]], tone: tone }); }
      function hatch(x0, y0, x1, y1, rows, tone) { var p = []; for (var r = 0; r <= rows; r++) { var y = y0 + (y1 - y0) * r / rows; p.push(r % 2 ? [x1, y] : [x0, y]); p.push(r % 2 ? [x0, y] : [x1, y]); } segs.push({ pts: p, tone: tone }); }
      rect(0.08, 0.08, 0.92, 0.92, 0);                       // window
      line(0.08, 0.2, 0.92, 0.2, 0);                         // top bar
      line(0.12, 0.14, 0.2, 0.14, 0); line(0.74, 0.14, 0.88, 0.14, 0);
      line(0.12, 0.31, 0.5, 0.31, 0); line(0.12, 0.37, 0.36, 0.37, 0);   // headline + sub
      [0.12, 0.395, 0.67].forEach(function (x, k) {            // three cards
        rect(x, 0.46, x + 0.21, 0.74, k === 1 ? 1 : 0);
        line(x + 0.025, 0.53, x + 0.13, 0.53, k === 1 ? 1 : 0);
        line(x + 0.025, 0.58, x + 0.17, 0.58, 0);
      });
      hatch(0.12, 0.8, 0.3, 0.86, 6, 1);                     // primary button
      var L = 0, lens = segs.map(function (s) { var l = 0; for (var i = 1; i < s.pts.length; i++) { var dx = (s.pts[i][0] - s.pts[i - 1][0]) * ar, dy = s.pts[i][1] - s.pts[i - 1][1]; l += Math.sqrt(dx * dx + dy * dy); } L += l; return l; });
      var o = [];
      segs.forEach(function (s, si) {
        var n = Math.max(6, Math.round(N * lens[si] / L)), per = [], tot = 0;
        for (var i = 1; i < s.pts.length; i++) { var dx = (s.pts[i][0] - s.pts[i - 1][0]) * ar, dy = s.pts[i][1] - s.pts[i - 1][1]; per.push(Math.sqrt(dx * dx + dy * dy)); tot += per[i - 1]; }
        for (var m = 0; m < n; m++) {
          var d = tot * m / (n - 1), e = 0;
          while (e < per.length - 1 && d > per[e]) { d -= per[e]; e++; }
          var f = per[e] ? Math.min(1, d / per[e]) : 0, A = s.pts[e], B = s.pts[e + 1];
          o.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, m === 0 ? 1 : 0, s.tone]);
        }
      });
      while (o.length > N) o.pop();
      while (o.length < N) { var q = o[o.length - 1]; o.push([q[0], q[1], 0, q[3]]); }
      return o;
    }
    function build() {
      var r = cv.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, r.width); H = Math.max(1, r.height);
      cv.width = Math.round(W * d); cv.height = Math.round(H * d); ctx.setTransform(d, 0, 0, d, 0, 0);
      chaos = scribble(); order = interfacePath();
    }

    var pos = 0, target = 0, dragging = false, idleUntil = 0, dir = 1, holdUntil = 0, t = 0;
    function smooth(e0, e1, x) { x = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return x * x * (3 - 2 * x); }
    function draw(now) {
      t = now / 1000;
      ctx.clearRect(0, 0, W, H);
      var band = 0.12, hx = pos * (1 + band) - band / 2;   // let the sweep fully clear both edges
      ctx.lineWidth = 1.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      var prev = null, prevTone = -1, prevK = -1;
      for (var i = 0; i < N; i++) {
        var o = order[i], c = chaos[i];
        var k = smooth(o[0] - band / 2, o[0] + band / 2, hx);       // 1 = settled
        var jx = (1 - k) * Math.sin(t * 1.3 + i * 0.07) * 0.006, jy = (1 - k) * Math.cos(t * 1.1 + i * 0.05) * 0.006;
        var hc = Math.max(0, Math.min(1, hx)), cx = hc + c[0] * (1 - hc);   // the knot is squeezed into the space still left
        var x = (cx + (o[0] - cx) * k + jx) * W, y = (c[1] + (o[1] - c[1]) * k + jy) * H;
        var pen = o[2] && k > 0.5;
        if (prev && !pen) {
          var kk = Math.min(k, prevK), tone = kk > 0.5 ? (o[3] ? 1 : 0) : 2;
          if (tone !== prevTone) { if (prevTone !== -1) ctx.stroke(); ctx.beginPath(); ctx.moveTo(prev[0], prev[1]);
            ctx.strokeStyle = tone === 1 ? C_ACC : tone === 0 ? C_INK : C_MUT; ctx.globalAlpha = tone === 2 ? 0.55 : 0.95; prevTone = tone; }
          ctx.lineTo(x, y);
        } else { if (prevTone !== -1) ctx.stroke(); prevTone = -1; }
        prev = [x, y]; prevK = k;
      }
      if (prevTone !== -1) ctx.stroke();
      ctx.globalAlpha = 1;
      var px = Math.max(0, Math.min(1, hx)) * 100;
      handle.style.left = px + '%';
      handle.setAttribute('aria-valuenow', String(Math.round(pos * 100)));
      fig.classList.toggle('done', pos > 0.97);
    }
    function step(now) {
      if (!running) return;
      if (visible && !document.hidden) {
        if (!dragging && now > idleUntil && !reduce) {
          if (now > holdUntil) {
            target += dir * 0.0042;
            if (target >= 1) { target = 1; dir = -1; holdUntil = now + 2600; }
            if (target <= 0) { target = 0; dir = 1; holdUntil = now + 1200; }
          }
        }
        pos += (target - pos) * (dragging ? 0.35 : 0.12);
        draw(now);
      }
      raf = requestAnimationFrame(step);
    }
    function setFromEvent(e) { var r = stage.getBoundingClientRect(); target = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); }
    function down(e) { dragging = true; stage.classList.add('grab'); setFromEvent(e); try { stage.setPointerCapture(e.pointerId); } catch (x) {} }
    function move(e) { if (dragging) setFromEvent(e); }
    function up() { if (!dragging) return; dragging = false; stage.classList.remove('grab'); idleUntil = performance.now() + 4000; dir = target > 0.5 ? 1 : -1; }
    function key(e) {
      var d = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : e.key === 'End' ? 1 : e.key === 'Home' ? -1 : 0;
      if (!d) return; e.preventDefault(); target = Math.min(1, Math.max(0, target + d)); idleUntil = performance.now() + 5000;
    }
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    handle.addEventListener('keydown', key);

    build();
    if (reduce) { pos = target = 1; draw(0); }
    raf = requestAnimationFrame(step);
    var ro = ('ResizeObserver' in window) ? new ResizeObserver(function () { build(); }) : null;
    if (ro) ro.observe(cv);
    var vio = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }) : null;
    if (vio) vio.observe(cv);
    viz = { stop: function () { running = false; cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (vio) vio.disconnect(); } };
  }

  function render(keepScroll) {
    var y = window.scrollY;
    var pr = mode === 'dash' ? null : currentCase(); lastCase = pr;
    root.innerHTML = (mode === 'dash' && canEdit) ? dashHTML() : pr ? caseHTML(pr) : siteHTML();
    root.classList.remove('entering'); void root.offsetWidth; if (!reduce) root.classList.add('entering');
    if (mode === 'dash') { updateStatus(); if (viz) { viz.stop(); viz = null; } } else { tick(); motion(); }
    window.scrollTo(0, keepScroll ? y : 0);
  }

  function getPath(path) {
    var keys = path.split('.'), o = state;
    for (var i = 0; i < keys.length; i++) { if (o == null) return undefined; o = o[keys[i]]; }
    return o;
  }
  function currentCase() {
    var m = /^#p\/([\w-]+)$/.exec(location.hash || ''); if (!m) return null;
    var pr = state.projects.filter(function (x) { return x.id === m[1]; })[0];
    return pr && (pr.published || canEdit) ? pr : null;
  }
  var lastCase = null;
  window.addEventListener('hashchange', function () {
    if (mode === 'dash') return;
    var pr = currentCase(), h = location.hash;
    if (pr || lastCase) {
      root.classList.add('leaving');
      setTimeout(function () {
        root.classList.remove('leaving');
        render(false);
        if (!pr && h && h.length > 1) { var el = document.getElementById(h.slice(1)); if (el) el.scrollIntoView(); }
      }, reduce ? 0 : 220);
    }
  });

  function setPath(path, value) {
    var keys = path.split('.'), o = state;
    for (var i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
  }

  var NEW = {
    projects: function () { return { id: uid(), title: 'New project', org: '', role: '', year: '', domain: '', summary: '', problem: '', decisions: [], outcome: '', tags: [], cover: '', link: '', sections: [], published: false }; },
    experience: function () { return { id: uid(), org: '', role: 'New role', period: '', bullets: [] }; },
    stats: function () { return { value: '', label: '' }; },
    skills: function () { return { group: 'New group', items: [] }; }
  };

  async function shrink(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
    var bmp = await createImageBitmap(file);
    var s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    var c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    var keepAlpha = file.type !== 'image/jpeg';   // PNG / WebP may carry a transparent background
    return new Promise(function (res) {
      c.toBlob(function (b) {
        if (b && (!keepAlpha || b.type === 'image/webp')) return res(b);
        if (keepAlpha) return c.toBlob(function (p2) { res(p2 || file); }, 'image/png');
        res(file);
      }, keepAlpha ? 'image/webp' : 'image/jpeg', 0.88);
    });
  }

  async function publish() {
    var a = await use('artifact');
    if (!a) { note('Publishing is not available in this view.'); return; }
    var btn = $('#pub'); if (btn) btn.disabled = true;
    note('Publishing…');
    try {
      await a.publish(buildDocument());
      dirty = false; note('Published.');
    } catch (err) {
      var c = err && err.code;
      note(c === 'conflict' ? 'A newer version was published first. The page is reloading to it, and your last edit was not saved.' :
        (c === 'not_writer' || c === 'not_granted') ? 'This view is read-only, so changes cannot be published.' :
        c === 'too_large' ? 'The page is too large to publish. Remove an image and try again.' :
        c === 'rate_limited' ? 'Publishing too often. Wait a moment, then try again.' :
        'Publishing failed. Try again in a moment.');
      updateStatus();
    }
  }

  async function copyEmail(btn) {
    try { await navigator.clipboard.writeText(state.profile.email); btn.textContent = 'Copied'; }
    catch (e) {
      var r = document.createRange(); r.selectNodeContents($('#mail'));
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = 'Press Ctrl+C';
    }
    setTimeout(function () { btn.textContent = 'Copy email'; }, 1800);
  }

  root.addEventListener('input', function (e) {
    var t = e.target, k = t.dataset && t.dataset.k;
    if (!k) return;
    var v = t.type === 'checkbox' ? t.checked : t.value;
    if (t.dataset.kind === 'lines') v = toLines(v);
    else if (t.dataset.kind === 'commas') v = toCommas(v);
    setPath(k, v); markDirty();
    var card = t.closest('details');
    if (card && /^projects\.\d+\.title$/.test(k)) card.querySelector('.ptitle').textContent = v || 'Untitled';
    if (card && /^projects\.\d+\.published$/.test(k)) {
      var st = card.querySelector('.pstate'); st.textContent = v ? 'Published' : 'Draft'; st.className = 'pstate ' + (v ? 'live' : 'draft');
    }
  });

  root.addEventListener('toggle', function (e) {
    var d = e.target;
    if (d.dataset && d.dataset.card) { if (d.open) openCards.add(d.dataset.card); else openCards.delete(d.dataset.card); }
  }, true);

  root.addEventListener('change', async function (e) {
    var t = e.target;
    if (!(t.matches && t.matches('input[type=file][data-up]'))) return;
    var f = t.files && t.files[0]; if (!f) return;
    var assets = await use('assets');
    if (!assets) { note('Image uploads are not available in this view.'); return; }
    try {
      note('Uploading…');
      var blob = await shrink(f);
      var r = await assets.upload(blob, { type: blob.type });
      setPath(t.dataset.up, r.id); markDirty(); render(true); note('Image added. Press Publish changes to put it on the site.');
    } catch (err) {
      note('Upload failed (' + ((err && err.code) || 'error') + '). Try a smaller PNG or JPEG.');
    }
  });

  root.addEventListener('click', function (e) {
    var nl = e.target.closest('.bar nav a'); if (nl) { var br = nl.closest('.bar'); if (br) br.classList.remove('open'); }
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.dataset.act, list = b.dataset.list, i = Number(b.dataset.i);
    if (act === 'dash') { mode = 'dash'; render(); }
    else if (act === 'site') { mode = 'site'; render(); }
    else if (act === 'tab') { tab = b.dataset.tab; render(); }
    else if (act === 'publish') { publish(); }
    else if (act === 'copy') { copyEmail(b); }
    else if (act === 'theme') { var d = document.documentElement; var cur = d.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); var n = cur === 'light' ? 'dark' : 'light'; d.dataset.theme = n; try { localStorage.setItem('theme', n); } catch (e) {} }
    else if (act === 'add') {
      if (/\.sections$/.test(list)) { var parent = getPath(list.replace(/\.sections$/, '')); if (!parent.sections) parent.sections = []; if (parent.sections.length >= 3) return; parent.sections.push({ title: '', text: '', layout: 'pair', before: '', after: '', image: '' }); markDirty(); render(true); return; }
      var item = NEW[list](); state[list].push(item); if (item.id) openCards.add((list === 'projects' ? 'p:' : 'e:') + item.id);
      markDirty(); render(true);
    }
    else if (act === 'up' || act === 'down') {
      var j = act === 'up' ? i - 1 : i + 1, arr = getPath(list);
      if (j < 0 || j >= arr.length) return;
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp; markDirty(); render(true);
    }
    else if (act === 'del') {
      if (!b.classList.contains('armed')) {
        b.classList.add('armed'); var old = b.textContent; b.textContent = 'Click again to delete';
        setTimeout(function () { b.classList.remove('armed'); b.textContent = old; }, 3000); return;
      }
      getPath(list).splice(i, 1); markDirty(); render(true);
    }
    else if (act === 'menu') { var bar = b.closest('.bar'), open = !bar.classList.contains('open'); bar.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); }
    else if (act === 'more') {
      var w = b.dataset.what, wasOpen = expanded[w]; expanded[w] = !wasOpen; render(true);
      if (wasOpen) { var sec = document.getElementById(w === 'work' ? 'work' : 'experience'); if (sec) sec.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
    }
    else if (act === 'layout') { setPath(b.dataset.path, b.dataset.v); markDirty(); render(true); }
    else if (act === 'goto') { var el = document.getElementById(b.dataset.to); if (el) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); }
    else if (act === 'clear') { setPath(b.dataset.path, ''); markDirty(); render(true); }
  });

  /* ---------- start: render at rest, then light up the owner dashboard ---------- */
  render(true);
  (async function () {
    var u = await use('user');
    if (!u) return;
    var ok = (await u.canEdit()) || (await u.isOwner());
    if (!ok) return;
    var a = await use('artifact');
    canEdit = true; canPublish = !!a;
    render(true);
  })();
})();
