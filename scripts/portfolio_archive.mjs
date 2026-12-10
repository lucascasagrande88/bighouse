import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {editCasePage, editMirandaPage} from './portfolio_case.mjs';

const copy = {
  es: {
    brands: 'Marcas en el portfolio', brandNote: 'Proyectos realizados con estudios, agencias y equipos de producción.',
    previous: 'Marcas anteriores', next: 'Marcas siguientes', pause: 'Pausar movimiento', resume: 'Reanudar movimiento', archive: 'Archivo de Behance',
    archiveIntro: 'Identidades de canal, publicidad y obra personal. Abrí cada proyecto para ver imágenes y films de la publicación original.',
    all: 'Ver todos los proyectos del archivo', original: 'Proyecto en Behance', fullCase: 'Ver el caso completo',
    film: 'Ver en Vimeo', gif: 'Ver GIF animado', visual: 'Imagen del proyecto', close: 'Cerrar', open: 'Abrir',
    caseTitle: 'Material de archivo', caseNav: 'Archivo de Behance', browse: 'Explorar el archivo de Behance',
    videoLabel: 'Video del proyecto', fullFilm: 'Ver film completo', driveFilm: 'Abrir el film en Drive'
  },
  en: {
    brands: 'Brands in the portfolio', brandNote: 'Projects made with studios, agencies and production teams.',
    previous: 'Previous brands', next: 'Next brands', pause: 'Pause motion', resume: 'Resume motion', archive: 'Behance archive',
    archiveIntro: 'Broadcast identities, advertising and personal work. Open a project to see images and films from its original publication.',
    all: 'See every project in the archive', original: 'Project on Behance', fullCase: 'View the full case study',
    film: 'Watch on Vimeo', gif: 'View animated GIF', visual: 'Project image', close: 'Close', open: 'Open',
    caseTitle: 'From the archive', caseNav: 'Behance archive', browse: 'Explore the Behance archive',
    videoLabel: 'Project video', fullFilm: 'Watch the full film', driveFilm: 'Open the film in Drive'
  }
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function localize(path, lang) {
  return (lang === 'en' ? '/en' : '') + path;
}

function imageTag(image, alt) {
  const dimensions = image.w > 0 && image.h > 0 ? ' width="' + image.w + '" height="' + image.h + '"' : '';
  return '<img src="' + escapeHtml(image.src) + '" alt="' + escapeHtml(alt) + '"' + dimensions + ' loading="lazy" decoding="async">';
}

function link(url, text) {
  return '<a href="' + escapeHtml(url) + '">' + escapeHtml(text) + ' <span aria-hidden="true">↗</span></a>';
}

function carousel(brands, marks, lang) {
  const t = copy[lang];
  const routes = new Map(brands.map(brand => [brand.name, brand.path]));
  const cards = Object.entries(marks).map(([name, mark]) => {
    if (!routes.has(name)) throw new Error('Missing project link for ' + name);
    const label = escapeHtml(name);
    const content = imageTag(mark, name) + '<span data-brand-fallback hidden>' + label + '</span>';
    return '<li class="portfolio-brand"><a href="' + escapeHtml(localize(routes.get(name), lang)) + '" aria-label="' + label + '">' + content + '</a></li>';
  });
  return '<section class="portfolio-brands shell" id="marcas" aria-labelledby="portfolio-brands-title" data-brand-reel>\n' +
    '<div class="portfolio-brands-head"><div><h2 id="portfolio-brands-title">' + t.brands + '</h2><p>' + t.brandNote + '</p></div>' +
    '<div class="portfolio-brand-controls" hidden><button type="button" data-brand-step="-1" aria-controls="portfolio-brand-track" aria-label="' + t.previous + '">←</button>' +
    '<button type="button" data-brand-step="1" aria-controls="portfolio-brand-track" aria-label="' + t.next + '">→</button>' +
    '<button type="button" data-brand-motion data-pause="' + t.pause + '" data-resume="' + t.resume +
    '" aria-pressed="false" aria-label="' + t.pause + '">Ⅱ</button></div></div>\n' +
    '<ul id="portfolio-brand-track" class="portfolio-brand-track" aria-label="' + t.brands + '">' + cards.join('') + '</ul></section>';
}

function gallery(p, images, lang) {
  const t = copy[lang];
  if (!images.length) return '';
  return '<div class="portfolio-archive-gallery">' + images.map((image, index) =>
    '<a href="' + escapeHtml(image.src) + '" aria-label="' + escapeHtml(p.title + ' · ' + t.visual + ' ' + (index + 1)) + '">' +
    imageTag(image, p.title + ' · ' + t.visual + ' ' + (index + 1)) + '</a>'
  ).join('\n') + '</div>';
}

function video(p, lang) {
  const t = copy[lang];
  if (p.embed) {
    return '<div class="portfolio-archive-loop">' + imageTag(p.loop, p.title + ' · ' + t.gif) + '</div>' +
      '<details class="portfolio-archive-film"><summary>' + t.fullFilm + '</summary>' +
      '<iframe src="' + escapeHtml(p.embed) + '" title="' + escapeHtml(p.title + ' · ' + t.videoLabel) +
      '" loading="lazy" allowfullscreen></iframe><p>' + link(p.filmUrl, t.driveFilm) + '</p></details>';
  }
  if (!p.video) return '';
  return '<video class="portfolio-archive-video" controls playsinline preload="none" poster="' + escapeHtml(p.media[0].src) +
    '" aria-label="' + escapeHtml(p.title + ' · ' + copy[lang].videoLabel) + '">' +
    '<source src="' + escapeHtml(p.video) + '" type="video/mp4"></video>';
}

function archiveCard(p, lang) {
  const t = copy[lang];
  const links = [
    ...(p.case ? [link(localize('/work/' + p.case + '/', lang), t.fullCase)] : []),
    link(p.url, t.original),
    ...p.embeds.map((url, i) => link(url, t.film + (p.embeds.length > 1 ? ' ' + (i + 1) : ''))),
    ...p.gifs.map((url, i) => link(url, t.gif + (p.gifs.length > 1 ? ' ' + (i + 1) : '')))
  ];
  const intro = p.description?.[lang];
  return '<details class="portfolio-archive-card" id="behance-' + p.id + '">' +
    '<summary><span class="portfolio-archive-cover">' + imageTag(p.media[0], '') + '</span>' +
    '<span class="portfolio-archive-caption"><span>' + escapeHtml(p.title) + '</span><span aria-hidden="true">+</span></span></summary>' +
    '<div class="portfolio-archive-body">' + (intro ? '<p>' + escapeHtml(intro) + '</p>' : '') +
    video(p, lang) + gallery(p, p.media.slice(1), lang) + '<div class="portfolio-archive-links">' + links.join('\n') + '</div></div></details>';
}

function archiveSection(projects, lang) {
  const t = copy[lang];
  const ranked = projects.filter(p => p.featured);
  const rest = projects.filter(p => !p.featured);
  const cards = entries => entries.map(p => archiveCard(p,lang)).join('\n');
  return '<section class="section shell portfolio-archive-block" id="archivo-behance" aria-labelledby="portfolio-archive-title">' +
    '<div class="section-top"><div><h2 id="portfolio-archive-title">' + t.archive + '</h2></div><p>' + t.archiveIntro + '</p></div>\n' +
    '<div class="portfolio-archive-grid">' + cards(ranked) + '</div>\n' +
    '<details class="portfolio-archive-more"><summary>' + t.all + ' <span>' + projects.length + '</span></summary>' +
    '<div class="portfolio-archive-grid">' + cards(rest) + '</div></details></section>';
}

function caseArchive(p, lang) {
  const t = copy[lang];
  const intro = p.description?.[lang];
  return '<section class="section shell portfolio-case-archive" id="material-behance" aria-labelledby="portfolio-case-archive-title">' +
    '<div class="section-top"><div><h2 id="portfolio-case-archive-title">' + t.caseTitle + '</h2></div>' +
    (intro ? '<p>' + escapeHtml(intro) + '</p>' : '') + '</div>\n' +
    video(p, lang) + gallery(p, p.media.filter(image => !image.remote), lang) + '<div class="portfolio-archive-links">' +
    link(p.url, t.original) + link(localize('/work/#behance-' + p.id, lang), t.browse) + '</div></section>';
}

function tiles(html, priority) {
  const map = new Map();
  for (const match of html.matchAll(/<a class="work-tile"[^>]* href="(?:\/en)?\/work\/([^/"]+)\/"[^>]*>[\s\S]*?<\/a>/g)) {
    map.set(match[1], match[0].replace(/<span class="work-num">[^<]*<\/span>/, ''));
  }
  if (map.size < priority.length || priority.some(slug => !map.has(slug))) {
    throw new Error('Could not match the ranked project cards to the work index');
  }
  return [...new Set([...priority, ...map.keys()])].map(slug => map.get(slug));
}

function replaceRequired(html, pattern, replacement) {
  if (!pattern.test(html)) throw new Error('Missing portfolio insertion point: ' + pattern);
  return html.replace(pattern, replacement);
}

function addAssets(html, isCase = false) {
  html = html.replace(/<link rel="stylesheet" href="\/assets\/(?:portfolio-archive|portfolio-case)\.css\?v=\d+">|<script src="\/assets\/(?:portfolio-archive|portfolio-case)\.js\?v=\d+" defer><\/script>/g, '');
  const caseScript = html.includes('class="project-case"')
    ? '<script src="/assets/portfolio-case.js?v=1" defer></script>' : '';
  return replaceRequired(html, /<\/head>/,
    '<link rel="stylesheet" href="/assets/portfolio-archive.css?v=5">' +
    (isCase ? '<link rel="stylesheet" href="/assets/portfolio-case.css?v=3">' : '') + caseScript +
    '<script src="/assets/portfolio-archive.js?v=3" defer></script></head>'
  );
}

const renderedReel = /<section class="portfolio-brands shell"[^>]*>[\s\S]*?<\/section>/;

export function renderPages(pages, data, editorial) {
  const rendered = {};
  const archivedCases = new Map(data.projects.filter(item => item.case).map(item => [item.case, item]));
  for (const lang of ['es','en']) {
    const prefix = lang === 'es' ? '' : 'en/';
    const homePath = prefix + 'index.html';
    const workPath = prefix + 'work/index.html';
    const ordered = tiles(pages[workPath], data.priority);
    const brandStrip = carousel(data.brands, editorial.marks, lang);
    const t = copy[lang];
    let home = replaceRequired(pages[homePath],
      /(<div class="work-grid">)[\s\S]*?(<\/div><div class="section-end">)/,
      (_, start, end) => start + ordered.slice(0, 6).join('\n') + end
    );
    home = renderedReel.test(home) ? home.replace(renderedReel, () => brandStrip) :
      replaceRequired(home, /(<section class="section shell paper" id="artworks">|<section[^>]+id="artworks")/,
        match => brandStrip + '\n' + match);
    rendered[homePath] = addAssets(home);

    let work = replaceRequired(pages[workPath],
      /(<section class="all-grid shell" id="project-grid"[^>]*>)[\s\S]*?(<\/section>)/,
      (_, start, end) => start + ordered.join('\n') + end
    );
    work = work.replace('<main id="main">','<main id="main" class="work-index">');
    if (renderedReel.test(work)) {
      work = work.replace(renderedReel, () => brandStrip);
    } else {
      work = replaceRequired(work, /(<header class="gallery-head shell">[\s\S]+?)(<\/header>)/,
        (_, header, end) => header + '<div class="actions"><a class="btn" href="#archivo-behance">' + t.browse + '</a></div>' + end
      );
      work = replaceRequired(work, /<\/main>/, () => '\n' + brandStrip + '\n' + archiveSection(data.projects, lang) + '\n</main>');
    }
    rendered[workPath] = addAssets(work);


    const wowPath = prefix + 'wow-moments/index.html';
    if (pages[wowPath] && editorial.cases.miranda?.process) {
      rendered[wowPath] = addAssets(editMirandaPage(pages[wowPath], lang, editorial.cases.miranda.process), true);
    }
    for (const slug of data.priority) {
      const path = prefix + 'work/' + slug + '/index.html';
      const project = archivedCases.get(slug);
      let html = pages[path];
      if (!html) continue;
      if (project && !html.includes('class="portfolio-case-archive"') && !html.includes('class="section shell portfolio-case-archive"')) {
        html = replaceRequired(html, /<nav class="case-pager/, match => caseArchive(project, lang) + '\n' + match);
      }
      rendered[path] = addAssets(editCasePage(html, slug, lang, editorial, data.priority), true);
    }
  }
  return rendered;
}

export function writePortfolioPages(root = fileURLToPath(new URL('../', import.meta.url))) {
  const json = path => JSON.parse(readFileSync(resolve(root, 'data', path), 'utf8'));
  const data = json('portfolio-archive.json');
  const editorial = json('case-editorial.json');
  editorial.titles = Object.fromEntries(['es', 'en'].map(lang => [lang,
    Object.fromEntries(json(lang === 'es' ? 'projects.json' : 'projects.en.json').map(p => [p.slug, p.title]))
  ]));
  const paths = ['index.html', 'work/index.html', 'en/index.html', 'en/work/index.html',
    'wow-moments/index.html', 'en/wow-moments/index.html'];
  for (const slug of data.priority) paths.push('work/' + slug + '/index.html', 'en/work/' + slug + '/index.html');
  const pages = Object.fromEntries(paths.map(path => [path, readFileSync(resolve(root, path), 'utf8')]));
  for (const [path, html] of Object.entries(renderPages(pages, data, editorial))) {
    writeFileSync(resolve(root, path), html, 'utf8');
  }
}
