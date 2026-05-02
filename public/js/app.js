/* Main application: state, UI rendering, search, detail view, tab logic */

// ── State ─────────────────────────────────────────────────────────────────────
const state = {
  query: '',
  page: 1,
  totalPages: 1,
  total: 0,
  source: 'both',
  hasImage: false,
  currentView: 'search',   // 'search' | 'detail' | 'favorites'
  previousView: 'search',
  currentArtwork: null,
  currentTab: 'overview',
};

// ── DOM refs ──────────────────────────────────────────────────────────────────
const $ = id => document.getElementById(id);

const searchInput    = $('searchInput');
const sourceSelect   = $('sourceSelect');
const hasImageCheck  = $('hasImageCheck');
const searchBtn      = $('searchBtn');
const resultsGrid    = $('resultsGrid');
const paginationRow  = $('paginationRow');
const prevBtn        = $('prevBtn');
const nextBtn        = $('nextBtn');
const pageIndicator  = $('pageIndicator');
const emptyState     = $('emptyState');
const statusBar      = $('statusBar');
const statusText     = $('statusText');
const searchView     = $('searchView');
const detailView     = $('detailView');
const favoritesView  = $('favoritesView');
const backBtn        = $('backBtn');
const clearFavBtn    = $('clearFavBtn');

// ── Utilities ─────────────────────────────────────────────────────────────────
function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return String(str ?? '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function debounce(fn, delay) {
  let timer;
  return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); };
}

// ── Toast ─────────────────────────────────────────────────────────────────────
function showToast(message, bgClass = 'bg-dark') {
  const toastEl = $('toast');
  $('toastMsg').textContent = message;
  toastEl.className = `toast align-items-center text-white border-0 ${bgClass}`;
  bootstrap.Toast.getOrCreateInstance(toastEl, { delay: 2200 }).show();
}

// ── View switching ────────────────────────────────────────────────────────────
function showView(view) {
  state.currentView = view;
  searchView.classList.toggle('d-none', view !== 'search');
  detailView.classList.toggle('d-none', view !== 'detail');
  favoritesView.classList.toggle('d-none', view !== 'favorites');
}

// ── Card builders ─────────────────────────────────────────────────────────────
function artworkCardHTML(artwork, { removable = false } = {}) {
  const imgEl = artwork.image
    ? `<img src="${escapeAttr(artwork.image)}" alt="${escapeAttr(artwork.title)}" class="card-img-top" loading="lazy" onerror="this.parentNode.innerHTML='<div class=\\'no-image\\'>🖼️</div>'">`
    : `<div class="no-image">🖼️</div>`;

  const badge = artwork.source === 'met'
    ? `<span class="badge bg-primary source-badge">Met</span>`
    : `<span class="badge bg-danger source-badge">Harvard</span>`;

  const removeBtn = removable
    ? `<button class="fav-remove-btn" data-id="${escapeAttr(artwork.id)}" data-source="${escapeAttr(artwork.source)}" title="Remove from favorites"><i class="bi bi-x-lg"></i></button>`
    : '';

  return `
    <div class="col">
      <div class="card artwork-card h-100 shadow-sm" data-id="${escapeAttr(artwork.id)}" data-source="${escapeAttr(artwork.source)}">
        <div class="position-relative">
          ${imgEl}
          ${badge}
          ${removeBtn}
        </div>
        <div class="card-body d-flex flex-column">
          <h6 class="card-title">${escapeHTML(artwork.title)}</h6>
          <p class="card-subtitle text-muted mb-auto">${escapeHTML(artwork.artist || 'Unknown Artist')}</p>
          ${artwork.date ? `<small class="text-muted mt-1">${escapeHTML(artwork.date)}</small>` : ''}
        </div>
      </div>
    </div>`;
}

function skeletonCardHTML() {
  return `
    <div class="col">
      <div class="card skeleton-card h-100">
        <div class="skeleton-img"></div>
        <div class="card-body">
          <div class="skeleton-line medium"></div>
          <div class="skeleton-line short"></div>
        </div>
      </div>
    </div>`;
}

// ── Search ────────────────────────────────────────────────────────────────────
function showSkeletons(n = 8) {
  resultsGrid.innerHTML = Array(n).fill(skeletonCardHTML()).join('');
  emptyState.classList.add('d-none');
  paginationRow.classList.add('d-none');
  statusBar.classList.add('d-none');
}

async function doSearch(resetPage = true) {
  const q = searchInput.value.trim();
  const searchError = $('searchError');
  if (!q) {
    searchError.classList.remove('d-none');
    return;
  }
  searchError.classList.add('d-none');

  if (resetPage) state.page = 1;
  state.query    = q;
  state.source   = sourceSelect.value;
  state.hasImage = hasImageCheck.checked;

  showSkeletons();

  try {
    const data = await apiSearch(q, state.page, state.source, state.hasImage);

    state.total      = data.total || 0;
    state.totalPages = data.totalPages || 1;

    if (!data.results || data.results.length === 0) {
      resultsGrid.innerHTML = '';
      emptyState.classList.remove('d-none');
      emptyState.innerHTML = `
        <div class="display-1 mb-3">🔍</div>
        <h3 class="text-muted">No results found</h3>
        <p class="text-muted">Try a different search term or change the filters.</p>`;
      paginationRow.classList.add('d-none');
      statusBar.classList.add('d-none');
      return;
    }

    resultsGrid.innerHTML = data.results.map(a => artworkCardHTML(a)).join('');
    emptyState.classList.add('d-none');

    statusBar.classList.remove('d-none');
    statusText.textContent = `About ${data.total.toLocaleString()} results • Page ${state.page} of ${state.totalPages}`;

    paginationRow.classList.remove('d-none');
    pageIndicator.textContent = `Page ${state.page} of ${state.totalPages}`;
    prevBtn.disabled = state.page <= 1;
    nextBtn.disabled = state.page >= state.totalPages;

    attachCardListeners(resultsGrid);
  } catch (err) {
    console.error(err);
    resultsGrid.innerHTML = `
      <div class="col-12 text-center py-5">
        <i class="bi bi-exclamation-triangle display-4 text-warning"></i>
        <p class="text-muted mt-2">Something went wrong. Please try again.</p>
      </div>`;
  }
}

function attachCardListeners(container) {
  container.querySelectorAll('.artwork-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.fav-remove-btn')) return;
      openDetail(card.dataset.id, card.dataset.source);
    });
  });
}

// ── Detail view ───────────────────────────────────────────────────────────────
async function openDetail(id, source) {
  state.previousView = state.currentView;
  showView('detail');
  switchTab('overview');

  $('detailTitle').textContent      = 'Loading…';
  $('detailArtist').textContent     = '';
  $('detailDate').textContent       = '—';
  $('detailMedium').textContent     = '—';
  $('detailDimensions').textContent = '—';
  $('detailDepartment').textContent = '—';
  $('detailMuseum').textContent     = '—';
  $('detailImage').src              = '';
  $('detailLink').href              = '#';

  try {
    const artwork = await apiGetArtwork(source, id);
    state.currentArtwork = artwork;

    $('detailTitle').textContent      = artwork.title || 'Untitled';
    $('detailArtist').textContent     = artwork.artist || 'Unknown Artist';
    $('detailDate').textContent       = artwork.date || '—';
    $('detailMedium').textContent     = artwork.medium || '—';
    $('detailDimensions').textContent = artwork.dimensions || '—';
    $('detailDepartment').textContent = artwork.department || '—';
    $('detailMuseum').textContent     = artwork.museum || '—';

    const imgSrc = artwork.imageFullSize || artwork.image;
    if (imgSrc) {
      $('detailImage').src = imgSrc;
      $('detailImage').alt = artwork.title;
      $('detailImage').classList.remove('d-none');
    } else {
      $('detailImage').classList.add('d-none');
    }

    if (artwork.url) {
      $('detailLink').href = artwork.url;
      $('detailLink').classList.remove('d-none');
    } else {
      $('detailLink').classList.add('d-none');
    }

    updateFavButton(artwork);
  } catch (err) {
    console.error(err);
    $('detailTitle').textContent = 'Error loading artwork';
  }
}

function updateFavButton(artwork) {
  const fav = isFavorite(artwork);
  const btn = $('favBtn');
  $('favBtnText').textContent = fav ? 'Remove from Favorites' : 'Add to Favorites';
  btn.classList.toggle('is-favorite', fav);
  btn.querySelector('i').className = fav ? 'bi bi-heart-fill me-1' : 'bi bi-heart me-1';
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
function switchTab(tab) {
  state.currentTab = tab;

  document.querySelectorAll('#detailTabs .nav-link').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  $('tabOverview').classList.toggle('d-none', tab !== 'overview');
  $('tabBiography').classList.toggle('d-none', tab !== 'biography');
  $('tabRelated').classList.toggle('d-none', tab !== 'related');
  $('tabMap').classList.toggle('d-none', tab !== 'map');

  if (tab === 'biography') loadBiography();
  if (tab === 'related')   loadRelated();
  if (tab === 'map')       showMap(state.currentArtwork);
}

// ── Biography tab ─────────────────────────────────────────────────────────────
async function loadBiography() {
  const artwork = state.currentArtwork;
  if (!artwork) return;

  const artistName = artwork.artist;
  if (!artistName || artistName === 'Unknown Artist') { showBioEmpty(); return; }

  $('bioLoading').classList.remove('d-none');
  $('bioContent').classList.add('d-none');
  $('bioEmpty').classList.add('d-none');

  try {
    const bio = await apiGetArtistBio(artistName);
    if (!bio) { showBioEmpty(); return; }

    $('bioTitle').textContent       = bio.title || artistName;
    $('bioDescription').textContent = bio.description || '';
    $('bioExtract').textContent     = bio.extract || '';

    if (bio.thumbnail) {
      $('bioThumb').src = bio.thumbnail;
      $('bioThumb').alt = bio.title || artistName;
      $('bioImageCol').classList.remove('d-none');
      $('bioTextCol').className = 'col-md-9';
    } else {
      $('bioImageCol').classList.add('d-none');
      $('bioTextCol').className = 'col-md-12';
    }

    $('bioLink').href = bio.url || '#';

    $('bioLoading').classList.add('d-none');
    $('bioContent').classList.remove('d-none');
  } catch {
    showBioEmpty();
  }
}

function showBioEmpty() {
  $('bioLoading').classList.add('d-none');
  $('bioContent').classList.add('d-none');
  $('bioEmpty').classList.remove('d-none');
}

// ── Related works tab ─────────────────────────────────────────────────────────
async function loadRelated() {
  const artwork = state.currentArtwork;
  if (!artwork) return;

  const artistName = artwork.artist;
  $('relatedArtistName').textContent = artistName || '';

  const grid  = $('relatedGrid');
  const empty = $('relatedEmpty');
  grid.innerHTML = Array(4).fill(skeletonCardHTML()).join('');
  empty.classList.add('d-none');

  try {
    const works = await apiGetArtistWorks(artistName, 'both');
    const filtered = works
      .filter(w => !(w.id === artwork.id && w.source === artwork.source))
      .slice(0, 8);

    if (!filtered.length) {
      grid.innerHTML = '';
      empty.classList.remove('d-none');
      return;
    }

    grid.innerHTML = filtered.map(w => `
      <div class="col">
        <div class="card related-card h-100 shadow-sm" data-id="${escapeAttr(w.id)}" data-source="${escapeAttr(w.source)}">
          ${w.image
            ? `<img src="${escapeAttr(w.image)}" class="card-img-top" alt="${escapeAttr(w.title)}" loading="lazy" onerror="this.parentNode.innerHTML='<div class=\\'no-image\\'>🖼️</div>'">`
            : `<div class="no-image">🖼️</div>`}
          <div class="card-body p-2">
            <small class="fw-semibold d-block related-title">${escapeHTML(w.title)}</small>
            <small class="text-muted">${escapeHTML(w.date || '')}</small>
          </div>
        </div>
      </div>`).join('');

    grid.querySelectorAll('.related-card').forEach(card => {
      card.addEventListener('click', () => openDetail(card.dataset.id, card.dataset.source));
    });
  } catch {
    grid.innerHTML = '';
    empty.classList.remove('d-none');
  }
}

// ── Event listeners ───────────────────────────────────────────────────────────
searchBtn.addEventListener('click', () => doSearch(true));

searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') doSearch(true);
});

searchInput.addEventListener('input', debounce(() => {
  $('searchError').classList.add('d-none');
  if (searchInput.value.trim().length > 1) doSearch(true);
}, 300));

hasImageCheck.addEventListener('change', () => { if (state.query) doSearch(true); });
sourceSelect.addEventListener('change',  () => { if (state.query) doSearch(true); });

prevBtn.addEventListener('click', () => {
  if (state.page > 1) { state.page--; doSearch(false); window.scrollTo(0, 0); }
});
nextBtn.addEventListener('click', () => {
  if (state.page < state.totalPages) { state.page++; doSearch(false); window.scrollTo(0, 0); }
});

backBtn.addEventListener('click', () => {
  destroyMap();
  if (state.previousView === 'favorites') {
    renderFavorites();
  } else {
    showView('search');
  }
});


$('favBtn').addEventListener('click', () => {
  if (!state.currentArtwork) return;
  toggleFavorite(state.currentArtwork);
  updateFavButton(state.currentArtwork);
});

document.querySelectorAll('#detailTabs .nav-link').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

$('navSearch').addEventListener('click', () => showView('search'));
$('navBrand').addEventListener('click', (e) => { e.preventDefault(); showView('search'); });
$('navFavorites').addEventListener('click', () => renderFavorites());
$('favGoSearch').addEventListener('click', () => showView('search'));

clearFavBtn.addEventListener('click', () => {
  if (confirm('Remove all favorites?')) {
    saveFavorites([]);
    renderFavorites();
    showToast('All favorites cleared', 'bg-secondary');
  }
});

// Initialise badge count from any persisted favorites
updateFavCount();
