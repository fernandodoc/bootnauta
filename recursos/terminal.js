// Terminal de treino da página inicial. Tudo acontece na memória do navegador.
(() => {
  const { pastas, manual } = JSON.parse(document.getElementById('dados-terminal').textContent);
  const $ = id => document.getElementById(id);
  const saida = $('saida'), linha = $('linha'), prompt = $('prompt');
  const CASA = '/home/visitante';
  const dir = (c = {}, url) => ({ c, url }), arq = x => ({ x });
  const casa = dir({ 'leia-me.txt': arq('Terminais parecem difíceis porque ninguém mostra o mapa.\nAqui, cada pasta é uma parte do site. Entre com cd e abra com: abrir') });
  for (const [nome, p] of Object.entries(pastas)) {
    casa.c[nome] = dir({ 'sobre.txt': arq(p.d) }, nome + '/');
    for (const f of p.filhos || []) casa.c[nome].c[f] = dir({}, `${nome}/${f}/`);
  }
  const raiz = dir({ home: dir({ visitante: casa }), etc: dir({ hostname: arq('estelar') }), tmp: dir() });
  let aqui = CASA, anterior = CASA;
  const passado = []; let cursor = 0;

  const absoluto = c => {
    if (c === undefined || c === '~') c = CASA;
    else if (c.startsWith('~/')) c = CASA + c.slice(1);
    else if (!c.startsWith('/')) c = aqui + '/' + c;
    const p = [];
    for (const s of c.split('/')) s === '..' ? p.pop() : s && s !== '.' && p.push(s);
    return '/' + p.join('/');
  };
  const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const achar = c => absoluto(c).split('/').filter(Boolean).reduce((n, s) => (n && n.c && tem(n.c, s) ? n.c[s] : null), raiz);
  const pai = c => { const a = absoluto(c), i = a.lastIndexOf('/'); return [achar(a.slice(0, i) || '/'), a.slice(i + 1)]; };
  const curto = c => (c === CASA ? '~' : c.startsWith(CASA + '/') ? '~' + c.slice(CASA.length) : c);

  function escrever(texto, classe) {
    const p = document.createElement('p');
    if (classe) p.className = classe;
    p.append(texto); saida.append(p);
    while (saida.children.length > 300) saida.firstChild.remove();
    saida.scrollTop = saida.scrollHeight;
  }
  const erro = t => { throw new Error(t); };

  const semOpcoes = a => a.filter(x => !/^-./.test(x));
  const comandos = {
    ajuda: () => 'Para se mover: pwd, ls, cd\nPara ler: cat, man, history\nPara criar: mkdir, touch, echo, cp, mv, rm\nOutros: whoami, date, uname, clear\nPara visitar a página da pasta em que você está: abrir\n\nSeta para cima repete o último comando. Tab completa nomes.',
    pwd: () => aqui,
    whoami: () => 'visitante',
    hostname: () => 'estelar',
    date: () => new Date().toLocaleString('pt-BR'),
    uname: a => (a.includes('-a') ? 'Linux estelar (simulado no seu navegador) GNU/Linux' : 'Linux'),
    clear: () => { saida.replaceChildren(); },
    history: () => passado.map((c, i) => `${String(i + 1).padStart(4)}  ${c}`).join('\n'),
    echo: a => a.join(' '),
    ls(a) {
      const alvo = semOpcoes(a)[0], n = achar(alvo ?? '.');
      if (!n) erro(`ls: “${alvo}” não existe aqui`);
      if (!n.c) return alvo;
      const f = document.createDocumentFragment();
      const nomes = Object.keys(n.c).sort(), detalhe = a.some(x => /^-\w*l/.test(x));
      nomes.forEach((k, i) => {
        const s = document.createElement('span');
        s.textContent = k + (n.c[k].c ? '/' : '');
        if (n.c[k].c) s.className = 'pasta';
        if (detalhe) f.append(n.c[k].c ? 'pasta    ' : 'arquivo  ');
        f.append(s, i < nomes.length - 1 ? (detalhe ? '\n' : '   ') : '');
      });
      return nomes.length ? f : '';
    },
    cd(a) {
      const alvo = a[0] === '-' ? anterior : a[0], n = achar(alvo);
      if (!n) erro(`cd: “${a[0]}” não existe aqui. Rode ls para ver o que há`);
      if (!n.c) erro(`cd: “${a[0]}” é um arquivo. Para ler, use cat`);
      anterior = aqui; aqui = absoluto(alvo);
      return n.url ? 'Para visitar esta parte do site, digite abrir' : '';
    },
    cat(a) {
      if (!a.length) erro('cat: diga qual arquivo ler. Exemplo: cat leia-me.txt');
      return a.map(c => {
        const n = achar(c);
        if (!n) erro(`cat: “${c}” não existe aqui`);
        if (n.c) erro(`cat: “${c}” é uma pasta. Para ver dentro dela, use ls`);
        return n.x;
      }).join('\n');
    },
    mkdir(a) {
      const nomes = semOpcoes(a);
      if (!nomes.length) erro('mkdir: diga o nome da pasta. Exemplo: mkdir base');
      for (const c of nomes) {
        const [p, nome] = pai(c);
        if (!p || !p.c) erro(`mkdir: o caminho de “${c}” não existe`);
        if (!nome || tem(p.c, nome)) erro(`mkdir: “${c}” já existe`);
        p.c[nome] = dir();
      }
      return '';
    },
    touch(a) {
      if (!a.length) erro('touch: diga o nome do arquivo');
      for (const c of a) { const [p, nome] = pai(c); if (!p || !p.c) erro('touch: caminho não encontrado'); if (!tem(p.c, nome)) p.c[nome] = arq(''); }
      return '';
    },
    cp: a => transferir('cp', a, false),
    mv: a => transferir('mv', a, true),
    rm(a) {
      const nomes = semOpcoes(a);
      if (!nomes.length) erro('rm: diga o que apagar');
      for (const c of nomes) {
        const [p, nome] = pai(c), n = achar(c);
        if (!n) erro(`rm: “${c}” não existe aqui`);
        if (n.c && !a.some(x => /^-\w*r/i.test(x))) erro(`rm: “${c}” é uma pasta. Para apagar com tudo dentro, use rm -r`);
        if (n.url || (aqui + '/').startsWith(absoluto(c) + '/')) erro('rm: esta pasta faz parte da estação e está protegida');
        delete p.c[nome];
      }
      return '';
    },
    man(a) {
      const chave = a[0] && (tem(manual, a[0]) ? a[0] : Object.keys(manual).find(k => k.split(/[ ,]+/).includes(a[0])));
      if (!chave) erro(a[0] ? `man: não há manual para “${a[0]}” aqui` : 'man: diga o comando. Exemplo: man ls');
      const [faz, analogia, ex] = manual[chave];
      return `${chave}: ${faz}\n${analogia}\nExemplo: ${ex}`;
    },
    abrir(a) {
      const n = achar(a[0] ?? '.');
      if (n === casa) return 'Você já está no início. Entre em uma pasta com cd e tente de novo';
      if (!n || !n.url) erro('abrir: não há página do site ligada a este lugar');
      setTimeout(() => window.saltar(n.url), 250);
      return 'Iniciando salto…';
    },
    sudo: () => 'visitante não está na lista de quem pode usar sudo. Este incidente será relatado… brincadeira. Aqui você não precisa dele.',
    exit: () => 'Deste terminal ninguém é expulso. Para sair, feche a aba.',
  };
  comandos.help = comandos.ajuda; comandos['xdg-open'] = comandos.open = comandos.abrir; comandos.rmdir = a => comandos.rm(['-r', ...a]);

  function transferir(qual, a, move) {
    const [de, para] = semOpcoes(a);
    if (!de || !para) erro(`${qual}: diga a origem e o destino. Exemplo: ${qual} diario.txt copia.txt`);
    const n = achar(de);
    if (!n) erro(`${qual}: “${de}” não existe aqui`);
    if (n.c) erro(`${qual}: neste treino, só arquivos podem ser ${move ? 'movidos' : 'copiados'}`);
    let [p, nome] = pai(para); const d = achar(para);
    if (d && d.c) { p = d; nome = pai(de)[1]; }
    if (!p || !p.c) erro(`${qual}: o destino não existe`);
    if (p.c[nome] === n) erro(`${qual}: origem e destino são o mesmo arquivo`);
    p.c[nome] = arq(n.x);
    if (move) { const [o, on] = pai(de); delete o.c[on]; }
    return '';
  }

  const partir = t => [...t.matchAll(/"([^"]*)"|'([^']*)'|(&&|>>|>|\||;)|([^\s"'>|;&]+)/g)].map(m => (m[3] ? { op: m[3] } : m[1] ?? m[2] ?? m[4]));

  function executar(texto) {
    const grupos = [[]];
    for (const p of partir(texto)) p.op === '&&' || p.op === ';' ? grupos.push([]) : grupos.at(-1).push(p);
    for (const g of grupos) {
      if (!g.length) continue;
      if (g.some(p => p.op === '|')) erro('Este treino ainda não entende |. Experimente no seu Linux');
      const i = g.findIndex(p => p.op), args = i < 0 ? g : g.slice(0, i), nome = args[0];
      if (!nome || !tem(comandos, nome)) erro(`${nome || texto}: comando não encontrado. Digite ajuda para ver os que existem aqui`);
      const r = comandos[nome](args.slice(1));
      if (i >= 0) {
        if (!g[i + 1]) erro('Faltou o nome do arquivo depois do sinal >');
        const [p, arquivo] = pai(g[i + 1]);
        if (!p || !p.c || (p.c[arquivo] && p.c[arquivo].c)) erro('Não dá para gravar nesse lugar');
        const t = typeof r === 'string' ? r : r ? r.textContent : '';
        p.c[arquivo] = arq(g[i].op === '>>' && p.c[arquivo] ? p.c[arquivo].x + '\n' + t : t);
      } else if (r) escrever(r);
      conferir(nome, args, i >= 0 ? g[i].op : '');
    }
  }

  // Missões: [texto, teste, o que a pessoa aprendeu, atalho para o celular]
  const em = f => aqui === CASA + '/' + f;
  const missoes = [
    ['descubra em que pasta você está. Digite `pwd`.', c => c === 'pwd', 'Isso é um caminho: a pasta visitante está dentro de home, como um quarto dentro da casa.', 'pwd'],
    ['olhe em volta. Digite `ls`.', c => c === 'ls', 'Nomes com / no fim são pastas. Os outros são arquivos.', 'ls'],
    ['leia o arquivo. Digite `cat leia-me.txt`.', (c, a) => c === 'cat' && /leia-me/.test(a[1]), 'cat mostra o arquivo inteiro, como desdobrar um bilhete.', 'cat leia-me.txt'],
    ['crie uma pasta. Digite `mkdir base`.', () => achar('~/base'), 'Nenhuma mensagem apareceu, e isso é bom: no Linux, silêncio quer dizer que deu certo.', 'mkdir base'],
    ['entre nela. Digite `cd base`.', () => em('base'), 'Repare no começo da linha: ele sempre mostra onde você está.', 'cd base'],
    ['grave uma frase. Digite `echo "cheguei" > diario.txt`.', (c, a, op) => c === 'echo' && op, 'O sinal > pegou o que iria para a tela e guardou em um arquivo.', 'echo "cheguei" > diario.txt'],
    ['leia o que você gravou. Digite `cat diario.txt`.', (c, a) => c === 'cat' && /diario/.test(a[1]), 'Missão cumprida. Você já sabe andar, criar, gravar e ler. É assim que começa.', 'cat diario.txt'],
  ];
  let feita = 0;
  function conferir(c, a, op) {
    if (feita >= missoes.length || !missoes[feita][1](c, a, op)) return;
    escrever(missoes[feita][2], 'bom');
    feita++;
    mostrarMissao();
  }
  function mostrarMissao() {
    $('missao-barra').value = feita;
    const alvo = $('missao-texto'), teclas = $('teclas');
    teclas.replaceChildren();
    if (feita === missoes.length) {
      const a = Object.assign(document.createElement('a'), { href: 'comandos/basico/', textContent: 'comandos básicos' });
      alvo.replaceChildren('Você concluiu as 7 missões. Continue nos ', a, ' ou explore à vontade.');
      return;
    }
    const m = missoes[feita];
    alvo.replaceChildren(`Missão ${feita + 1} de ${missoes.length}: `, ...m[0].split('`').map((t, i) => (i % 2 ? Object.assign(document.createElement('code'), { textContent: t }) : t)));
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Digitar para mim' });
    b.onclick = () => { linha.value = m[3]; linha.focus(); };
    teclas.append(b);
  }

  $('entrada').addEventListener('submit', ev => {
    ev.preventDefault();
    const t = linha.value.trim();
    linha.value = '';
    const eco = document.createDocumentFragment(), b = document.createElement('b');
    b.textContent = t; eco.append(curto(aqui) + '$ ', b);
    escrever(eco, 'digitado');
    if (!t) return;
    passado.push(t); cursor = passado.length;
    try { executar(t); } catch (e) { escrever(e.message, 'falha'); }
    prompt.textContent = `visitante@estelar:${curto(aqui)}$`;
  });
  linha.addEventListener('keydown', ev => {
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      cursor = Math.max(0, Math.min(passado.length, cursor + (ev.key === 'ArrowUp' ? -1 : 1)));
      linha.value = passado[cursor] ?? '';
    } else if (ev.key === 'Tab' && !ev.shiftKey && linha.value) {
      const partes = linha.value.split(' '), ult = partes.at(-1), barra = ult.lastIndexOf('/') + 1;
      const base = partes.length === 1 ? comandos : (achar(ult.slice(0, barra) || '.') || {}).c || {};
      const op = Object.keys(base).filter(k => k.startsWith(ult.slice(barra)));
      if (!op.length || !ult) return; // sem o que completar, Tab segue para o próximo controle
      ev.preventDefault();
      if (op.length === 1) { partes[partes.length - 1] = ult.slice(0, barra) + op[0] + (base[op[0]].c ? '/' : ' '); linha.value = partes.join(' '); }
      else escrever(op.join('   '));
    } else if (ev.key === 'l' && ev.ctrlKey) { ev.preventDefault(); saida.replaceChildren(); }
  });
  saida.addEventListener('click', () => { if (!String(getSelection())) linha.focus(); });
  mostrarMissao();
})();
