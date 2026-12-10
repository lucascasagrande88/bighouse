const chapterOrder = ['styleframes', 'pieces', 'process'];
const language = {
  es: {
    styleframes: 'Styleframes', pieces: 'Piezas', process: 'Proceso', film: 'Video',
    navigate: 'Contenido del caso', frames: 'Fotogramas del film', archive: 'Material complementario de Behance',
    enlarge: 'Ampliar', next: 'Proyecto siguiente', previous: 'Proyecto anterior'
  },
  en: {
    styleframes: 'Styleframes', pieces: 'Deliverables', process: 'Process', film: 'Film',
    navigate: 'Case study contents', frames: 'Film stills', archive: 'Additional material from Behance',
    enlarge: 'Enlarge', next: 'Next project', previous: 'Previous project'
  }
};

const stageById = {
  styleframes: 'styleframes',
  'styleframes-behance': 'styleframes',
  'desarrollo-visual-archivo': 'process',
  'storyboard-original': 'process'
};

function escape(value) {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}

const visualStage = {
  'cctv-esports': 'process',
  creepshow: 'process',
  lamicell: 'styleframes',
  'youtopia-vitacura': 'styleframes'
};

function subsection(html, strings, slug) {
  const id = html.match(/<section[^>]+\bid="([^"]+)"/)?.[1];
  let block = html.replace(/<h2([^>]*)>([\s\S]*?)<\/h2>/, (_, attrs, title) => (
    '<h3' + attrs + '>' + (id === 'seleccion-visual' && /La imagen, en detalle|The image, in detail/.test(title) ? strings.frames : title) + '</h3>'
  ));
  if (id === 'seleccion-visual') {
    block = block.replace(/<p>Composición, luz y materialidad en una selección de imágenes del proyecto\.<\/p>/, '')
      .replace(/<p>Composition, light and materiality in a selection of project images\.<\/p>/, '');
  }
  return {id, html:block, stage:stageById[id] ?? (id === 'seleccion-visual' ? visualStage[slug] : undefined) ?? 'pieces'};
}

function figure(item, lang, zoom) {
  const label = escape(item.caption[lang]);
  const source = escape(item.src);
  const layout = item.wide ? ' casework-wide' : '';
  const dimensions = ' width="' + item.w + '" height="' + item.h + '"';
  if (item.type === 'video') {
    const anchor = item.id ? ' id="' + escape(item.id) + '"' : '';
    return '<figure class="casework-item casework-motion"' + anchor + '>' +
      '<video controls playsinline preload="none" poster="' + escape(item.poster) + '" aria-label="' + label + '"' + dimensions + '>' +
      '<source src="' + source + '" type="video/mp4"></video><figcaption>' + label + '</figcaption></figure>';
  }
  const img = '<img src="' + source + '" alt="' + label + '"' + dimensions + ' loading="lazy" decoding="async">';
  const picture = zoom
    ? '<button class="art-button" type="button" data-art="' + source + '" data-title="' + label + '" aria-label="' + language[lang].enlarge + ' ' + label + '">' + img + '</button>'
    : '<a href="' + source + '">' + img + '</a>';
  return '<figure class="casework-item' + layout + '">' + picture + '<figcaption>' + label + '</figcaption></figure>';
}

function gallery(media, lang, zoom = true) {
  const stills = media.filter(item => item.type === 'image').map(item => figure(item, lang, zoom));
  const clips = media.filter(item => item.type === 'video').map(item => figure(item, lang, zoom));
  return (stills.length ? '<div class="casework-grid">' + stills.join('\n') + '</div>' : '') +
    (clips.length ? '<div class="casework-films">' + clips.join('\n') + '</div>' : '');
}

function storyboard(steps, lang) {
  if (!steps?.length) return '';
  return '<ol class="casework-storyboard">' + steps.map(step =>
    '<li><h3>' + escape(step.title[lang]) + '</h3><p>' + escape(step.description[lang]) + '</p></li>'
  ).join('') + '</ol>';
}

function dossier(externalArchive, lang) {
  const strings = language[lang];
  if (!externalArchive) return '';
  return '<details class="casework-archive shell" id="material-behance"><summary>' + strings.archive + '</summary>' +
    externalArchive.replace(/\s+id="material-behance"/, '').replace(/<h2([^>]*)>/, '<h3$1>').replace('</h2>', '</h3>') +
    '</details>';
}

function indexLinks(chapters, lang) {
  const strings = language[lang];
  const items = [['film', strings.film], ...chapters.map(({stage}) => [stage, strings[stage]])];
  return '<nav class="casework-nav shell" aria-label="' + strings.navigate + '">' +
    items.map(([key,title]) => '<a href="#case-' + key + '">' + title + ' <span aria-hidden="true">↘</span></a>').join('') + '</nav>';
}

function rankedPager(original, slug, rank, titles, lang) {
  const i = rank.indexOf(slug);
  if (i < 0) return original;
  const prefix = lang === 'en' ? '/en' : '';
  const s = language[lang];
  const prev = rank[(i + rank.length - 1) % rank.length];
  const next = rank[(i + 1) % rank.length];
  const item = (id,text) => '<a href="' + prefix + '/work/' + id + '/"><small>' + text +
    '</small><strong>' + escape(titles[id] || id) + '</strong></a>';
  return original.replace(/(<nav[^>]*>)[\s\S]*?(<\/nav>)/, (_,start,end) => (
    start + item(prev,'← ' + s.previous) + item(next,s.next + ' →') + end
  ));
}

export function editCasePage(html, slug, lang, editorial, rank) {
  const strings = language[lang];
  const head = html.match(/<header class="case-head shell">[\s\S]*?<\/header>/);
  const film = html.match(/<section(?: id="case-film")? class="case-media"[^>]*>[\s\S]*?<\/section>/);
  const credits = html.match(/<section class="case-body shell">[\s\S]*?<\/section>/);
  const pager = html.match(/<nav class="case-pager shell"[^>]*>[\s\S]*?<\/nav>/);
  if (!head || !film || !credits || !pager) throw new Error('Unexpected case study markup: ' + slug);
  const beforePager = html.slice(head.index + head[0].length, pager.index);
  const archive = beforePager.match(/<section class="section shell portfolio-case-archive"[^>]*>[\s\S]*?<\/section>/)?.[0];
  const sections = [...beforePager.matchAll(/<section class="case-section shell"[^>]*>[\s\S]*?<\/section>/g)].map(([block]) => subsection(block, strings, slug));
  const content = editorial.cases[slug] || {};
  const chapters = chapterOrder.flatMap(stage => {
    const sectionsInStage = sections.filter(section => section.stage === stage);
    const additions = content[stage];
    if (!sectionsInStage.length && !additions) return [];
    const note = additions?.intro?.[lang];
    const markup = '<section class="casework-chapter casework-' + stage + '" id="case-' + stage + '" aria-labelledby="case-title-' + stage + '">' +
      '<div class="casework-heading shell"><h2 id="case-title-' + stage + '">' + strings[stage] + '</h2>' +
      (note ? '<p>' + escape(note) + '</p>' : '') + '</div>' +
      (additions ? '<div class="shell casework-curated">' + storyboard(additions.steps,lang) + gallery(additions.media,lang) + '</div>' : '') +
      sectionsInStage.map(section => section.html).join('\n') + '</section>';
    return [{stage,markup}];
  });
  const archiveLink = dossier(archive, lang);
  const filmBlock = film[0].replace('<section class="case-media"', '<section id="case-film" class="case-media"');
  const casePage = [head[0], filmBlock, indexLinks(chapters,lang), ...chapters.map(({markup}) => markup),
    archiveLink, credits[0], rankedPager(pager[0],slug,rank,editorial.titles[lang],lang)].join('\n');
  return html.slice(0,head.index) + casePage + html.slice(pager.index + pager[0].length);
}


export function editMirandaPage(html, lang, process) {
  const article = /(<article class="show show-miranda" id="miranda"[^>]*>[\s\S]*?)(<\/article>)/;
  const prior = /<section class="casework-wow" id="miranda-process"[^>]*>[\s\S]*?<\/section>/;
  if (!article.test(html)) throw new Error('Miranda case markup changed');
  const expanded = '<section class="casework-wow" id="miranda-process" aria-labelledby="miranda-process-title">' +
    '<h4 id="miranda-process-title">' + language[lang].process + '</h4><p>' + escape(process.intro[lang]) +
    '</p>' + gallery(process.media, lang, false) + '</section>';
  return html.replace(article, (_, show, end) => show.replace(prior, '') + expanded + end);
}
