/* localStorage favorites management and favorites view rendering */

const FAV_KEY = 'artExplorer_favorites';

function getFavorites() {
  try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; }
  catch { return []; }
}

function saveFavorites(favs) {
  localStorage.setItem(FAV_KEY, JSON.stringify(favs));
  updateFavCount();
}

function updateFavCount() {
  const count = getFavorites().length;
  const badge = document.getElementById('favCount');
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count;
    badge.classList.remove('d-none');
  } else {
    badge.classList.add('d-none');
  }
}

function isFavorite(artwork) {
  return getFavorites().some(f => f.id === artwork.id && f.source === artwork.source);
}

function toggleFavorite(artwork) {
  let favs = getFavorites();
  if (isFavorite(artwork)) {
    favs = favs.filter(f => !(f.id === artwork.id && f.source === artwork.source));
    saveFavorites(favs);
    showToast('Removed from favorites', 'bg-secondary');
    return false;
  }
  favs.unshift(artwork);
  saveFavorites(favs);
  showToast('Added to favorites!', 'bg-success');
  return true;
}

function renderFavorites() {
  const favs = getFavorites();
  showView('favorites');

  const favGrid    = document.getElementById('favGrid');
  const favEmpty   = document.getElementById('favEmpty');
  const clearFavBtn = document.getElementById('clearFavBtn');

  if (!favs.length) {
    favGrid.innerHTML = '';
    favEmpty.classList.remove('d-none');
    clearFavBtn.classList.add('d-none');
    return;
  }

  favEmpty.classList.add('d-none');
  clearFavBtn.classList.remove('d-none');
  favGrid.innerHTML = favs.map(a => artworkCardHTML(a, { removable: true })).join('');

  favGrid.querySelectorAll('.artwork-card').forEach(card => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('.fav-remove-btn')) return;
      openDetail(card.dataset.id, card.dataset.source);
    });
  });

  favGrid.querySelectorAll('.fav-remove-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const { id, source } = btn.dataset;
      let updated = getFavorites().filter(f => !(f.id === id && f.source === source));
      saveFavorites(updated);
      showToast('Removed from favorites', 'bg-secondary');
      renderFavorites();
    });
  });
}
