// Rodadas de perguntas, pontos, revisão espaçada e mapa de estrelas. O progresso fica só neste navegador.
(() => {
  const { perguntas, dicionario } = JSON.parse(document.getElementById('dados-treino').textContent);
  const $ = id => document.getElementById(id);
  const TAMANHO = 10, ESPERA = [0, 1, 3, 7, 21], VALOR = [0, 10, 15, 20], RESTA = [1, .7, .4, .2], LACA = 'bootnauta-treino';
  const DOMINIO = 3; // acertos em dias diferentes para a estrela acender de vez
  const hoje = () => { const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };

  // Progresso: q[id] = [degrau, dia em que volta]
  let meu = { pontos: 0, recorde: 0, q: {} }, guarda = true;
  try {
    const lido = JSON.parse(localStorage.getItem(LACA));
    if (lido && typeof lido.q === 'object' && lido.q) meu = { pontos: +lido.pontos || 0, recorde: +lido.recorde || 0, q: lido.q };
  } catch { guarda = false; }
  const salvar = () => { try { localStorage.setItem(LACA, JSON.stringify(meu)); } catch { guarda = false; } };
  const degrau = p => meu.q[p.i]?.[0] ?? -1;
  const volta = p => meu.q[p.i]?.[1] ?? Infinity;

  // Texto com `código`, sem nunca interpretar HTML
  const rico = t => t.split('`').map((x, i) => (i % 2 ? Object.assign(document.createElement('code'), { textContent: x }) : x));
  const criar = (tag, classe, ...filhos) => { const e = document.createElement(tag); if (classe) e.className = classe; e.append(...filhos); return e; };
  const botao = (texto, acao, classe) => { const b = criar('button', classe, texto); b.type = 'button'; b.onclick = acao; return b; };
  const embaralhar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ------------------------------------------------------------- mapa
  const porComando = {};
  for (const p of perguntas) (porComando[p.k] ??= []).push(p);
  const brilho = k => { const d = porComando[k].map(degrau), m = Math.min(...d); return m >= DOMINIO ? 3 : m >= 1 ? 2 : Math.max(...d) >= 0 ? 1 : 0; };
  const NOMES = ['ainda não treinado', 'começou a treinar', 'aprendendo', 'dominado'];
  function pintar() {
    for (const ceu of document.querySelectorAll('.constelacao')) {
      let n = 0, total = 0;
      for (const e of ceu.querySelectorAll('[data-k]')) {
        const b = brilho(e.dataset.k), antes = e.dataset.b;
        e.dataset.b = b; n += b === 3; total++;
        e.classList.toggle('subiu', antes !== undefined && b > +antes);
        e.setAttribute('aria-label', `${e.dataset.nome}: ${NOMES[b]}`);
      }
      ceu.querySelector('.conta').textContent = `${n} de ${total} dominados`;
    }
    for (const b of document.querySelectorAll('[data-nivel]')) {
      const ps = doNivel(b.dataset.nivel), novas = ps.filter(p => degrau(p) < 0).length, rever = ps.filter(p => volta(p) <= hoje()).length;
      b.querySelector('small').textContent = [rever && `${rever} para revisar`, novas && `${novas} ${novas === 1 ? 'nova' : 'novas'}`].filter(Boolean).join(', ') || 'Em dia. Dá para treinar mais';
    }
    $('total').textContent = meu.pontos;
    $('recorde').textContent = meu.recorde;
    $('apagar').hidden = !Object.keys(meu.q).length;
  }

  // ----------------------------------------------------------- rodada
  const doNivel = n => (n === 'todos' ? perguntas : perguntas.filter(p => p.n === n));
  function escolher(n) {
    const todas = embaralhar(doNivel(n).slice()), h = hoje();
    const rever = todas.filter(p => volta(p) <= h).sort((a, b) => volta(a) - volta(b));
    const novas = todas.filter(p => degrau(p) < 0).sort((a, b) => a.g - b.g);
    const extras = todas.filter(p => volta(p) > h && degrau(p) >= 0).sort((a, b) => volta(a) - volta(b));
    const vagas = TAMANHO - Math.min(3, novas.length); // sempre sobra lugar para novidade
    const lote = rever.slice(0, vagas);
    for (const p of [...novas, ...rever.slice(vagas), ...extras]) if (lote.length < TAMANHO) lote.push(p);
    return lote.sort((a, b) => a.g - b.g).map(p => ({ p, denovo: false }));
  }

  const saida = $('t-saida'), linha = $('t-linha'), teclas = $('t-teclas');
  let nivel = '', fila = [], n = 0, seq = 0, ganho = 0, deprimeira = 0, rever = new Set(), ajudas = 0, dicas = 0, errou = false, aberta = false;

  const escrever = (texto, classe) => {
    const e = criar('p', classe, ...(typeof texto === 'string' ? rico(texto) : texto));
    saida.append(e); saida.scrollTop = saida.scrollHeight; return e;
  };
  const vale = () => (fila[n].denovo ? 5 : Math.round(VALOR[fila[n].p.g] * RESTA[Math.min(ajudas, 3)]));

  function placar() {
    $('t-pontos').textContent = ganho; $('t-seq').textContent = seq;
    $('t-vale').textContent = aberta ? vale() : 0;
  }
  function comecar(qual) {
    nivel = qual; fila = escolher(qual); n = seq = ganho = deprimeira = 0; rever = new Set();
    $('escolha').hidden = true; $('fim').hidden = true; $('jogo').hidden = false;
    $('jogo').className = 'console ' + (qual === 'todos' ? '' : qual);
    mostrar();
    $('jogo').scrollIntoView({ block: 'start' });
  }
  function mostrar() {
    const { p, denovo } = fila[n];
    ajudas = dicas = 0; errou = false; aberta = true;
    $('t-numero').textContent = `Pergunta ${n + 1} de ${fila.length}${denovo ? ', de volta' : ''}`;
    $('t-pede').replaceChildren(...rico(p.q));
    $('t-barra').max = fila.length; $('t-barra').value = n;
    saida.replaceChildren();
    linha.value = ''; linha.readOnly = false; linha.placeholder = 'digite o comando';
    $('t-enviar').textContent = 'Enter';
    teclas.replaceChildren(botao('Dica', dica), botao('Ver resposta', desistir));
    placar(); linha.focus({ preventScroll: true });
  }
  function dica() {
    const { p } = fila[n], cmd = corretor.ler(p.r[0]).cmd;
    dicas++; ajudas++;
    if (dicas === 1) escrever(['Dica: ', ...rico(p.a)], 'sugestao');
    else {
      escrever(p.g === 1 ? `Dica: começa com \`${cmd[0]}\` e tem ${cmd.length} ${cmd.length === 1 ? 'letra' : 'letras'}.` : `Dica: o comando principal é \`${cmd}\`. Falta montar a linha.`, 'sugestao');
      teclas.firstChild.remove();
    }
    placar(); linha.focus({ preventScroll: true });
  }
  // Volta três perguntas depois, uma vez só
  function marcar() {
    const atual = fila[n], k = atual.p.i;
    rever.add(atual.p);
    meu.q[k] = [0, hoje()]; salvar();
    if (!atual.denovo) fila.splice(Math.min(n + 4, fila.length), 0, { p: atual.p, denovo: true });
  }
  function desistir() {
    const { p } = fila[n];
    seq = 0; marcar();
    escrever(`A resposta é \`${p.r[0]}\``, 'resposta');
    fechar(p);
  }
  function acertar() {
    const { p, denovo } = fila[n], limpo = !ajudas && !errou;
    const pts = vale(), bonus = limpo && !denovo ? Math.min(seq * 2, 10) : 0;
    if (limpo) seq++;
    ganho += pts + bonus; meu.pontos += pts + bonus; meu.recorde = Math.max(meu.recorde, seq);
    if (errou) marcar(); // acertou depois de trocar o comando: vale rever
    else {
      const d = Math.max(degrau(p), 0);
      if (!limpo) meu.q[p.i] = [Math.min(d, 1), hoje() + 1];
      else if (degrau(p) < 0 || volta(p) <= hoje()) { const s = Math.min(d + 1, 4); meu.q[p.i] = [s, hoje() + ESPERA[s]]; }
      if (limpo && !denovo) deprimeira++;
      if (denovo) rever.add(p);
    }
    salvar();
    escrever(`Certo! Mais ${pts} pontos${bonus ? ` e ${bonus} de bônus pela sequência` : ''}.`, 'bom');
    fechar(p);
  }
  function fechar(p) {
    escrever([...rico(p.d + ' '), Object.assign(document.createElement('a'), { href: p.l, target: '_blank', textContent: 'Ver a explicação completa' })]);
    aberta = false; linha.value = ''; linha.readOnly = true; linha.placeholder = '';
    const ultima = n + 1 === fila.length;
    $('t-enviar').textContent = ultima ? 'Ver resultado' : 'Próxima';
    teclas.replaceChildren();
    $('t-barra').value = n + 1;
    placar(); pintar(); linha.focus({ preventScroll: true });
  }
  function terminar() {
    $('jogo').hidden = true; $('fim').hidden = false;
    $('fim-pontos').textContent = `${ganho} pontos nesta rodada`;
    const total = fila.filter(f => !f.denovo).length;
    $('fim-resumo').textContent = `Você acertou ${deprimeira} de ${total} de primeira, sem ajuda. ` + (rever.size ? 'Vale reler estes:' : 'O que você acertou volta daqui a alguns dias, para não escapar da memória.');
    $('fim-rever').replaceChildren(...[...rever].map(p => criar('li', '', Object.assign(document.createElement('a'), { href: p.l, textContent: p.r[0] }), criar('span', '', p.q))));
    $('guardado').hidden = guarda;
    $('fim-titulo').focus({ preventScroll: true }); $('fim').scrollIntoView({ block: 'start' });
  }

  $('t-entrada').addEventListener('submit', ev => {
    ev.preventDefault();
    if (!aberta) { n++; n < fila.length ? mostrar() : terminar(); return; }
    const t = linha.value.trim();
    if (!t) return;
    escrever(['~$ ', criar('b', '', t)], 'digitado');
    const r = corretor.corrigir(fila[n].p, t, dicionario);
    if (r.tipo === 'certo') return acertar();
    escrever(r.texto, r.tipo === 'errado' ? 'falha' : 'sugestao');
    if (r.tipo !== 'grafia') ajudas++;
    if (r.tipo === 'errado') { errou = true; seq = 0; }
    placar(); linha.select();
  });
  saida.addEventListener('click', ev => { if (!String(getSelection()) && !ev.target.closest('a')) linha.focus(); });
  for (const b of document.querySelectorAll('[data-nivel]')) b.onclick = () => comecar(b.dataset.nivel);
  const sair = () => { $('jogo').hidden = $('fim').hidden = true; $('escolha').hidden = false; pintar(); $('escolha').scrollIntoView({ block: 'nearest' }); };
  $('t-sair').onclick = sair; $('fim-nivel').onclick = sair;
  $('fim-outra').onclick = () => comecar(nivel);
  const apagar = $('apagar'), rotulo = apagar.textContent;
  apagar.onclick = () => {
    if (apagar.dataset.certeza) { meu = { pontos: 0, recorde: 0, q: {} }; try { localStorage.removeItem(LACA); } catch { /* nada guardado */ } }
    const pedir = !apagar.dataset.certeza;
    if (pedir) { apagar.dataset.certeza = 1; apagar.textContent = 'Apagar mesmo? Não dá para desfazer'; }
    else { delete apagar.dataset.certeza; apagar.textContent = rotulo; pintar(); }
  };
  apagar.onblur = () => { delete apagar.dataset.certeza; apagar.textContent = rotulo; };

  $('treino').hidden = false;
  pintar();
  const pedido = document.getElementById(location.hash.slice(1));
  if (pedido?.dataset.nivel) comecar(pedido.dataset.nivel);
})();
