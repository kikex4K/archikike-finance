// Aplica el tema antes de pintar para evitar parpadeo.
(function () {
  var t = localStorage.getItem('fz-tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = t;
})();
