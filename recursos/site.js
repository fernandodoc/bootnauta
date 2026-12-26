// Pequenas ajudas usadas em várias páginas. Sem JavaScript, todo o conteúdo continua legível.
(() => {
  // Menu do celular: deixa o item atual à vista
  const atual = document.querySelector('.topo [aria-current]');
  if (atual) { const n = atual.closest('nav'); n.scrollLeft = atual.offsetLeft - n.offsetLeft - n.clientWidth / 3; }

  // Botão de copiar nos exemplos
  if (navigator.clipboard) for (const dt of document.querySelectorAll('.exemplos dt')) {
    const codigo = dt.querySelector('code').textContent;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'copiar'; b.textContent = 'Copiar';
    b.setAttribute('aria-label', 'Copiar ' + codigo);
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(codigo); b.textContent = 'Copiado'; }
      catch { b.textContent = 'Não copiou'; }
      setTimeout(() => (b.textContent = 'Copiar'), 1600);
    };
    dt.append(b);
  }

  // Busca de comandos, sem ligar para acentos
  const filtro = document.getElementById('filtro');
  if (filtro) {
    const limpo = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const itens = [...document.querySelectorAll('.indice li')].map(el => [el, limpo(el.dataset.busca)]);
    const contagem = document.getElementById('contagem');
    const filtrar = () => {
      const partes = limpo(filtro.value).split(/\s+/).filter(Boolean);
      let n = 0;
      for (const [el, texto] of itens) { el.hidden = !partes.every(p => texto.includes(p)); n += !el.hidden; }
      for (const s of document.querySelectorAll('.nivel')) s.hidden = !s.querySelector('li:not([hidden])');
      contagem.textContent = !partes.length ? '' : n ? `${n} ${n === 1 ? 'comando encontrado' : 'comandos encontrados'}`
        : 'Nenhum comando encontrado. Tente uma palavra mais simples, como “apagar” ou “espaço”.';
    };
    filtro.addEventListener('input', filtrar);
    filtrar();
  }

  // Prazos: reavalia com a data de hoje, mesmo que o site não tenha sido gerado de novo
  const d = new Date(), hoje = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  for (const e of document.querySelectorAll('.estado[data-fim]')) if (e.dataset.fim < hoje) { e.className = 'estado fim'; e.textContent = 'Encerrada'; }
})();
