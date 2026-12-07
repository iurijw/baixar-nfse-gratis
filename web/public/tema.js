// Tema antes da primeira pintura: escolha salva ou a do sistema.
(function () {
  try {
    var t = localStorage.getItem('baixar-nfse-gratis:tema');
    if (t !== 'claro' && t !== 'escuro') t = matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
    document.documentElement.dataset.tema = t;
    document.querySelector('meta[name=theme-color]').content = t === 'escuro' ? '#061321' : '#f2f6f9';
  } catch (e) {}
})();
