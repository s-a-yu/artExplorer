require('dotenv').config();
const express = require('express');
const fetch = require('node-fetch');
const https = require('https');
const path = require('path');

// Force IPv4 for Wikipedia — node-fetch times out on IPv6 in some environments
const WIKI_AGENT = new https.Agent({ family: 4 });

const app = express();
const PORT = process.env.PORT || 8080;
const HARVARD_API_KEY = process.env.HARVARD_API_KEY;
const PAGE_SIZE = 12;

app.use(express.static(path.join(__dirname, 'public')));

// ── Met Museum helpers ───────────────────────────────────────────────────────

async function searchMet(query, page, hasImage) {
  const params = new URLSearchParams({ q: query });
  if (hasImage) params.set('hasImages', 'true');
  const url = `https://collectionapi.metmuseum.org/public/collection/v1/search?${params}`;
  const res = await fetch(url);
  if (!res.ok) return { total: 0, objectIDs: [] };
  const data = await res.json();
  return { total: data.total || 0, objectIDs: data.objectIDs || [] };
}

async function getMetObject(id) {
  const res = await fetch(`https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`);
  if (!res.ok) return null;
  return res.json();
}

function normalizeMetObject(obj) {
  return {
    id: String(obj.objectID),
    source: 'met',
    title: obj.title || 'Untitled',
    artist: obj.artistDisplayName || 'Unknown Artist',
    date: obj.objectDate || '',
    medium: obj.medium || '',
    dimensions: obj.dimensions || '',
    department: obj.department || '',
    image: obj.primaryImageSmall || obj.primaryImage || '',
    imageFullSize: obj.primaryImage || '',
    culture: obj.culture || '',
    period: obj.period || '',
    url: obj.objectURL || '',
    museum: 'Metropolitan Museum of Art',
    museumLat: 40.7794,
    museumLng: -73.9632,
    museumAddress: '1000 Fifth Ave, New York, NY 10028',
  };
}

// ── Harvard Art Museums helpers ──────────────────────────────────────────────

async function searchHarvard(query, page, hasImage, size = 20) {
  const params = new URLSearchParams({
    keyword: query,
    apikey: HARVARD_API_KEY,
    size,
    page,
    fields: 'id,title,people,dated,medium,dimensions,department,primaryimageurl,images,culture,period,url,division',
    sort: 'rank',
  });
  if (hasImage) params.set('hasimage', 1);
  const url = `https://api.harvardartmuseums.org/object?${params}`;
  const res = await fetch(url);
  if (!res.ok) return { total: 0, records: [] };
  const data = await res.json();
  return { total: data.info?.totalrecords || 0, records: data.records || [] };
}

async function getHarvardObject(id) {
  const params = new URLSearchParams({
    apikey: HARVARD_API_KEY,
    fields: 'id,title,people,dated,medium,dimensions,department,primaryimageurl,images,culture,period,url,division,description',
  });
  const res = await fetch(`https://api.harvardartmuseums.org/object/${id}?${params}`);
  if (!res.ok) return null;
  return res.json();
}

function normalizeHarvardObject(obj) {
  const person = (obj.people || []).find(p => p.role === 'Artist') || obj.people?.[0] || {};
  return {
    id: String(obj.id),
    source: 'harvard',
    title: obj.title || 'Untitled',
    artist: person.displayname || person.name || 'Unknown Artist',
    date: obj.dated || '',
    medium: obj.medium || '',
    dimensions: obj.dimensions || '',
    department: obj.department || '',
    image: obj.primaryimageurl || (obj.images?.[0]?.baseimageurl) || '',
    imageFullSize: obj.primaryimageurl || (obj.images?.[0]?.baseimageurl) || '',
    culture: obj.culture || '',
    period: obj.period || '',
    url: obj.url || '',
    museum: 'Harvard Art Museums',
    museumLat: 42.3744,
    museumLng: -71.1143,
    museumAddress: '32 Quincy St, Cambridge, MA 02138',
  };
}

// ── Wikipedia helpers ────────────────────────────────────────────────────────

const WIKI_OPTS = {
  headers: { 'User-Agent': 'ArtExplorer/1.0 (academic project; node-fetch)' },
  agent: WIKI_AGENT,
};

async function getWikiBio(artistName) {
  // Try direct summary first (fastest path)
  const directTitle = artistName.replace(/ /g, '_');
  let summaryRes = await fetch(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(directTitle)}`,
    WIKI_OPTS
  );

  // If the direct lookup misses, fall back to the search API
  if (!summaryRes.ok) {
    const searchParams = new URLSearchParams({
      action: 'query', list: 'search', srsearch: artistName,
      format: 'json', origin: '*', srlimit: 1,
    });
    const searchRes = await fetch(
      `https://en.wikipedia.org/w/api.php?${searchParams}`,
      WIKI_OPTS
    );
    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const hit = searchData?.query?.search?.[0];
    if (!hit) return null;

    summaryRes = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`,
      WIKI_OPTS
    );
    if (!summaryRes.ok) return null;
  }

  const summary = await summaryRes.json();
  if (summary.type === 'disambiguation') return null;
  return {
    title: summary.title,
    description: summary.description || '',
    extract: summary.extract || '',
    thumbnail: summary.thumbnail?.source || '',
    url: summary.content_urls?.desktop?.page || '',
  };
}

// ── Paginate helper ──────────────────────────────────────────────────────────

function paginate(items, page, size = PAGE_SIZE) {
  const start = (page - 1) * size;
  return items.slice(start, start + size);
}

// ── Routes ───────────────────────────────────────────────────────────────────

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/search', async (req, res) => {
  try {
    const query = (req.query.q || '').trim();
    if (!query) return res.json({ results: [], total: 0, page: 1, totalPages: 0 });

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const source = req.query.source || 'both';
    const hasImage = req.query.hasImage === 'true';

    // When showing both sources, split the page budget evenly
    const perSource = source === 'both' ? Math.floor(PAGE_SIZE / 2) : PAGE_SIZE;

    const fetchers = [];
    if (source === 'met' || source === 'both') fetchers.push(searchMet(query, page, hasImage));
    else fetchers.push(Promise.resolve(null));

    if (source === 'harvard' || source === 'both') fetchers.push(searchHarvard(query, page, hasImage, perSource));
    else fetchers.push(Promise.resolve(null));

    const [metResult, harvardResult] = await Promise.all(fetchers);

    // Met: search returns all IDs up front; slice the right page window then fetch individually
    const metIDs = metResult?.objectIDs || [];
    const metPageIDs = paginate(metIDs.slice(0, 500), page, perSource);
    const metObjects = await Promise.all(metPageIDs.map(id => getMetObject(id).catch(() => null)));
    const metNormalized = metObjects
      .filter(o => o && (!hasImage || o.primaryImageSmall || o.primaryImage))
      .map(normalizeMetObject);

    // Harvard: already paginated natively by the API
    const harvardNormalized = (harvardResult?.records || [])
      .filter(o => o && (!hasImage || o.primaryimageurl))
      .map(normalizeHarvardObject);

    let combined = [];
    if (source === 'both') {
      // Interleave Met and Harvard results
      const maxLen = Math.max(metNormalized.length, harvardNormalized.length);
      for (let i = 0; i < maxLen; i++) {
        if (metNormalized[i]) combined.push(metNormalized[i]);
        if (harvardNormalized[i]) combined.push(harvardNormalized[i]);
      }
    } else {
      combined = [...metNormalized, ...harvardNormalized];
    }

    const metTotal = metResult?.total || 0;
    const harvardTotal = harvardResult?.total || 0;
    const total = source === 'met' ? metTotal : source === 'harvard' ? harvardTotal : metTotal + harvardTotal;

    const metTotalPages = source !== 'harvard' ? Math.ceil(Math.min(metTotal, 500) / perSource) : 0;
    const harvardTotalPages = source !== 'met' ? Math.ceil(harvardTotal / perSource) : 0;
    const totalPages = Math.max(metTotalPages, harvardTotalPages, 1);

    res.json({ results: combined, total, page, totalPages });
  } catch (err) {
    console.error('/api/search error:', err);
    res.status(500).json({ error: 'Search failed', message: err.message });
  }
});

app.get('/api/artwork/:source/:id', async (req, res) => {
  try {
    const { source, id } = req.params;
    if (source === 'met') {
      const obj = await getMetObject(id);
      if (!obj) return res.status(404).json({ error: 'Not found' });
      return res.json(normalizeMetObject(obj));
    } else if (source === 'harvard') {
      const obj = await getHarvardObject(id);
      if (!obj) return res.status(404).json({ error: 'Not found' });
      return res.json(normalizeHarvardObject(obj));
    }
    res.status(400).json({ error: 'Invalid source' });
  } catch (err) {
    console.error('/api/artwork error:', err);
    res.status(500).json({ error: 'Failed to fetch artwork', message: err.message });
  }
});

app.get('/api/artist/:name', async (req, res) => {
  try {
    const bio = await getWikiBio(decodeURIComponent(req.params.name));
    if (!bio) return res.status(404).json({ error: 'Biography not found' });
    res.json(bio);
  } catch (err) {
    console.error('/api/artist error:', err);
    res.status(500).json({ error: 'Failed to fetch biography', message: err.message });
  }
});

app.get('/api/artist/:name/works', async (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name);
    const source = req.query.source || 'both';

    const fetchers = [];
    // Always search both sources for related works to maximise results
    const metParams = new URLSearchParams({ q: name, artistOrCulture: 'true', hasImages: 'true' });
    fetchers.push(
      fetch(`https://collectionapi.metmuseum.org/public/collection/v1/search?${metParams}`)
        .then(r => r.ok ? r.json() : { objectIDs: [] })
        .then(async data => {
          const ids = (data.objectIDs || []).slice(0, 6);
          const objects = await Promise.all(ids.map(id => getMetObject(id).catch(() => null)));
          return objects.filter(Boolean).map(normalizeMetObject);
        })
        .catch(() => [])
    );

    // Quote the name so Elasticsearch matches the full phrase, not individual words
    const harvardParams = new URLSearchParams({
      q: `people.displayname:"${name}"`,
      hasimage: 1,
      size: 6,
      apikey: HARVARD_API_KEY,
      fields: 'id,title,people,dated,medium,primaryimageurl,images',
    });
    fetchers.push(
      fetch(`https://api.harvardartmuseums.org/object?${harvardParams}`)
        .then(r => r.ok ? r.json() : { records: [] })
        .then(data => (data.records || []).map(normalizeHarvardObject))
        .catch(() => [])
    );

    const [metWorks, harvardWorks] = await Promise.all(fetchers);
    const works = [...metWorks, ...harvardWorks].slice(0, 12);
    res.json(works);
  } catch (err) {
    console.error('/api/artist/works error:', err);
    res.status(500).json({ error: 'Failed to fetch related works', message: err.message });
  }
});

app.listen(PORT, () => console.log(`Art Explorer running on http://localhost:${PORT}`));
