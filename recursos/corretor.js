// Compara a linha digitada com as respostas aceitas e explica a diferença. Nada é executado.
// corrigir(pergunta, texto, dicionario) devolve { tipo, texto }:
//   certo   resposta aceita
//   grafia  escorregão de digitação, não custa nada
//   quase   comando certo, detalhe errado
//   errado  outro comando
window.corretor = (() => {
  // Opções que levam um valor junto: em "-n 5", o 5 pertence ao -n
  const VALOR = { head: 'nc', tail: 'nc', tar: 'f', ping: 'c', ssh: 'pl', usermod: 'G', journalctl: 'pu', 'ssh-keygen': 'tfC', 'ssh-copy-id': 'i', git: 'm', du: 'd', nice: 'n', watch: 'n', sed: 'e', kill: 's', mount: 't', lsblk: 'o', gpg: 'o', nmap: 'p' };
  const LITERAL = new Set(['find', 'nmcli', 'openssl', 'dd']); // opções com uma palavra só, como -name: a ordem importa
  const BARRA = new Set(['sed', 'rsync', 'awk', 'grep']);      // aqui a barra no fim muda o sentido
  const SINAIS = ['2>&1', '&&', '||', '>>', '2>', '|', ';', '>', '<', '&'];

  // Teclados de celular trocam aspas retas por curvas e dois traços por um travessão
  const limpar = t => t.replace(/[“”„]/g, '"').replace(/[‘’]/g, "'").replace(/—/g, '--').replace(/–/g, '-')
    .replace(/\u00a0/g, ' ').trim().replace(/^\$\s+/, '');

  function partir(t) {
    const saida = []; let i = 0, peca = null;
    const fechar = () => { if (peca) saida.push(peca); peca = null; };
    while (i < t.length) {
      const c = t[i];
      if (/\s/.test(c)) { fechar(); i++; continue; }
      const op = SINAIS.find(s => t.startsWith(s, i) && (s[0] !== '2' || !peca));
      if (op) { fechar(); saida.push({ op }); i += op.length; continue; }
      peca ??= { t: '', marca: '' };
      if (c === '"' || c === "'") {
        const fim = t.indexOf(c, i + 1);
        if (fim < 0) return null;
        const dentro = t.slice(i + 1, fim);
        // O que o terminal ainda mexeria dentro destas aspas?
        if (/[*?]/.test(dentro)) peca.marca += 'g';
        if (/\$/.test(dentro)) peca.marca += c === "'" ? 's' : '';
        peca.t += dentro; peca.aspas = true; i = fim + 1;
      } else if (c === '\\' && i + 1 < t.length) { // a barra invertida protege só o próximo sinal
        if (/[*?]/.test(t[i + 1])) peca.marca += 'g';
        if (t[i + 1] === '$') peca.marca += 's';
        peca.t += t[i + 1]; i += 2;
      } else { peca.t += c; i++; }
    }
    fechar();
    return saida;
  }

  function parte(pecas, arquivo) {
    const s = { sudo: false, cmd: '', flags: [], args: [], crus: [] };
    let p = pecas.slice();
    if (p[0]?.t === 'sudo' && p[1] && !p[1].t.startsWith('-')) { s.sudo = true; p.shift(); }
    if (!p.length) return s;
    if (arquivo) { s.cmd = '→'; } else s.cmd = p.shift().t;
    const com = Object.hasOwn(VALOR, s.cmd) ? VALOR[s.cmd] : '';
    if (s.cmd === 'tar' && p[0] && /^[a-zA-Z]+$/.test(p[0].t)) { // estilo antigo: tar czf
      const l = p[0].t; p[0] = { ...p[0], t: '-' + l.replace('f', '') + (l.includes('f') ? 'f' : '') };
    }
    for (let i = 0; i < p.length; i++) {
      const x = p[i], t = x.t;
      if (LITERAL.has(s.cmd) || x.aspas || !/^-./.test(t)) { arg(s, x); continue; }
      if (t.startsWith('--') || /^-\d+$/.test(t) || (s.cmd === 'kill' && /^-[A-Z]{2,}$/.test(t))) { s.flags.push(t); continue; }
      for (let k = 1; k < t.length; k++) {
        if (!com.includes(t[k])) { s.flags.push('-' + t[k]); continue; }
        const resto = t.slice(k + 1), v = (resto || p[++i]?.t || '').replace(/\.service$/, '');
        s.flags.push(`-${t[k]} ${v}`);
        break;
      }
    }
    s.flags = [...new Set(s.flags)].sort();
    return s;
  }
  function arg(s, x) {
    let t = x.t;
    if (!x.aspas) {
      if (t.length > 1 && !BARRA.has(s.cmd)) t = t.replace(/\/+$/, '') || '/';
      if (t.length > 2) t = t.replace(/^\.\//, '');
      if (/^(systemctl|journalctl)$/.test(s.cmd)) t = t.replace(/\.service$/, '');
    }
    const aberto = (/[*?]/.test(t) && !x.marca.includes('g') ? '*' : '') + (/\$/.test(t) && !x.marca.includes('s') ? '$' : '');
    s.args.push(t + (aberto ? '\u0001' + aberto : '')); s.crus.push(t);
  }

  // livre: opções que não atrapalham a tarefa e por isso são deixadas de lado
  function ler(texto, livre = []) {
    const pecas = partir(limpar(texto));
    if (!pecas) return null;
    const grupos = [[]], ops = [];
    for (const p of pecas) p.op ? (ops.push(p.op), grupos.push([])) : grupos.at(-1).push(p);
    if (grupos.length > 1 && !grupos[0].length) { /* linha que começa com > */ }
    const partes = grupos.map((g, i) => parte(g, i > 0 && /[<>]$/.test(ops[i - 1])));
    for (const x of partes) x.flags = x.flags.filter(f => !livre.includes(f.startsWith('--') ? f.split('=')[0] : f.slice(0, 2)));
    const chave = s => JSON.stringify([partes.map(x => [s && x.sudo, x.cmd, x.flags, x.args]), ops]);
    return { partes, ops, chave: chave(true), semSudo: chave(false), cmd: partes[0].cmd };
  }

  // Distância de digitação: troca, falta, sobra ou inversão de uma letra
  function perto(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 2) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    const x = a.slice(i), y = b.slice(i);
    if (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)) return true;
    if (x.slice(1) === y || x === y.slice(1)) return Math.max(a.length, b.length) > 2; // letra a mais ou a menos
    return a.length > 3 && x.slice(1) === y.slice(1);
  }

  const so = (a, b) => a.filter(x => !b.includes(x));
  const lista = a => a.map(x => '`' + x + '`').join(' e ');

  function detalhar(t, alvo) {
    const quase = texto => ({ tipo: 'quase', texto });
    for (let i = 0; i < Math.min(t.partes.length, alvo.partes.length); i++) {
      const d = t.partes[i], a = alvo.partes[i];
      if (d.cmd !== a.cmd) return quase(d.cmd ? `O começo está certo. Confira o que vem depois do sinal, a partir de \`${d.cmd}\`.` : 'O começo está certo. Falta a parte depois do sinal.');
      if (d.sudo !== a.sudo && t.semSudo !== alvo.semSudo && a.sudo) return quase('O comando é esse, mas ele mexe no sistema e precisa do `sudo` na frente. Confira também o resto da linha.');
      const falta = so(a.flags, d.flags), sobra = so(d.flags, a.flags);
      if (falta.length || sobra.length) {
        if (sobra.some(s => falta.some(f => f.slice(0, 2) === s.slice(0, 2) && f.toLowerCase() === s.toLowerCase()))) return quase('Falta pouco: confira as letras maiúsculas e minúsculas do texto.');
        if (sobra.some(s => falta.some(f => f.toLowerCase() === s.toLowerCase()))) return quase('A letra da opção está certa, mas maiúscula e minúscula são coisas diferentes aqui.');
        const v = falta.find(f => f.includes(' ') && sobra.some(s => s.slice(0, 2) === f.slice(0, 2)));
        if (v) return quase(`A opção \`${v.slice(0, 2)}\` está certa. Confira o que vem logo depois dela.`);
        if (!sobra.length) return quase(d.flags.length ? 'Está no caminho. Falta mais uma opção.' : 'O comando é esse. Falta uma opção, que começa com um traço.');
        return quase(falta.length ? `O comando é esse, mas ${lista(sobra)} faz outra coisa. Troque a opção.` : `Quase. Tire ${lista(sobra)}: esta tarefa não pede isso.`);
      }
      if (d.args.join('\n') === a.args.join('\n')) continue;
      if (d.crus.join('\n') === a.crus.join('\n')) {
        const k = d.args.findIndex((x, j) => x !== a.args[j]), c = d.crus[k];
        if (d.args[k].includes('\u0001$')) return quase(`Use aspas simples em volta de \`${c}\`. Sem elas, o terminal mexe no $ antes de o comando ver.`);
        return quase(d.args[k].includes('\u0001') ? `Faltaram as aspas em \`${c}\`. Sem elas, o terminal troca o * pelos nomes da pasta antes de o comando ver.`
          : `Tire as aspas de \`${c}\`. Com elas, o * vira um caractere comum.`);
      }
      if (d.args.length < a.args.length) return quase(d.args.length ? 'O começo está certo, mas ainda falta uma parte da linha.' : 'O comando é esse. Falta dizer o resto: o que fazer, ou com qual arquivo, pasta ou nome.');
      if (d.args.length > a.args.length) return quase('O comando é esse, mas sobrou alguma coisa na linha. Confira os espaços.');
      if ([...d.args].sort().join('\n') === [...a.args].sort().join('\n')) return quase('As peças estão certas, mas a ordem está trocada.');
      const dif = d.args.map((x, j) => j).filter(j => d.args[j] !== a.args[j]), [x, y] = [d.crus[dif[0]], a.crus[dif[0]]];
      if (dif.length === 1 && x.toLowerCase() === y.toLowerCase()) return quase(`Confira \`${x}\`: no Linux, maiúsculas e minúsculas são diferentes.`);
      if (dif.length === 1 && /[a-z]{3}/i.test(y) && perto(x, y)) return { tipo: 'grafia', texto: `Confira a escrita de \`${x}\`: parece que uma letra saiu do lugar. Não custou nada.` };
      return quase(`O comando é esse. Confira \`${x}\`: não é o que a tarefa pede.`);
    }
    if (t.ops.length < alvo.ops.length) return quase('O começo está certo. Falta a outra parte da linha, depois de um sinal.');
    if (t.ops.length > alvo.ops.length) return quase('O começo já resolve. Tire o que vem depois do sinal.');
    return quase('As partes estão certas. Confira o sinal entre elas.');
  }

  function corrigir(p, texto, dic) {
    const t = ler(texto);
    if (!t) return { tipo: 'grafia', texto: 'Você abriu aspas e não fechou. Aspas andam em pares. Não custou nada.' };
    const alvos = p.r.map(r => ler(r)), cmds = [...new Set(alvos.map(a => a.cmd))];
    if (alvos.some(a => a.chave === t.chave)) return { tipo: 'certo', texto: '' };
    const tipo = cmds.includes(t.cmd) ? 'quase' : 'errado';
    const exato = p.e.find(([e]) => ler(e)?.chave === t.chave);
    if (exato) return { tipo, texto: exato[1] };
    if (p.o.length) {
      const solto = ler(texto, p.o).chave;
      if (p.r.some(r => ler(r, p.o).chave === solto)) return { tipo: 'certo', texto: '' };
    }
    const gemeo = alvos.find(a => a.semSudo === t.semSudo);
    if (gemeo) return { tipo: 'quase', texto: t.partes.some((x, i) => x.sudo && !gemeo.partes[i].sudo)
      ? 'O comando está certo, mas aqui o `sudo` sobra. Peça a chave-mestra só quando for mexer no sistema.'
      : 'O comando está certo, mas mexe no sistema. Falta pedir permissão de administrador na frente.' };
    const junto = s => limpar(s).replace(/\s/g, '');
    if (p.r.some(r => junto(r) === junto(texto))) return { tipo: 'grafia', texto: 'As letras estão certas. Confira os espaços: eles separam o comando do resto. Não custou nada.' };
    if (!cmds.includes(t.cmd)) {
      if (cmds.includes(t.cmd.toLowerCase())) return { tipo: 'grafia', texto: 'No Linux, comandos são escritos em minúsculas. Tente de novo, não custou nada.' };
      const nome = p.e.find(([e]) => e === t.cmd);
      if (nome) return { tipo: 'errado', texto: nome[1] };
      if (Object.hasOwn(dic, t.cmd)) return { tipo: 'errado', texto: `O \`${t.cmd}\` faz outra coisa: ${dic[t.cmd]}` };
      if (cmds.some(c => perto(t.cmd, c))) return { tipo: 'grafia', texto: `Quase: confira a escrita de \`${t.cmd}\`. Parece que uma letra saiu do lugar. Não custou nada.` };
      return { tipo: 'errado', texto: `Não conheço \`${t.cmd || texto}\`. Releia a tarefa ou peça uma dica.` };
    }
    const dist = a => a.partes.reduce((n, x, i) => { const y = t.partes[i]; return n + (y ? so(x.flags, y.flags).length + so(y.flags, x.flags).length + so(x.args, y.args).length + so(y.args, x.args).length + (x.sudo !== y.sudo) : 5); }, 5 * Math.max(0, t.partes.length - a.partes.length));
    return detalhar(t, alvos.filter(a => a.cmd === t.cmd).sort((a, b) => dist(a) - dist(b))[0]);
  }
  return { corrigir, ler };
})();
