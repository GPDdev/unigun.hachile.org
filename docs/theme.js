try {
  document.documentElement.dataset.theme = localStorage.getItem('ug-theme') || 'light';
} catch {
  document.documentElement.dataset.theme = 'light';
}
if (location.hostname === 'hachile.org' || location.hostname === 'gpddev.github.io') {
  location.replace('https://unigun.hachile.org/' + location.search + location.hash);
}
