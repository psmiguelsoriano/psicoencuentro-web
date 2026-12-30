#!/usr/bin/env node
/**
 * ============================================================================
 * GENERADOR AUTOMÁTICO SEMANAL DE ARTÍCULOS - BLOG PSICOENCUENTRO
 * ============================================================================
 * Modos de ejecución (Node.js 20+, sin dependencias npm externas):
 *
 *  1) --propose-topics
 *     Busca tendencias/noticias virales de la semana en Chile y genera
 *     3 propuestas distintas en un Issue de GitHub con casillas clicables
 *     para elegir la Opción 1, 2 o 3 — o hacer clic en "Rehacer".
 *
 *  2) (por defecto) Generar / rehacer borrador de artículo
 *     Toma la opción elegida (SELECTED_TOPIC_JSON), un tema manual
 *     (MANUAL_TOPIC) o busca un tema viral automáticamente, obtiene
 *     referencias científicas reales en OpenAlex/CrossRef, redacta el
 *     artículo en el tono cercano de Psicoencuentro (Gemini API) y
 *     actualiza `blog-posts.js` listo para Pull Request (con casillas
 *     de "Rehacer" integradas).
 *
 *  3) --parse-action
 *     Analiza un evento de GitHub (clic en casilla o comentario en Issue/PR)
 *     y escribe los parámetros de la acción solicitada para GitHub Actions.
 *
 *  4) --validate-only / --test-sources / --dry-run
 *     Utilidades de verificación y prueba.
 * ============================================================================
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

async function resolveBlogPostsPath() {
  const candidates = [
    path.join(REPO_ROOT, 'psicoencuentro_web', 'blog-posts.js'),
    path.join(REPO_ROOT, 'blog-posts.js'),
  ];
  for (const candidate of candidates) {
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // probar siguiente ubicación
    }
  }
  throw new Error(
    'No se encontró blog-posts.js ni en psicoencuentro_web/blog-posts.js ni en la raíz del repositorio.'
  );
}

const DEFAULT_AUTHOR = 'Equipo Clínico Psicoencuentro';
const PREFERRED_MODELS = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
];
let cachedWorkingModel = null;
let cachedDiscoveredModels = null;

const USER_AGENT =
  'PsicoencuentroBlogBot/1.1 (+https://psicoencuentro.cl; mailto:psicoencuentrocentro@gmail.com)';

const SPANISH_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const RSS_FEEDS = [
  {
    name: 'Google Trends Chile (Tendencias Virales)',
    url: 'https://trends.google.com/trending/rss?geo=CL',
  },
  {
    name: 'Google News Chile — Salud Mental y Psicología',
    url: 'https://news.google.com/rss/search?q=(%22salud+mental%22+OR+psicolog%C3%ADa+OR+ansiedad+OR+estr%C3%A9s+OR+bienestar+OR+neurociencia)+when:7d&hl=es-419&gl=CL&ceid=CL:es-419',
  },
  {
    name: 'Google News Chile — Virales, Redes y Sociedad',
    url: 'https://news.google.com/rss/search?q=(viral+OR+%22redes+sociales%22+OR+tendencia+OR+crianza+OR+trabajo+OR+relaciones)+when:7d&hl=es-419&gl=CL&ceid=CL:es-419',
  },
];

const PROPOSALS_META_TAG = 'PSICOENCUENTRO_PROPOSALS_JSON';
const PR_META_TAG = 'PSICOENCUENTRO_PR_META';

// ----------------------------------------------------------------------------
// Utilidades generales
// ----------------------------------------------------------------------------

function getChileDateInfo(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value || String(now.getFullYear());
  const monthNum = Number(parts.find((p) => p.type === 'month')?.value || now.getMonth() + 1);
  const day = parts.find((p) => p.type === 'day')?.value || String(now.getDate()).padStart(2, '0');

  return {
    isoDate: `${year}-${String(monthNum).padStart(2, '0')}-${day}`,
    displayDate: `${SPANISH_MONTHS[monthNum - 1]} ${year}`,
    year: Number(year),
  };
}

function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 58)
    .replace(/-+$/g, '');
}

function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function encodeMetadataComment(tag, obj) {
  const b64 = Buffer.from(JSON.stringify(obj), 'utf8').toString('base64');
  return `<!-- ${tag}:${b64} -->`;
}

function decodeMetadataComment(markdown, tag) {
  const regex = new RegExp(`<!--\\s*${tag}:([A-Za-z0-9+/=]+)\\s*-->`);
  const match = String(markdown || '').match(regex);
  if (!match) return null;
  try {
    return JSON.parse(Buffer.from(match[1], 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

async function readJsonFromEnvOrFile(jsonEnvName, fileEnvName) {
  if (process.env[fileEnvName]) {
    try {
      const content = await fs.readFile(process.env[fileEnvName], 'utf8');
      if (content.trim()) return JSON.parse(content);
    } catch {
      // ignore if missing
    }
  }
  if (process.env[jsonEnvName]?.trim()) {
    try {
      return JSON.parse(process.env[jsonEnvName]);
    } catch {
      return null;
    }
  }
  return null;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

// ----------------------------------------------------------------------------
// Lectura, validación y escritura segura de blog-posts.js
// ----------------------------------------------------------------------------

function parseBlogPostsFile(rawSource) {
  const marker = 'const BLOG_POSTS =';
  const markerIndex = rawSource.indexOf(marker);
  if (markerIndex === -1) {
    throw new Error('No se encontró `const BLOG_POSTS =` en blog-posts.js');
  }

  const headerComment = rawSource.slice(0, markerIndex);
  const posts = vm.runInNewContext(`${rawSource}\n;BLOG_POSTS;`, {}, {
    filename: 'blog-posts.js',
  });

  if (!Array.isArray(posts)) {
    throw new Error('BLOG_POSTS no es un arreglo válido');
  }

  return {
    headerComment,
    posts,
  };
}

function validatePostSchema(post, indexLabel = 'nuevo artículo') {
  const requiredStrings = ['id', 'title', 'category', 'readTime', 'date', 'author', 'summary'];
  for (const field of requiredStrings) {
    if (typeof post[field] !== 'string' || !post[field].trim()) {
      throw new Error(`Campo obligatorio inválido o vacío en ${indexLabel}: ${field}`);
    }
  }
  if (!/^[a-z0-9-]+$/.test(post.id)) {
    throw new Error(`ID inválido en ${indexLabel}: ${post.id}`);
  }
  if (!Array.isArray(post.content) || post.content.length < 3) {
    throw new Error(`El campo content debe tener al menos 3 párrafos en ${indexLabel}`);
  }
  for (const p of post.content) {
    if (typeof p !== 'string' || !p.trim()) {
      throw new Error(`Párrafo inválido en ${indexLabel}`);
    }
  }
  if (post.references !== undefined) {
    if (!Array.isArray(post.references)) {
      throw new Error(`El campo references debe ser un arreglo en ${indexLabel}`);
    }
    for (const r of post.references) {
      if (typeof r !== 'string' || !r.trim()) {
        throw new Error(`Referencia inválida en ${indexLabel}`);
      }
    }
  }
}

function serializeBlogPostsFile(headerComment, posts) {
  const formattedPosts = posts
    .map((post) => {
      const lines = [
        '  {',
        `    id: ${JSON.stringify(post.id)},`,
        `    title: ${JSON.stringify(post.title)},`,
        `    category: ${JSON.stringify(post.category)},`,
        `    readTime: ${JSON.stringify(post.readTime)},`,
        `    date: ${JSON.stringify(post.date)},`,
        `    author: ${JSON.stringify(post.author)},`,
        `    summary: ${JSON.stringify(post.summary)},`,
        '    content: [',
        ...post.content.map(
          (paragraph, idx) =>
            `      ${JSON.stringify(paragraph)}${idx < post.content.length - 1 ? ',' : ''}`
        ),
        '    ],',
        '    references: [',
        ...(post.references || []).map(
          (ref, idx) =>
            `      ${JSON.stringify(ref)}${idx < (post.references || []).length - 1 ? ',' : ''}`
        ),
        '    ]',
        '  }',
      ];
      return lines.join('\n');
    })
    .join(',\n');

  return `${headerComment}const BLOG_POSTS = [\n${formattedPosts}\n];\n`;
}

// ----------------------------------------------------------------------------
// Etapa 1: Recolección de tendencias y noticias virales (RSS gratuitos)
// ----------------------------------------------------------------------------

function extractRssItems(xmlText, sourceName) {
  const items = [];
  const itemMatches = xmlText.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  for (const itemXml of itemMatches.slice(0, 12)) {
    const titleMatch = itemXml.match(/<title>([\s\S]*?)<\/title>/i);
    const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/i);
    const pubDateMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const newsHeadlineMatch = itemXml.match(/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/i);
    const newsUrlMatch = itemXml.match(/<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/i);
    const trafficMatch = itemXml.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/i);

    const rawTitle = decodeXmlEntities(titleMatch?.[1] || '');
    const relatedNews = decodeXmlEntities(newsHeadlineMatch?.[1] || '');
    const title = relatedNews ? `${rawTitle} — ${relatedNews}` : rawTitle;
    const url = decodeXmlEntities(newsUrlMatch?.[1] || linkMatch?.[1] || '');
    const traffic = decodeXmlEntities(trafficMatch?.[1] || '');
    const pubDate = decodeXmlEntities(pubDateMatch?.[1] || '');

    if (title && title.length >= 6) {
      items.push({
        source: sourceName,
        title,
        url,
        traffic,
        pubDate,
      });
    }
  }

  return items;
}

async function fetchTrendingNews() {
  const results = await Promise.allSettled(
    RSS_FEEDS.map(async (feed) => {
      const res = await fetchWithTimeout(feed.url, {}, 12000);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} en ${feed.name}`);
      }
      const xml = await res.text();
      return extractRssItems(xml, feed.name);
    })
  );

  const collected = [];
  const seen = new Set();

  for (const result of results) {
    if (result.status !== 'fulfilled') {
      console.warn(`Aviso RSS: ${result.reason?.message || result.reason}`);
      continue;
    }
    for (const item of result.value) {
      const key = item.title.toLowerCase().slice(0, 60);
      if (!seen.has(key)) {
        seen.add(key);
        collected.push(item);
      }
    }
  }

  return collected.slice(0, 32);
}

// ----------------------------------------------------------------------------
// Etapa 2: Búsqueda de referencias científicas REALES (OpenAlex + CrossRef)
// ----------------------------------------------------------------------------

function formatAuthorApa(displayName) {
  const clean = String(displayName || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0];
  const lastName = parts[parts.length - 1];
  const initials = parts
    .slice(0, -1)
    .map((p) => `${p.charAt(0).toUpperCase()}.`)
    .join(' ');
  return `${lastName}, ${initials}`;
}

function formatAuthorsListApa(authorNames) {
  const formatted = authorNames.map(formatAuthorApa).filter(Boolean);
  if (formatted.length === 0) return '';
  if (formatted.length === 1) return formatted[0];
  if (formatted.length === 2) return `${formatted[0]}, & ${formatted[1]}`;
  if (formatted.length === 3) return `${formatted[0]}, ${formatted[1]}, & ${formatted[2]}`;
  return `${formatted[0]}, et al.`;
}

function buildApaFromOpenAlex(work) {
  const title = decodeXmlEntities(work.title || '');
  const year = work.publication_year;
  const journal = decodeXmlEntities(work.primary_location?.source?.display_name || '');
  const authors = (work.authorships || [])
    .map((a) => a.author?.display_name)
    .filter(Boolean);

  if (!title || !year || !journal || authors.length === 0) return null;

  const authorStr = formatAuthorsListApa(authors);
  const vol = work.biblio?.volume || '';
  const issue = work.biblio?.issue || '';
  const firstPage = work.biblio?.first_page || '';
  const lastPage = work.biblio?.last_page || '';

  let locator = '';
  if (vol) {
    locator += `, ${vol}`;
    if (issue) locator += `(${issue})`;
  }
  if (firstPage) {
    locator += `, ${firstPage}${lastPage && lastPage !== firstPage ? `-${lastPage}` : ''}`;
  }

  const doiUrl = work.doi ? String(work.doi) : '';
  const citation = `${authorStr} (${year}). ${title}. ${journal}${locator}.`;

  return {
    citation,
    doi: doiUrl,
    title,
    year,
    journal,
    citedBy: work.cited_by_count || 0,
  };
}

async function searchOpenAlex(query) {
  const url =
    `https://api.openalex.org/works?search=${encodeURIComponent(query)}` +
    '&filter=type:article,has_doi:true&sort=cited_by_count:desc&per-page=6' +
    '&mailto=psicoencuentrocentro@gmail.com';

  const res = await fetchWithTimeout(url, {}, 12000);
  if (!res.ok) {
    throw new Error(`OpenAlex HTTP ${res.status}`);
  }
  const data = await res.json();
  return (data.results || []).map(buildApaFromOpenAlex).filter(Boolean);
}

async function searchCrossRef(query) {
  const url =
    `https://api.crossref.org/works?query=${encodeURIComponent(query)}` +
    '&filter=type:journal-article&rows=5&mailto=psicoencuentrocentro@gmail.com';
  const res = await fetchWithTimeout(url, {}, 12000);
  if (!res.ok) {
    throw new Error(`CrossRef HTTP ${res.status}`);
  }
  const data = await res.json();
  const items = data.message?.items || [];

  return items
    .map((item) => {
      const title = decodeXmlEntities(item.title?.[0] || '');
      const year =
        item.published?.['date-parts']?.[0]?.[0] ||
        item.issued?.['date-parts']?.[0]?.[0];
      const journal = decodeXmlEntities(item['container-title']?.[0] || '');
      const authors = (item.author || [])
        .map((a) => [a.given, a.family].filter(Boolean).join(' '))
        .filter(Boolean);

      if (!title || !year || !journal || authors.length === 0) return null;

      const authorStr = formatAuthorsListApa(authors);
      const vol = item.volume || '';
      const issue = item.issue || '';
      const page = item.page || '';
      let locator = '';
      if (vol) {
        locator += `, ${vol}`;
        if (issue) locator += `(${issue})`;
      }
      if (page) locator += `, ${page}`;

      const doiUrl = item.DOI ? `https://doi.org/${item.DOI}` : '';
      return {
        citation: `${authorStr} (${year}). ${title}. ${journal}${locator}.`,
        doi: doiUrl,
        title,
        year,
        journal,
        citedBy: item['is-referenced-by-count'] || 0,
      };
    })
    .filter(Boolean);
}

async function fetchVerifiedReferences(academicQueries) {
  const queries = Array.isArray(academicQueries) && academicQueries.length > 0
    ? academicQueries.slice(0, 3)
    : ['mental health psychology well-being review'];

  const allRefs = [];
  const seenTitles = new Set();

  for (const query of queries) {
    try {
      const works = await searchOpenAlex(query);
      for (const ref of works) {
        const key = ref.title.toLowerCase().slice(0, 65);
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          allRefs.push(ref);
        }
      }
    } catch (err) {
      console.warn(`Aviso OpenAlex ("${query}"): ${err.message}`);
    }
  }

  if (allRefs.length < 3) {
    for (const query of queries.slice(0, 2)) {
      try {
        const works = await searchCrossRef(query);
        for (const ref of works) {
          const key = ref.title.toLowerCase().slice(0, 65);
          if (!seenTitles.has(key)) {
            seenTitles.add(key);
            allRefs.push(ref);
          }
        }
      } catch (err) {
        console.warn(`Aviso CrossRef ("${query}"): ${err.message}`);
      }
    }
  }

  if (allRefs.length === 0) {
    try {
      const fallbackWorks = await searchOpenAlex('psychology mental health emotional well-being');
      for (const ref of fallbackWorks) {
        const key = ref.title.toLowerCase().slice(0, 65);
        if (!seenTitles.has(key)) {
          seenTitles.add(key);
          allRefs.push(ref);
        }
      }
    } catch (err) {
      console.warn(`Aviso OpenAlex respaldo: ${err.message}`);
    }
  }

  return allRefs.sort((a, b) => (b.citedBy || 0) - (a.citedBy || 0)).slice(0, 8);
}

// ----------------------------------------------------------------------------
// Etapa 3: Llamadas a Gemini API (JSON estricto)
// ----------------------------------------------------------------------------

function scoreGeminiModelName(name) {
  const lower = name.toLowerCase();
  const verMatch = lower.match(/gemini-(\d+(?:\.\d+)?)/);
  const version = verMatch ? Number(verMatch[1]) : 0;
  let score = version * 100;
  if (lower.includes('flash')) score += 40;
  else if (lower.includes('pro')) score += 20;
  if (!lower.includes('lite')) score += 6;
  if (!lower.includes('preview') && !lower.includes('exp')) score += 10;
  if (lower.includes('latest')) score += 5;
  return score;
}

async function discoverAvailableGeminiModels(apiKey) {
  if (cachedDiscoveredModels) return cachedDiscoveredModels;

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}&pageSize=100`;
    const res = await fetchWithTimeout(url, {}, 15000);
    if (!res.ok) {
      console.warn(`Aviso descubrimiento modelos Gemini HTTP ${res.status}`);
      cachedDiscoveredModels = [];
      return cachedDiscoveredModels;
    }

    const data = await res.json();
    const excluded = /(image|tts|audio|video|embedding|robotics|computer-use|veo|imagen|live|aqa|vision|med|learnlm)/i;

    const candidates = (data.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, '').trim())
      .filter((name) => /^gemini-/i.test(name) && !excluded.test(name))
      .sort((a, b) => scoreGeminiModelName(b) - scoreGeminiModelName(a));

    cachedDiscoveredModels = [...new Set(candidates)];
    console.log(`    → Modelos Gemini activos descubiertos: ${cachedDiscoveredModels.slice(0, 6).join(', ') || 'ninguno'}`);
    return cachedDiscoveredModels;
  } catch (err) {
    console.warn(`Aviso descubrimiento modelos Gemini: ${err.message}`);
    cachedDiscoveredModels = [];
    return cachedDiscoveredModels;
  }
}

async function tryGeminiModel(apiKey, model, prompt, temperature) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetchWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          responseMimeType: 'application/json',
        },
      }),
    },
    60000
  );

  if (!res.ok) {
    const errBody = await res.text();
    const err = new Error(`Gemini (${model}) HTTP ${res.status}: ${errBody.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  const rawText = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || '')
    .join('')
    .trim();

  if (!rawText) {
    throw new Error(`Gemini (${model}) devolvió una respuesta vacía`);
  }

  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(cleaned);
}

async function callGeminiJson(apiKey, prompt, temperature = 0.6) {
  let lastError = null;
  const tried = new Set();

  const initialList = [
    ...(cachedWorkingModel ? [cachedWorkingModel] : []),
    ...PREFERRED_MODELS,
  ];

  for (const model of [...new Set(initialList)]) {
    tried.add(model);
    try {
      const parsed = await tryGeminiModel(apiKey, model, prompt, temperature);
      cachedWorkingModel = model;
      return parsed;
    } catch (err) {
      lastError = err;
      console.warn(`    Aviso ${err.message}`);
      if (err.status && ![400, 404, 429, 503].includes(err.status)) {
        throw err;
      }
    }
  }

  // Respaldo automático: descubre los modelos activos de la API key actual
  const discovered = await discoverAvailableGeminiModels(apiKey);
  for (const model of discovered) {
    if (tried.has(model)) continue;
    tried.add(model);
    try {
      const parsed = await tryGeminiModel(apiKey, model, prompt, temperature);
      cachedWorkingModel = model;
      console.log(`    ✓ Modelo Gemini seleccionado automáticamente: ${model}`);
      return parsed;
    } catch (err) {
      lastError = err;
      console.warn(`    Aviso ${err.message}`);
      if (err.status && ![400, 404, 429, 503].includes(err.status)) {
        throw err;
      }
    }
  }

  throw lastError || new Error('No se pudo obtener respuesta válida de Gemini');
}

function formatHeadlinesForPrompt(trendingItems) {
  if (!trendingItems || trendingItems.length === 0) {
    return 'No hubo titulares RSS disponibles; propón fenómenos actuales de alto interés en salud mental, vida digital, trabajo o vínculos en Chile.';
  }
  return trendingItems
    .map(
      (item, i) =>
        `[${i}] (${item.source}${item.traffic ? ` | ${item.traffic}` : ''}) ${item.title}${item.url ? ` | URL: ${item.url}` : ''}`
    )
    .join('\n');
}

async function proposeThreeTopics(apiKey, existingPosts, trendingItems, rejectedTopics = []) {
  const existingTitles = existingPosts.map((p) => `- ${p.title} (${p.category})`).join('\n');
  const rejectedText = rejectedTopics.length > 0
    ? `\nTEMAS YA DESCARTADOS EN RONDAS ANTERIORES (NO VOLVER A PROPONERLOS NI VARIANTES SIMILARES):\n${rejectedTopics.map((t) => `- ${t}`).join('\n')}\n`
    : '';

  const prompt = `
Eres parte del equipo editorial clínico del Centro de Atención Psicológica Psicoencuentro (Santiago de Chile).
Tu tarea es proponer **EXACTAMENTE 3 opciones distintas** de artículos para esta semana, a partir de las tendencias y noticias virales actuales, para que el equipo clínico elija cuál publicar.

CRITERIOS EDITORIALES OBLIGATORIOS:
1. Cada una de las 3 opciones debe tener un enfoque CLARAMENTE DISTINTO (por ejemplo: 1 análisis psicológico de un fenómeno/noticia viral en redes o sociedad, 1 tema actual de salud mental/estrés/sueño/bienestar, y 1 tema de vínculos, familia, crianza o trabajo).
2. NO repitas temas ya cubiertos en los artículos publicados ni los temas descartados.
3. EVITA estrictamente: crónica roja o violencia explícita, detalles sobre métodos de suicidio, política partidista polarizante, farándula agresiva o afirmaciones médicas sin sustento.
4. Cada propuesta debe ser cercana, útil, respetuosa y basada en evidencia psicológica/neurocientífica para lectores en Chile y Latinoamérica.

ARTÍCULOS YA PUBLICADOS (NO REPETIR):
${existingTitles}
${rejectedText}
TENDENCIAS Y NOTICIAS DE ESTA SEMANA:
${formatHeadlinesForPrompt(trendingItems)}

Devuelve EXCLUSIVAMENTE un JSON válido con esta estructura exacta:
{
  "options": [
    {
      "proposedTitle": "Título atractivo y cercano en el estilo del blog de Psicoencuentro",
      "category": "Categoría & Enfoque",
      "selectedTopic": "Resumen breve del fenómeno o noticia elegida (1-2 líneas)",
      "inspiredByHeadline": "Titular o tendencia exacta de la lista que inspiró esta opción",
      "inspiredByUrl": "URL exacta del titular elegido si estaba en la lista, o cadena vacía",
      "psychologicalAngle": "Explicación breve (2 líneas) de cómo lo analizaremos desde la psicología y la evidencia",
      "academicQueries": [
        "english scholarly search query 1 (4-7 words, psychology or neuroscience)",
        "english scholarly search query 2 (4-7 words, mental health or behavior)",
        "english scholarly search query 3 (4-7 words, clinical or social psychology)"
      ]
    }
  ]
}
(El arreglo "options" DEBE contener exactamente 3 elementos.)
`.trim();

  const result = await callGeminiJson(apiKey, prompt, 0.75);
  if (!Array.isArray(result.options) || result.options.length < 3) {
    throw new Error('Gemini no devolvió 3 propuestas de temas válidas.');
  }

  return result.options.slice(0, 3).map((opt) => ({
    proposedTitle: String(opt.proposedTitle || opt.selectedTopic || 'Propuesta de artículo').trim(),
    category: String(opt.category || 'Psicología & Bienestar').trim(),
    selectedTopic: String(opt.selectedTopic || '').trim(),
    inspiredByHeadline: String(opt.inspiredByHeadline || 'Tendencia de la semana').trim(),
    inspiredByUrl: String(opt.inspiredByUrl || '').trim(),
    psychologicalAngle: String(opt.psychologicalAngle || '').trim(),
    academicQueries: Array.isArray(opt.academicQueries)
      ? opt.academicQueries.map((q) => String(q).trim()).filter(Boolean).slice(0, 3)
      : ['mental health psychology well-being'],
  }));
}

async function selectTopicAndQueries(apiKey, existingPosts, trendingItems, manualTopic, rejectedTopics = []) {
  const existingTitles = existingPosts.map((p) => `- ${p.title} (${p.category})`).join('\n');
  const rejectedText = rejectedTopics.length > 0
    ? `\nTEMAS YA DESCARTADOS (NO REPETIR):\n${rejectedTopics.map((t) => `- ${t}`).join('\n')}\n`
    : '';

  if (manualTopic) {
    const prompt = `
Eres parte del equipo editorial clínico del Centro de Atención Psicológica Psicoencuentro (Chile).
El equipo solicitó manualmente redactar un artículo sobre este tema:
"${manualTopic}"

Artículos ya publicados en el blog (NO repetir enfoque ni título):
${existingTitles}

Devuelve EXCLUSIVAMENTE un JSON con esta estructura exacta:
{
  "selectedTopic": "Resumen concreto del tema a tratar",
  "inspiredByHeadline": "Tema solicitado manualmente por el equipo",
  "inspiredByUrl": "",
  "psychologicalAngle": "Enfoque psicológico o neurocientífico cercano y basado en evidencia con que abordaremos el tema",
  "academicQueries": [
    "english scholarly search query 1 (4-7 words, psychology or neuroscience)",
    "english scholarly search query 2 (4-7 words, clinical or behavioral science)",
    "english scholarly search query 3 (4-7 words, mental health)"
  ]
}
`.trim();

    return await callGeminiJson(apiKey, prompt, 0.45);
  }

  const prompt = `
Eres parte del equipo editorial clínico del Centro de Atención Psicológica Psicoencuentro (Santiago de Chile).
Tu tarea es elegir UN tema de la semana para el blog de psicoeducación a partir de las tendencias y noticias actuales.

CRITERIOS EDITORIALES OBLIGATORIOS:
1. Prioriza una noticia o tendencia viral que pueda analizarse desde la psicología, la neurociencia o la salud mental cotidiana.
2. NO repitas temas ya cubiertos en los artículos publicados ni los temas descartados.
3. EVITA estrictamente: crónica roja o violencia explícita, detalles sobre métodos de suicidio, política partidista polarizante, farándula agresiva o afirmaciones médicas no comprobadas.
4. El ángulo debe aportar comprensión empática, útil y basada en evidencia para lectores en Chile y Latinoamérica.

ARTÍCULOS YA PUBLICADOS (NO REPETIR):
${existingTitles}
${rejectedText}
TENDENCIAS Y NOTICIAS DE ESTA SEMANA:
${formatHeadlinesForPrompt(trendingItems)}

Devuelve EXCLUSIVAMENTE un JSON con esta estructura exacta:
{
  "selectedTopic": "Descripción breve y clara del fenómeno o noticia elegida",
  "inspiredByHeadline": "Titular o tendencia exacta de la lista que inspiró el artículo",
  "inspiredByUrl": "URL exacta del titular elegido si estaba en la lista, o cadena vacía",
  "psychologicalAngle": "Cómo explicaremos este fenómeno desde la psicología y la evidencia científica",
  "academicQueries": [
    "english scholarly search query 1 (4-7 words, psychology or neuroscience)",
    "english scholarly search query 2 (4-7 words, mental health or behavior)",
    "english scholarly search query 3 (4-7 words, social or clinical psychology)"
  ]
}
`.trim();

  return await callGeminiJson(apiKey, prompt, 0.6);
}

async function draftArticle(apiKey, topicPlan, verifiedRefs, existingPosts, dateInfo, redoOptions = {}) {
  const styleSamples = existingPosts
    .slice(0, 2)
    .map(
      (p) =>
        `TÍTULO: ${p.title}\nCATEGORÍA: ${p.category}\nRESUMEN: ${p.summary}\nPÁRRAFOS:\n${p.content.map((c) => `  - ${c}`).join('\n')}`
    )
    .join('\n\n---\n\n');

  const refsCatalog = verifiedRefs
    .map((r, idx) => `[${idx}] ${r.citation}`)
    .join('\n');

  const redoBlock = (redoOptions.instructions || redoOptions.previousTitle)
    ? `
INDICACIONES PARA REHACER EL BORRADOR (MUY IMPORTANTE):
${redoOptions.previousTitle ? `- El borrador anterior se titulaba "${redoOptions.previousTitle}" y el equipo pidió rehacerlo. Propón un título fresco, estructura renovada y una redacción claramente mejorada sin repetir frases del borrador anterior.` : ''}
${redoOptions.instructions ? `- Instrucción específica del equipo clínico: ${redoOptions.instructions}` : ''}
`
    : '';

  const prompt = `
Eres redactor clínico y divulgador científico del Centro de Atención Psicológica Psicoencuentro (psicoencuentro.cl, Santiago de Chile).
Debes escribir un nuevo artículo para el blog siguiendo EXACTAMENTE el estilo, estructura y calidad de los artículos existentes.

IDENTIDAD Y TONO DE PSICOENCUENTRO:
- Tono cálido, cercano (trato de "tú"), respetuoso, inclusivo y libre de juicios.
- Divulgación rigurosa basada en psicología y neurociencia, escrita en español natural (Chile / Latinoamérica), fácil de leer y sin tecnicismos innecesarios sin explicar.
- Si parte de un fenómeno viral o noticia actual, úsalo como puerta de entrada reflexiva y universal (no como nota periodística efímera), para que el artículo siga siendo valioso meses después.
- Nunca hagas diagnósticos ni prometas curas; cierra siempre con una reflexión compasiva y constructiva sobre el bienestar emocional o el acompañamiento terapéutico.

EJEMPLOS REALES DEL BLOG DE PSICOENCUENTRO (IMITA ESTE ESTILO Y EXTENSIÓN):
${styleSamples}

TEMA SELECCIONADO PARA ESTA SEMANA:
- Tema: ${topicPlan.selectedTopic}
${topicPlan.proposedTitle ? `- Título orientativo elegido: ${topicPlan.proposedTitle}` : ''}
- Inspirado en: ${topicPlan.inspiredByHeadline}
- Enfoque psicológico: ${topicPlan.psychologicalAngle}
- Fecha de publicación: ${dateInfo.displayDate}
${redoBlock}
REFERENCIAS CIENTÍFICAS VERIFICADAS (USA SOLO ESTAS — NUNCA INVENTES CITAS):
${refsCatalog}

INSTRUCCIONES DE SALIDA:
- Redacta entre 4 y 5 párrafos sólidos en "content" (similar en longitud y ritmo a los ejemplos, ~320 a 460 palabras en total).
- "summary" debe tener 2 líneas claras y atractivas (entre 135 y 210 caracteres).
- "category" debe ser una etiqueta corta de 2 o 3 palabras en el estilo del sitio (ej: "Psicología & Sociedad", "Salud Digital & Atención", "Vínculos & Emociones", "Neurociencias & Hábitos", "Bienestar & Trabajo").
- En "selectedReferenceIndices" elige 2 o 3 índices numéricos de las REFERENCIAS CIENTÍFICAS VERIFICADAS que mejor respalden el contenido del artículo.

Devuelve EXCLUSIVAMENTE un JSON válido con esta estructura exacta:
{
  "id": "slug-en-minusculas-sin-tildes-ni-espacios",
  "title": "Título cercano, claro y atractivo",
  "category": "Categoría & Enfoque",
  "summary": "Resumen de dos líneas para la tarjeta del blog.",
  "content": [
    "Primer párrafo...",
    "Segundo párrafo...",
    "Tercer párrafo...",
    "Cuarto párrafo..."
  ],
  "selectedReferenceIndices": [0, 1]
}
`.trim();

  return await callGeminiJson(apiKey, prompt, redoOptions.instructions || redoOptions.previousTitle ? 0.78 : 0.65);
}

// ----------------------------------------------------------------------------
// Plantillas Markdown para GitHub (Issue de 3 temas + PR con botón Rehacer)
// ----------------------------------------------------------------------------

function buildProposalsIssueMarkdown({ options, isoDate, round = 1, rejectedTopics = [] }) {
  const optionsMd = options
    .map((opt, idx) => {
      const num = idx + 1;
      const sourceLine = opt.inspiredByUrl
        ? `[${opt.inspiredByHeadline}](${opt.inspiredByUrl})`
        : opt.inspiredByHeadline;

      return `### Opción ${num}: ${opt.proposedTitle}
- **Categoría:** \`${opt.category}\`
- **Tema / tendencia viral:** ${opt.selectedTopic}
- **Inspirado en:** ${sourceLine}
- **Enfoque psicológico:** ${opt.psychologicalAngle}`;
    })
    .join('\n\n---\n\n');

  const metaComment = encodeMetadataComment(PROPOSALS_META_TAG, {
    isoDate,
    round,
    options,
    rejectedTopics,
  });

  const roundBadge = round > 1 ? ` *(Ronda #${round} — temas renovados)*` : '';

  return `## Propuestas semanales para el Blog de Psicoencuentro (${isoDate})${roundBadge}

Elige cuál de estos **3 temas virales / de salud mental** quieres que redactemos esta semana (con referencias científicas reales verificadas) o haz clic en **Rehacer** para recibir 3 propuestas nuevas.

---

${optionsMd}

---

### Elige con 1 clic (marca una casilla)

- [ ] **Elegir Opción 1:** ${options[0].proposedTitle}
- [ ] **Elegir Opción 2:** ${options[1].proposedTitle}
- [ ] **Elegir Opción 3:** ${options[2].proposedTitle}
- [ ] **Rehacer:** Descartar estas 3 propuestas y buscar 3 temas nuevos

> **Tip:** También puedes responder en un comentario abajo escribiendo \`1\`, \`2\`, \`3\`, \`rehacer\`, o proponer tú un tema libre escribiendo \`tema: el tema que quieras\`.
> En ~40 segundos después de elegir, se creará automáticamente el borrador listo para aprobar en 1 clic.

${metaComment}
`;
}

function buildPrBodyMarkdown({
  post,
  topicPlan,
  selectedRefs,
  isoDate,
  revision = 1,
  rejectedTopics = [],
  blogFileRel = 'psicoencuentro_web/blog-posts.js',
}) {
  const paragraphsMd = post.content.map((p) => `${p}\n`).join('\n');
  const refsMd = selectedRefs
    .map((r) => `- ${r.citation}${r.doi ? ` ([Ver estudio](${r.doi}))` : ''}`)
    .join('\n');

  const sourceLine = topicPlan.inspiredByUrl
    ? `[${topicPlan.inspiredByHeadline}](${topicPlan.inspiredByUrl})`
    : topicPlan.inspiredByHeadline;

  const metaComment = encodeMetadataComment(PR_META_TAG, {
    isoDate,
    revision,
    currentTitle: post.title,
    topicPlan,
    rejectedTopics,
  });

  const revNote = revision > 1 ? ` *(Versión #${revision})*` : '';

  return `## Borrador semanal del Blog — ${post.title}${revNote}

Este borrador fue generado automáticamente para revisión del **Equipo Clínico Psicoencuentro** (${isoDate}).

### Aprobar en 1 clic
- **Para publicar en \`psicoencuentro.cl\`:** haz clic en el botón verde **Merge pull request** al final de esta página. Cloudflare Pages actualizará el sitio en ~20 segundos.
- **Para ver cómo se verá antes de publicar:** abre el enlace de **Cloudflare Pages Preview** en la sección de *Checks* abajo.
- **Para editar una palabra manualmente:** entra a **Files changed** → ícono de lápiz en \`${blogFileRel}\`.
- **Para descartar sin publicar:** haz clic en **Close pull request**.

### ¿No te convence? Rehacer con 1 clic

- [ ] **Rehacer este artículo:** Generar una nueva redacción sobre este mismo tema
- [ ] **Rehacer con otro tema:** Cambiar a un tema viral distinto de la semana

> **Tip:** Si quieres darle una indicación específica al rehacer, escribe un comentario abajo como:
> \`rehacer: hazlo más enfocado en estrés laboral y con tono aún más cercano\`
> o \`tema: el tema exacto que prefieras\`.

---

### Contexto viral / tendencia
- **Inspirado en:** ${sourceLine}
- **Enfoque psicológico:** ${topicPlan.psychologicalAngle}

---

### Vista previa del artículo

- **Título:** ${post.title}
- **Categoría:** \`${post.category}\`
- **Autor:** ${post.author}
- **Fecha:** ${post.date}
- **Tiempo de lectura:** ${post.readTime}
- **ID (slug):** \`${post.id}\`

> **Resumen en tarjeta:** ${post.summary}

#### Contenido

${paragraphsMd}

#### Referencias Bibliográficas Verificadas
${refsMd}

${metaComment}
`;
}

// ----------------------------------------------------------------------------
// Parser de acciones interactivas de GitHub (casillas clicables + comentarios)
// ----------------------------------------------------------------------------

async function writeGithubOutput(outputs) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) {
    console.log('GITHUB_OUTPUT:', JSON.stringify(outputs, null, 2));
    return;
  }
  const lines = Object.entries(outputs).map(([k, v]) => {
    const str = String(v ?? '').replace(/\r?\n/g, ' ');
    return `${k}=${str}`;
  });
  await fs.appendFile(outputPath, `${lines.join('\n')}\n`, 'utf8');
}

async function handleParseAction() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const eventName = process.env.GITHUB_EVENT_NAME || '';
  if (!eventPath) {
    throw new Error('Falta GITHUB_EVENT_PATH para ejecutar --parse-action');
  }

  const event = JSON.parse(await fs.readFile(eventPath, 'utf8'));
  const sender = event.sender || {};
  if (sender.type === 'Bot' || sender.login === 'github-actions[bot]') {
    await writeGithubOutput({ action: 'noop', reason: 'Evento generado por bot' });
    return;
  }

  const isPrEvent = eventName === 'pull_request';
  const isCommentEvent = eventName === 'issue_comment';
  const target = isPrEvent ? event.pull_request : event.issue;

  if (!target || target.state !== 'open') {
    await writeGithubOutput({ action: 'noop', reason: 'Issue o PR cerrado o inexistente' });
    return;
  }

  const isPr = isPrEvent || Boolean(target.pull_request);
  const body = String(target.body || '');
  const number = target.number;
  const commentText = isCommentEvent ? String(event.comment?.body || '').trim() : '';

  // Caso A: Issue con 3 propuestas de temas
  if (!isPr) {
    const meta = decodeMetadataComment(body, PROPOSALS_META_TAG);
    if (!meta || !Array.isArray(meta.options) || meta.options.length < 3) {
      await writeGithubOutput({ action: 'noop', reason: 'No es un Issue de propuestas del blog' });
      return;
    }

    let chosenIndex = -1;
    let redoProposals = false;
    let manualTopic = '';

    if (isCommentEvent) {
      const lower = commentText.toLowerCase();
      const optMatch = lower.match(/^(?:opci[oó]n\s*)?([123])(?:\b|[.\s!]*)$/);
      const topicMatch = commentText.match(/^tema\s*:\s*(.+)$/i);
      if (optMatch) {
        chosenIndex = Number(optMatch[1]) - 1;
      } else if (topicMatch && topicMatch[1].trim().length >= 4) {
        manualTopic = topicMatch[1].trim();
      } else if (/^(rehacer|nuevos|otros|otra\s+ronda|cambiar)/i.test(lower)) {
        redoProposals = true;
      }
    } else if (eventName === 'issues') {
      if (/-\s*\[[xX]\]\s*(?:\*\*)?Elegir Opci[oó]n 1:/i.test(body)) chosenIndex = 0;
      else if (/-\s*\[[xX]\]\s*(?:\*\*)?Elegir Opci[oó]n 2:/i.test(body)) chosenIndex = 1;
      else if (/-\s*\[[xX]\]\s*(?:\*\*)?Elegir Opci[oó]n 3:/i.test(body)) chosenIndex = 2;
      else if (/-\s*\[[xX]\]\s*(?:\*\*)?Rehacer:/i.test(body)) redoProposals = true;
    }

    if (chosenIndex >= 0 && chosenIndex < meta.options.length) {
      const selectedTopic = meta.options[chosenIndex];
      const rejected = [
        ...(meta.rejectedTopics || []),
        ...meta.options
          .filter((_, i) => i !== chosenIndex)
          .map((o) => o.proposedTitle || o.selectedTopic),
      ].slice(-18);

      await fs.writeFile('/tmp/selected-topic.json', JSON.stringify(selectedTopic), 'utf8');
      await fs.writeFile('/tmp/rejected-topics.json', JSON.stringify(rejected), 'utf8');

      await writeGithubOutput({
        action: 'generate_from_option',
        issue_number: number,
        option_number: chosenIndex + 1,
        selected_title: selectedTopic.proposedTitle || selectedTopic.selectedTopic,
      });
      return;
    }

    if (manualTopic) {
      await fs.writeFile('/tmp/manual-topic.txt', manualTopic, 'utf8');
      await fs.writeFile('/tmp/rejected-topics.json', JSON.stringify(meta.rejectedTopics || []), 'utf8');
      await writeGithubOutput({
        action: 'generate_manual_topic',
        issue_number: number,
        manual_topic: manualTopic,
      });
      return;
    }

    if (redoProposals) {
      const rejected = [
        ...(meta.rejectedTopics || []),
        ...meta.options.map((o) => o.proposedTitle || o.selectedTopic),
      ].slice(-18);

      await fs.writeFile('/tmp/rejected-topics.json', JSON.stringify(rejected), 'utf8');
      await writeGithubOutput({
        action: 'redo_proposals',
        issue_number: number,
        next_round: (Number(meta.round) || 1) + 1,
      });
      return;
    }

    await writeGithubOutput({ action: 'noop', reason: 'Sin acción de blog marcada en el Issue' });
    return;
  }

  // Caso B: Pull Request con borrador de artículo
  const prMeta = decodeMetadataComment(body, PR_META_TAG);
  if (!prMeta) {
    await writeGithubOutput({ action: 'noop', reason: 'No es un PR de borrador del blog' });
    return;
  }

  let redoSame = false;
  let redoNewTopic = false;
  let customTopic = '';
  let redoInstructions = '';

  if (isCommentEvent) {
    const lower = commentText.toLowerCase();
    const redoWithNotes = commentText.match(/^rehacer\s*[:\-]\s*(.+)$/is);
    const topicWithNotes = commentText.match(/^tema\s*:\s*(.+)$/is);

    if (topicWithNotes && topicWithNotes[1].trim().length >= 4) {
      customTopic = topicWithNotes[1].trim();
    } else if (/^(otro\s+tema|cambiar\s+tema|nuevo\s+tema)/i.test(lower)) {
      redoNewTopic = true;
    } else if (redoWithNotes) {
      redoSame = true;
      redoInstructions = redoWithNotes[1].trim();
    } else if (/^rehacer\b/i.test(lower)) {
      redoSame = true;
    }
  } else if (eventName === 'pull_request') {
    if (/-\s*\[[xX]\]\s*(?:\*\*)?Rehacer este art[ií]culo:/i.test(body)) {
      redoSame = true;
    } else if (/-\s*\[[xX]\]\s*(?:\*\*)?Rehacer con otro tema:/i.test(body)) {
      redoNewTopic = true;
    }
  }

  const nextRevision = (Number(prMeta.revision) || 1) + 1;
  const rejected = [...new Set([
    ...(prMeta.rejectedTopics || []),
    prMeta.currentTitle || prMeta.topicPlan?.selectedTopic,
  ].filter(Boolean))].slice(-18);

  if (customTopic) {
    await fs.writeFile('/tmp/manual-topic.txt', customTopic, 'utf8');
    await fs.writeFile('/tmp/rejected-topics.json', JSON.stringify(rejected), 'utf8');
    await writeGithubOutput({
      action: 'redo_pr_custom_topic',
      pr_number: number,
      next_revision: nextRevision,
      manual_topic: customTopic,
    });
    return;
  }

  if (redoSame && prMeta.topicPlan) {
    await fs.writeFile('/tmp/selected-topic.json', JSON.stringify(prMeta.topicPlan), 'utf8');
    await fs.writeFile('/tmp/rejected-topics.json', JSON.stringify(prMeta.rejectedTopics || []), 'utf8');
    await fs.writeFile('/tmp/redo-instructions.txt', redoInstructions, 'utf8');
    await fs.writeFile('/tmp/previous-title.txt', prMeta.currentTitle || '', 'utf8');
    await writeGithubOutput({
      action: 'redo_pr_same_topic',
      pr_number: number,
      next_revision: nextRevision,
    });
    return;
  }

  if (redoNewTopic) {
    await fs.writeFile('/tmp/rejected-topics.json', JSON.stringify(rejected), 'utf8');
    await writeGithubOutput({
      action: 'redo_pr_new_topic',
      pr_number: number,
      next_revision: nextRevision,
    });
    return;
  }

  await writeGithubOutput({ action: 'noop', reason: 'Sin acción de rehacer marcada en el PR' });
}

// ----------------------------------------------------------------------------
// Flujo principal
// ----------------------------------------------------------------------------

async function main() {
  const args = new Set(process.argv.slice(2));
  const validateOnly = args.has('--validate-only');
  const testSources = args.has('--test-sources');
  const dryRun = args.has('--dry-run');
  const proposeTopicsMode = args.has('--propose-topics');
  const parseActionMode = args.has('--parse-action');

  if (parseActionMode) {
    await handleParseAction();
    return;
  }

  const blogPostsPath = await resolveBlogPostsPath();
  const blogFileRel = path.relative(REPO_ROOT, blogPostsPath).replace(/\\/g, '/');
  const rawSource = await fs.readFile(blogPostsPath, 'utf8');
  const { headerComment, posts: existingPosts } = parseBlogPostsFile(rawSource);

  existingPosts.forEach((p, idx) => validatePostSchema(p, `artículo existente #${idx + 1}`));
  console.log(`✓ ${blogFileRel} válido (${existingPosts.length} artículos actuales).`);

  if (validateOnly) {
    return;
  }

  if (testSources) {
    console.log('Probando conexión a fuentes RSS y OpenAlex...');
    const trending = await fetchTrendingNews();
    console.log(`✓ Tendencias/noticias obtenidas: ${trending.length}`);
    trending.slice(0, 5).forEach((t, i) => console.log(`  ${i + 1}. [${t.source}] ${t.title}`));

    const refs = await fetchVerifiedReferences(['social media anxiety mental health psychology']);
    console.log(`✓ Referencias científicas verificadas obtenidas: ${refs.length}`);
    refs.slice(0, 3).forEach((r, i) => console.log(`  ${i + 1}. ${r.citation} ${r.doi}`));
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'Falta la variable de entorno GEMINI_API_KEY. Configúrala en GitHub → Settings → Secrets and variables → Actions.'
    );
  }

  const dateInfo = getChileDateInfo();
  const rejectedTopics =
    (await readJsonFromEnvOrFile('REJECTED_TOPICS_JSON', 'REJECTED_TOPICS_FILE')) || [];

  // --------------------------------------------------------------------------
  // MODO 1: Proponer 3 temas virales para elegir en un Issue
  // --------------------------------------------------------------------------
  if (proposeTopicsMode) {
    const round = Number(process.env.PROPOSAL_ROUND || 1);
    console.log(`1/2 Recolectando tendencias y noticias de la semana (Ronda #${round})...`);
    const trendingItems = await fetchTrendingNews();
    console.log(`    → ${trendingItems.length} titulares recolectados.`);

    console.log('2/2 Generando 3 propuestas distintas de análisis psicológico...');
    const options = await proposeThreeTopics(apiKey, existingPosts, trendingItems, rejectedTopics);
    options.forEach((o, i) => console.log(`    → Opción ${i + 1}: ${o.proposedTitle}`));

    const issueTitle = `Propuestas de Blog (${dateInfo.isoDate}): Elige 1 de 3 temas`;
    const issueBody = buildProposalsIssueMarkdown({
      options,
      isoDate: dateInfo.isoDate,
      round,
      rejectedTopics,
    });

    if (dryRun) {
      console.log('\n=== MODO DRY-RUN (PROPUESTAS) ===\n');
      console.log(issueTitle);
      console.log(issueBody);
      return;
    }

    if (process.env.ISSUE_TITLE_FILE) {
      await fs.writeFile(process.env.ISSUE_TITLE_FILE, issueTitle, 'utf8');
    }
    if (process.env.ISSUE_BODY_FILE) {
      await fs.writeFile(process.env.ISSUE_BODY_FILE, issueBody, 'utf8');
    }
    console.log('✓ 3 propuestas generadas correctamente.');
    return;
  }

  // --------------------------------------------------------------------------
  // MODO 2: Redactar / rehacer artículo completo y actualizar blog-posts.js
  // --------------------------------------------------------------------------
  let manualTopic = process.env.MANUAL_TOPIC?.trim() || '';
  if (!manualTopic && process.env.MANUAL_TOPIC_FILE) {
    try {
      manualTopic = (await fs.readFile(process.env.MANUAL_TOPIC_FILE, 'utf8')).trim();
    } catch {
      manualTopic = '';
    }
  }

  let redoInstructions = process.env.REDO_INSTRUCTIONS?.trim() || '';
  if (!redoInstructions && process.env.REDO_INSTRUCTIONS_FILE) {
    try {
      redoInstructions = (await fs.readFile(process.env.REDO_INSTRUCTIONS_FILE, 'utf8')).trim();
    } catch {
      redoInstructions = '';
    }
  }

  let previousTitle = process.env.PREVIOUS_TITLE?.trim() || '';
  if (!previousTitle && process.env.PREVIOUS_TITLE_FILE) {
    try {
      previousTitle = (await fs.readFile(process.env.PREVIOUS_TITLE_FILE, 'utf8')).trim();
    } catch {
      previousTitle = '';
    }
  }

  const revision = Number(process.env.PR_REVISION || 1);
  let topicPlan = await readJsonFromEnvOrFile('SELECTED_TOPIC_JSON', 'SELECTED_TOPIC_FILE');

  if (topicPlan && topicPlan.selectedTopic) {
    console.log(`1/3 Usando tema seleccionado: ${topicPlan.proposedTitle || topicPlan.selectedTopic}`);
  } else {
    console.log('1/4 Recolectando tendencias y noticias de la semana...');
    const trendingItems = manualTopic ? [] : await fetchTrendingNews();
    console.log(`    → ${trendingItems.length} titulares recolectados.`);

    console.log('2/4 Seleccionando tema viral y enfoque psicológico...');
    topicPlan = await selectTopicAndQueries(
      apiKey,
      existingPosts,
      trendingItems,
      manualTopic,
      rejectedTopics
    );
    console.log(`    → Tema elegido: ${topicPlan.selectedTopic}`);
  }

  console.log('Buscando referencias científicas verificadas (OpenAlex / CrossRef)...');
  const verifiedRefs = await fetchVerifiedReferences(topicPlan.academicQueries);
  if (verifiedRefs.length === 0) {
    throw new Error('No se encontraron referencias científicas verificadas para el tema seleccionado.');
  }
  console.log(`    → ${verifiedRefs.length} referencias verificadas encontradas.`);

  console.log('Redactando artículo en el estilo de Psicoencuentro...');
  const draft = await draftArticle(apiKey, topicPlan, verifiedRefs, existingPosts, dateInfo, {
    instructions: redoInstructions,
    previousTitle,
  });

  const requestedIndices = Array.isArray(draft.selectedReferenceIndices)
    ? draft.selectedReferenceIndices
        .map((n) => Number(n))
        .filter((n) => Number.isInteger(n) && n >= 0 && n < verifiedRefs.length)
    : [];

  const uniqueIndices = [...new Set(requestedIndices)].slice(0, 3);
  const chosenIndices =
    uniqueIndices.length >= 2
      ? uniqueIndices
      : verifiedRefs.slice(0, Math.min(2, verifiedRefs.length)).map((_, i) => i);

  const selectedRefs = chosenIndices.map((idx) => verifiedRefs[idx]);

  const contentParagraphs = (draft.content || []).map((p) => String(p).trim()).filter(Boolean);
  const totalWords = contentParagraphs.join(' ').split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(3, Math.min(7, Math.round(totalWords / 170)));

  const existingIds = new Set(existingPosts.map((p) => p.id));
  const baseSlug = slugify(draft.id || draft.title) || `articulo-${dateInfo.isoDate}`;
  let finalId = baseSlug;
  let suffix = 2;
  while (existingIds.has(finalId)) {
    finalId = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  const newPost = {
    id: finalId,
    title: String(draft.title || '').trim(),
    category: String(draft.category || 'Psicología & Bienestar').trim(),
    readTime: `${readMinutes} min de lectura`,
    date: dateInfo.displayDate,
    author: DEFAULT_AUTHOR,
    summary: String(draft.summary || '').trim(),
    content: contentParagraphs,
    references: selectedRefs.map((r) => r.citation),
  };

  validatePostSchema(newPost, 'nuevo artículo generado');

  const updatedPosts = [newPost, ...existingPosts];
  const updatedFileContent = serializeBlogPostsFile(headerComment, updatedPosts);

  const verification = parseBlogPostsFile(updatedFileContent);
  if (verification.posts.length !== existingPosts.length + 1) {
    throw new Error('Error de verificación: el conteo final de artículos no coincide.');
  }
  validatePostSchema(verification.posts[0], 'verificación post-escritura');

  const prTitle = `Borrador blog (${dateInfo.isoDate}): ${newPost.title}`;
  const prBody = buildPrBodyMarkdown({
    post: newPost,
    topicPlan,
    selectedRefs,
    isoDate: dateInfo.isoDate,
    revision,
    rejectedTopics,
    blogFileRel,
  });

  if (dryRun) {
    console.log('\n=== MODO DRY-RUN (no se modificó blog-posts.js) ===\n');
    console.log(JSON.stringify(newPost, null, 2));
    console.log('\n=== VISTA PREVIA DEL PULL REQUEST ===\n');
    console.log(prBody);
    return;
  }

  await fs.writeFile(blogPostsPath, updatedFileContent, 'utf8');
  console.log(`✓ Artículo "${newPost.title}" agregado exitosamente a ${blogFileRel}`);

  if (process.env.PR_BODY_FILE) {
    await fs.writeFile(process.env.PR_BODY_FILE, prBody, 'utf8');
  }
  if (process.env.PR_TITLE_FILE) {
    await fs.writeFile(process.env.PR_TITLE_FILE, prTitle, 'utf8');
  }
  if (process.env.POST_SLUG_FILE) {
    await fs.writeFile(process.env.POST_SLUG_FILE, `${dateInfo.isoDate}-${newPost.id}`, 'utf8');
  }
}

main().catch((err) => {
  console.error('✗ Error en el generador semanal:', err.message || err);
  process.exit(1);
});
