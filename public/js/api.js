/* All fetch calls to the Express backend API */

async function apiSearch(query, page, source, hasImage) {
  const params = new URLSearchParams({ q: query, page, source, hasImage });
  const res = await fetch(`/api/search?${params}`);
  if (!res.ok) throw new Error('Search request failed');
  return res.json();
}

async function apiGetArtwork(source, id) {
  const res = await fetch(`/api/artwork/${source}/${id}`);
  if (!res.ok) throw new Error('Artwork not found');
  return res.json();
}

async function apiGetArtistBio(name) {
  const res = await fetch(`/api/artist/${encodeURIComponent(name)}`);
  if (!res.ok) return null;
  return res.json();
}

async function apiGetArtistWorks(name, source) {
  const res = await fetch(`/api/artist/${encodeURIComponent(name)}/works?source=${source}`);
  if (!res.ok) throw new Error('Failed to fetch related works');
  return res.json();
}
