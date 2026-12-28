// Máquina em 3D, em WebGL puro: sem bibliotecas, para carregar rápido.
// Só redesenha quando algo muda. Os textos vêm de conteudo/maquina.toml.
(() => {
  const dados = JSON.parse(document.getElementById('dados-maquina').textContent);
  const sim = document.getElementById('simulador'), tela = document.getElementById('cena');
  const gl = tela.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) return; // sem WebGL, fica o texto da página
  sim.hidden = false;
  const rotulos = sim.querySelector('.rotulos'), painel = sim.querySelector('.painel'), modos = sim.querySelector('.modos');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Formas
  const COR = {
    placa: [.10, .33, .34], metal: [.55, .65, .70], escuro: [.12, .20, .25], ouro: [.93, .74, .37], ciano: [.45, .84, .80],
    ferrugem: [.90, .48, .34], lilas: [.70, .58, .93], claro: [.86, .92, .94], azul: [.22, .45, .62],
  };
  const caixa = (x, y, z, l, a, p, cor, luz = 0) => ({ x, y, z, l, a, p, cor, luz });
  const cilindro = (x, y, z, r, a, cor, luz = 0) => ({ x, y, z, l: r * 2, a, p: r * 2, r, cor, luz });

  const memoria = (x, z) => [0, 1, 2, 3].map(i => caixa(x + i * .2, .33, z, .09, .5, 1.3, i % 2 ? 'azul' : 'ciano'));
  const CENAS = {
    camadas: {
      hardware: [caixa(0, 0, 0, 4.4, .16, 3.2, 'placa'), caixa(-.7, .16, -.3, 1, .16, 1, 'metal'), caixa(-.7, .27, -.3, .6, .08, .6, 'ouro'), ...memoria(.5, -.4),
        caixa(-.3, .2, 1.1, 2.6, .24, .5, 'escuro'), cilindro(-.9, .36, 1.1, .2, .08, 'metal'), cilindro(.2, .36, 1.1, .2, .08, 'metal'), caixa(1.75, .18, .9, .5, .2, .9, 'azul'), caixa(-1.85, .2, -.2, .3, .24, 1.8, 'metal')],
      kernel: [caixa(0, 0, 0, 4.4, .12, 3.2, 'escuro'), cilindro(0, .26, 0, .72, .4, 'ouro', .55), cilindro(0, .1, 0, 1.25, .1, 'ferrugem'),
        ...[[-1.7, -1.1], [1.7, -1.1], [-1.7, 1.1], [1.7, 1.1]].flatMap(([x, z]) => [caixa(x, .17, z, .5, .22, .5, 'ouro'), caixa(x / 2, .09, z, Math.abs(x), .05, .07, 'ouro', .4)]), caixa(0, .09, 0, .07, .05, 2.2, 'ouro', .4)],
      base: [caixa(0, 0, 0, 4.4, .12, 3.2, 'escuro'), caixa(-.75, .3, 0, 2.3, .48, 2.2, 'claro'), caixa(-1.35, .56, -.55, .5, .05, .12, 'ciano', .8), caixa(-.7, .56, -.1, 1.4, .05, .12, 'ciano', .6), caixa(-.95, .56, .35, .9, .05, .12, 'ciano', .6),
        ...[-.9, -.3, .3, .9].map((z, i) => caixa(1.2, .2, z, 1, .28, .36, i % 2 ? 'metal' : 'azul'))],
      pacotes: [caixa(0, 0, 0, 4.4, .12, 3.2, 'escuro'), ...[[-1.4, -.7], [-.4, -.7], [.6, -.7], [-1.4, .4], [-.4, .4], [1.5, .3]].flatMap(([x, z], i) => [caixa(x, .35, z, .75, .58, .75, i % 3 ? 'ferrugem' : 'ouro'), caixa(x, .65, z, .16, .03, .76, 'claro')])],
      gnome: [caixa(0, 0, 0, 4.4, .12, 3.2, 'escuro'), caixa(0, .09, 0, 4, .07, 2.8, 'azul', .15), caixa(-.6, .19, .15, 2, .1, 1.5, 'claro'), caixa(-.6, .26, -.5, 2, .05, .2, 'lilas', .4), caixa(1.05, .27, .4, 1.3, .1, 1.1, 'claro'), caixa(1.05, .34, -.06, 1.3, .05, .18, 'lilas', .4), caixa(0, .15, -1.3, 4, .06, .18, 'lilas', .5)],
      apps: [[-1.5, -.6, 'ferrugem'], [-.5, -.6, 'ouro'], [.5, -.6, 'ciano'], [1.5, -.6, 'lilas'], [-1, .55, 'ciano'], [0, .55, 'lilas'], [1, .55, 'ferrugem']].map(([x, z, c]) => caixa(x, .2, z, .72, .4, .72, c, .12)),
    },
    pecas: {
      placa: [caixa(0, 0, 0, 5, .12, 4, 'placa'), ...[-1.2, -.6, 0, .6].map(z => caixa(2.3, .16, z, .24, .2, .4, 'metal')), caixa(-.4, .1, .75, 2.8, .1, .14, 'escuro'), caixa(-.4, .1, 1.7, 2.8, .1, .14, 'escuro'), caixa(-1, .08, -.2, .06, .05, 1.8, 'ouro', .3), caixa(.4, .08, .2, 1.8, .05, .06, 'ouro', .3)],
      cpu: [caixa(-1, .16, -.8, 1, .14, 1, 'metal'), caixa(-1, .27, -.8, .7, .08, .7, 'ouro', .25)],
      ram: memoria(.4, -.9),
      ssd: [caixa(1.4, .14, .7, 1.1, .1, .4, 'azul'), caixa(1.2, .21, .7, .32, .06, .3, 'escuro'), caixa(1.65, .21, .7, .32, .06, .3, 'escuro')],
      gpu: [caixa(-.4, .7, 1.25, 3, .9, .3, 'escuro'), cilindro(-1.2, 1.18, 1.25, .1, .06, 'metal'), ...[-1.15, -.05].map(x => caixa(x, .7, 1.42, .8, .66, .05, 'ferrugem')), caixa(-.4, 1.17, 1.25, 3, .05, .3, 'ferrugem', .3)],
      rede: [caixa(2.15, .28, 1.45, .7, .4, .6, 'claro'), caixa(2.51, .26, 1.45, .03, .22, .3, 'ciano', .8)],
      fonte: [caixa(-3.5, .5, .2, 1.2, 1.1, 2, 'metal'), cilindro(-3.5, 1.07, .2, .42, .05, 'escuro'), caixa(-2.7, .2, -.5, .7, .07, .1, 'ouro', .3)],
    },
  };
  // Root e usuário comum: um prédio com três salas. Cada porta desliza, e o personagem caminha.
  const SALAS = { casa: -2.1, vizinho: 0, sistema: 2.1 };
  const parede = (x, z, l, p) => caixa(x, .44, z, l, .82, p, 'metal');
  CENAS.acesso = {
    predio: [caixa(0, 0, 0, 6.6, .12, 4.4, 'escuro'), parede(0, -2.1, 6.4, .1), ...[-3.15, -1.05, 1.05, 3.15].map(x => parede(x, -1.05, .1, 2.1)),
      ...Object.values(SALAS).flatMap(x => [parede(x - .73, 0, .64, .1), parede(x + .73, 0, .64, .1)])],
    casa: [caixa(-2.1, .08, -1.05, 2, .05, 2, 'ciano', .1), caixa(-2.6, .24, -1.5, .7, .26, .9, 'claro'), caixa(-2.6, .4, -1.82, .6, .1, .24, 'ciano', .3), caixa(-1.45, .3, -1.7, .7, .4, .4, 'ouro'), caixa(-1.45, .53, -1.7, .3, .05, .22, 'claro', .5)],
    vizinho: [caixa(0, .08, -1.05, 2, .05, 2, 'lilas', .1), caixa(.5, .24, -1.5, .7, .26, .9, 'claro'), caixa(.5, .4, -1.82, .6, .1, .24, 'lilas', .3), caixa(-.6, .4, -1.75, .6, .6, .3, 'azul')],
    sistema: [caixa(2.1, .08, -1.05, 2, .05, 2, 'ferrugem', .1)],
    maquinas: [cilindro(1.5, .42, -1.6, .34, .62, 'ouro', .2), cilindro(1.5, .78, -1.6, .2, .1, 'ferrugem', .3), cilindro(2.7, .42, -1.6, .34, .62, 'ouro', .2), cilindro(2.7, .78, -1.6, .2, .1, 'ferrugem', .3), caixa(2.1, .45, -1.75, .5, .7, .3, 'azul'), caixa(2.1, .6, -1.58, .34, .08, .04, 'ciano', .9), caixa(2.1, .42, -1.58, .34, .08, .04, 'ciano', .9)],
    ...Object.fromEntries(Object.entries(SALAS).map(([id, x]) => ['porta-' + id, [caixa(x, .42, .1, .84, .74, .08, 'ouro', .15), caixa(x + .28, .42, .16, .07, .14, .05, 'escuro')]])),
    sudo: [caixa(.95, .3, 1.45, .34, .48, .8, 'azul'), caixa(.95, .57, 1.45, .24, .05, .34, 'claro', .5), cilindro(1.4, .38, 1.45, .19, .64, 'ouro', .15), cilindro(1.4, .83, 1.45, .14, .22, 'claro'), cilindro(1.4, .97, 1.45, .17, .07, 'ouro', .2)],
    ana: [cilindro(0, .36, 0, .18, .6, 'ciano', .35), cilindro(0, .79, 0, .14, .22, 'claro', .2)],
    root: [cilindro(0, .4, 0, .23, .68, 'ferrugem', .4), cilindro(0, .87, 0, .16, .24, 'claro', .2), cilindro(0, 1.03, 0, .18, .1, 'ouro', .7)],
  };
  const NOMES = { camadas: Object.fromEntries(dados.camada.map(c => [c.id, c])), pecas: Object.fromEntries(dados.peca.map(c => [c.id, c])) };
  const CURTO = { pacotes: 'Pacotes', gnome: 'Ambiente gráfico', cpu: 'Processador', ram: 'Memória RAM', ssd: 'SSD', gpu: 'Placa de vídeo', rede: 'Rede', fonte: 'Fonte', base: 'Shell', casa: 'Sua pasta', vizinho: 'Pasta do Beto', sistema: 'Sistema', sudo: 'sudo', ana: '$ ana', root: '# root' };
  const MUDAS = /^(predio|maquinas|porta-.*)$/; // partes da cena sem rótulo

  function malha(formas) {
    const v = [], tri = (a, b, c, n, f) => { for (const p of [a, b, c]) v.push(...p, ...n, ...COR[f.cor], f.luz); };
    for (const f of formas) {
      const { x, y, z } = f, X = f.l / 2, Y = f.a / 2, Z = f.p / 2;
      if (f.r) {
        const N = 28;
        for (let i = 0; i < N; i++) {
          const a = i / N * 2 * Math.PI, b = (i + 1) / N * 2 * Math.PI, m = (a + b) / 2;
          const p = (t, h) => [x + Math.cos(t) * f.r, y + h, z + Math.sin(t) * f.r], n = [Math.cos(m), 0, Math.sin(m)];
          tri(p(a, -Y), p(a, Y), p(b, Y), n, f); tri(p(a, -Y), p(b, Y), p(b, -Y), n, f); tri([x, y + Y, z], p(b, Y), p(a, Y), [0, 1, 0], f);
        }
      } else for (const [n, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]]]) for (const s of [1, -1]) {
        const p = (a, b) => [x + X * (n[0] * s + u[0] * a + w[0] * b), y + Y * (n[1] * s + u[1] * a + w[1] * b), z + Z * (n[2] * s + u[2] * a + w[2] * b)];
        const nn = n.map(q => q * s);
        tri(p(-1, -1), p(1, -1), p(1, 1), nn, f); tri(p(-1, -1), p(1, 1), p(-1, 1), nn, f);
      }
    }
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    const lim = (e, m, f) => formas.reduce((r, q) => f(r, q[e] + (f === Math.max ? 1 : -1) * q[m] / 2), f === Math.max ? -99 : 99);
    return { b, n: v.length / 10, min: [lim('x', 'l', Math.min), lim('y', 'a', Math.min), lim('z', 'p', Math.min)], max: [lim('x', 'l', Math.max), lim('y', 'a', Math.max), lim('z', 'p', Math.max)] };
  }

  // ---------- WebGL
  const sombreador = (tipo, fonte) => { const s = gl.createShader(tipo); gl.shaderSource(s, fonte); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sombreador(gl.VERTEX_SHADER, `attribute vec3 p,n,c;attribute float g;uniform mat4 m;uniform vec3 d;varying vec3 vn,vc,vp;varying float vg;void main(){vn=n;vc=c;vg=g;vp=p+d;gl_Position=m*vec4(vp,1.);}`));
  gl.attachShader(prog, sombreador(gl.FRAGMENT_SHADER, `precision mediump float;varying vec3 vn,vc,vp;varying float vg;uniform vec3 olho;uniform float foco,apagar,cinza;void main(){vec3 n=normalize(vn),v=normalize(olho-vp);float l=max(dot(n,normalize(vec3(.45,.85,.5))),0.);float r=pow(1.-max(dot(n,v),0.),3.);vec3 c=mix(vc,vec3(dot(vc,vec3(.33)))*vec3(.8,.95,1.),cinza*.85);c=c*(.38+.72*l)+r*vec3(.12,.28,.32)+vc*vg*.6*(1.-cinza)+c*foco*.35;gl_FragColor=vec4(mix(c,vec3(.03,.1,.145),apagar*.72),1.);}`));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { sim.hidden = true; return; }
  gl.useProgram(prog);
  const at = Object.fromEntries(['p', 'n', 'c', 'g'].map(k => [k, gl.getAttribLocation(prog, k)]));
  const un = Object.fromEntries(['m', 'd', 'olho', 'foco', 'apagar', 'cinza'].map(k => [k, gl.getUniformLocation(prog, k)]));
  Object.values(at).forEach(a => gl.enableVertexAttribArray(a));
  gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);

  const cenas = {};
  for (const [nome, partes] of Object.entries(CENAS)) cenas[nome] = Object.entries(partes).map(([id, f], i) => ({ id, i, malha: malha(f), x: 0, y: 0, z: 0, foco: 0, apagar: 0, cinza: 0 }));
  const sinal = { malha: malha([caixa(0, 0, 0, .3, .3, .3, 'claro', 1.5)]), y: 0, visivel: false };

  // ---------- Estado
  let modo = 'camadas', cena = cenas.camadas, escolhida = 'kernel', aberta = true;
  let giro = .6, altura = .42, zoom = 1, viagem = 0, passo = 0, distro = 0, pedido = 0, antes = 0;
  let quem = 0, tarefa = 0, rota = [], portaAberta = '', estrago = false;
  const ESPACO = { camadas: [.55, 1.12], pecas: [0, .5] };
  const alvoY = p => {
    if (cena === cenas.acesso) return p.id === 'maquinas' && estrago ? -.85 : -.35;
    if (cena === cenas.camadas) return (p.i - 2.5) * ESPACO.camadas[+aberta];
    return p.id === 'placa' ? -.6 : -.6 + (aberta ? .75 : 0);
  };

  const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const ponto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = a => { const t = Math.hypot(...a); return a.map(x => x / t); };
  let cam;
  function camera() {
    const asp = tela.width / tela.height, F = 1 / Math.tan(.33);
    const raio = (cena === cenas.camadas ? 13.4 : cena === cenas.acesso ? 10.6 : 10.5) * Math.max(1, .95 / asp) * zoom;
    const olho = [Math.sin(giro) * Math.cos(altura) * raio, Math.sin(altura) * raio, Math.cos(giro) * Math.cos(altura) * raio];
    const f = unit(olho.map(x => -x)), d = unit(cruz(f, [0, 1, 0])), c = cruz(d, f), n = .5, z = 60;
    const A = (z + n) / (n - z), B = 2 * z * n / (n - z);
    const lin = (v, e, k) => [v[0] * k, v[1] * k, v[2] * k, e * k];
    const r0 = lin(d, -ponto(d, olho), F / asp), r1 = lin(c, -ponto(c, olho), F), r3 = [...f, -ponto(f, olho)], r2 = r3.map((v, i) => -v * A + (i === 3 ? B : 0));
    const m = new Float32Array(16);
    [r0, r1, r2, r3].forEach((r, i) => r.forEach((v, j) => (m[j * 4 + i] = v)));
    cam = { olho, f, d, c, F, asp, m };
  }
  const projetar = p => {
    const q = i => cam.m[i] * p[0] + cam.m[i + 4] * p[1] + cam.m[i + 8] * p[2] + cam.m[i + 12], w = q(3);
    return [(q(0) / w + 1) / 2 * tela.clientWidth, (1 - q(1) / w) / 2 * tela.clientHeight];
  };

  function quadro(agora) {
    pedido = 0;
    const dt = Math.min(50, agora - antes || 16); antes = agora;
    const k = calmo ? 1 : 1 - Math.exp(-dt / 130);
    let mexendo = false;
    const ir = (o, c, alvo) => { const d = alvo - o[c]; if (Math.abs(d) < .002) o[c] = alvo; else { o[c] += d * k; mexendo = true; } };
    for (const p of cena) {
      const ativa = p.id === escolhida;
      ir(p, 'y', alvoY(p));
      ir(p, 'foco', ativa ? 1 : 0);
      ir(p, 'apagar', modo === 'viagem' && !ativa ? .75 : 0);
      ir(p, 'cinza', modo === 'distros' && p.id !== 'pacotes' && p.id !== 'gnome' || estrago && p.id === 'maquinas' ? 1 : 0);
      if (p.id.startsWith('porta-')) ir(p, 'x', p.id === 'porta-' + portaAberta ? .8 : 0);
    }
    if (andar(dt)) mexendo = true;
    if (sinal.visivel) ir(sinal, 'y', alvoY(cena.find(p => p.id === escolhida)) + .3);
    const dpr = Math.min(devicePixelRatio || 1, 2), L = Math.round(tela.clientWidth * dpr), A = Math.round(tela.clientHeight * dpr);
    if (tela.width !== L || tela.height !== A) { tela.width = L; tela.height = A; }
    gl.viewport(0, 0, L, A); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    camera();
    gl.uniformMatrix4fv(un.m, false, cam.m); gl.uniform3fv(un.olho, cam.olho);
    const pintar = (o, x, z) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, o.malha.b);
      gl.vertexAttribPointer(at.p, 3, gl.FLOAT, false, 40, 0); gl.vertexAttribPointer(at.n, 3, gl.FLOAT, false, 40, 12);
      gl.vertexAttribPointer(at.c, 3, gl.FLOAT, false, 40, 24); gl.vertexAttribPointer(at.g, 1, gl.FLOAT, false, 40, 36);
      gl.uniform3f(un.d, x, o.y, z); gl.uniform1f(un.foco, o.foco || 0); gl.uniform1f(un.apagar, o.apagar || 0); gl.uniform1f(un.cinza, o.cinza || 0);
      gl.drawArrays(gl.TRIANGLES, 0, o.malha.n);
    };
    for (const p of cena) if (!p.oculto) pintar(p, p.x, p.z);
    if (sinal.visivel) pintar(sinal, 2.45, 1.85);
    posicionar();
    if (mexendo) redesenhar();
  }
  // Leva o personagem de ponto em ponto. Em cada um, pode acontecer algo e haver uma pausa.
  function andar(dt) {
    const p = cena.find(q => q.id === (dados.quem[quem].id === 'root' ? 'root' : 'ana'));
    let resta = calmo ? 1e9 : dt;
    while (p && rota.length && resta > 0) {
      const r = rota[0], dx = r.x - p.x, dz = r.z - p.z, falta = Math.hypot(dx, dz), passo = resta * .0032;
      if (falta > passo) { p.x += dx / falta * passo; p.z += dz / falta * passo; break; }
      p.x = r.x; p.z = r.z; resta -= falta / .0032;
      r.fim?.(); r.fim = null;
      if (!calmo && (r.pausa = (r.pausa || 0) - resta) > 0) break;
      rota.shift();
    }
    return rota.length > 0;
  }
  function encenar() {
    const t = dados.tarefa[tarefa], q = dados.quem[quem].id, r = t[q], x = SALAS[t.porta], pede = r.linha.startsWith('sudo ');
    portaAberta = ''; estrago = false; escolhida = t.porta;
    for (const p of cena) {
      if (p.id === 'ana' || p.id === 'root') { p.oculto = (p.id === 'root') !== (q === 'root'); p.x = -1.1; p.z = 1.5; }
      if (p.rotulo) { p.rotulo.hidden = !!p.oculto; p.rotulo.textContent = CURTO[p.id]; }
    }
    const placa = s => { cena.find(p => p.id === t.porta).rotulo.textContent = `${CURTO[t.porta]}: ${s}`; };
    rota = [{ x: -1.1, z: 1.5, pausa: 300 }];
    if (pede) rota.push({ x: .4, z: 1.45, pausa: 800, fim: r.abre ? null : () => placa('espera a senha') });
    if (r.abre) rota.push({ x: pede ? .4 : x, z: .55 }, { x, z: .55, pausa: 350, fim: () => { portaAberta = t.porta; placa('abriu'); } }, { x, z: -.8, pausa: 200, fim: () => { if (r.estrago) { estrago = true; placa('quebrou'); } } });
    // Com sudo, a pessoa sai e a porta tranca. Com root, fica aberta.
    if (r.abre && pede) rota.push({ x, z: -.8, pausa: 900 }, { x, z: .6, fim: () => { portaAberta = ''; placa('trancou de novo'); } });
    if (!r.abre && !pede) rota.push({ x, z: .55, fim: () => placa('barrou') });
  }
  const redesenhar = () => { if (!pedido) pedido = requestAnimationFrame(quadro); };

  function posicionar() {
    const usados = [], camadas = cena === cenas.camadas;
    // Nas camadas, de cima para baixo, para os rótulos nunca trocarem de ordem
    for (const p of camadas ? [...cena].reverse() : cena) {
      const { min, max } = p.malha, b = p.rotulo;
      if (!b || p.oculto) continue;
      // Camadas: rótulo na quina mais à esquerda. Peças: em cima de cada uma.
      let pos;
      if (camadas) pos = [[-2.2, -1.6], [2.2, -1.6], [-2.2, 1.6], [2.2, 1.6]].map(([x, z]) => projetar([x, p.y, z])).reduce((a, q) => (q[0] < a[0] ? q : a));
      else pos = projetar([p.x + (min[0] + max[0]) / 2, p.y + max[1] + (SALAS[p.id] !== undefined ? 1.1 : cena === cenas.acesso ? .5 : .15), p.z + (p.id === 'placa' ? 2 : SALAS[p.id] === undefined ? (min[2] + max[2]) / 2 : -2)]);
      const l = b.offsetWidth, a = b.offsetHeight;
      const x = Math.max(0, Math.min(tela.clientWidth - l, camadas ? pos[0] - l * .75 : pos[0] - l / 2));
      let y = Math.max(0, Math.min(tela.clientHeight - a - 28, pos[1] - a / 2));
      for (let t = 0; t < 8; t++) { // empurra para baixo o que ficaria sobreposto
        const c = usados.find(u => x < u[0] + u[2] + 4 && x + l + 4 > u[0] && y < u[1] + a + 3 && y + a + 3 > u[1]);
        if (!c) break;
        y = c[1] + a + 4;
      }
      usados.push([x, y, l]);
      b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  }

  // ---------- Painel
  const criar = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
  const botao = (texto, acao, ligado) => { const b = criar('button', { type: 'button', textContent: texto, onclick: acao }); if (ligado !== undefined) b.setAttribute('aria-pressed', ligado); return b; };
  const opcoes = (...b) => criar('div', { className: 'opcoes' }, ...b);

  function mostrar(focar) {
    let c;
    sinal.visivel = modo === 'viagem';
    if (modo === 'viagem') {
      const v = dados.viagem[viagem], [onde, texto] = v.passos[passo], fim = passo === v.passos.length - 1;
      escolhida = onde;
      const voltar = botao('Voltar', () => { passo--; mostrar('Voltar'); }); voltar.disabled = !passo;
      const p = criar('p'); p.innerHTML = texto; // HTML gerado e escapado por gerar.py
      c = [opcoes(...dados.viagem.map((x, i) => botao(x.nome, () => { viagem = i; passo = 0; mostrar(x.nome); }, i === viagem))),
        criar('h2', { textContent: NOMES.camadas[onde].nome }), p, criar('p', { className: 'quando', textContent: `Passo ${passo + 1} de ${v.passos.length}` }),
        opcoes(voltar, botao(fim ? 'Recomeçar' : 'Avançar', () => { passo = fim ? 0 : passo + 1; mostrar(fim ? 'Avançar' : passo === v.passos.length - 1 ? 'Recomeçar' : 'Avançar'); }))];
    } else if (modo === 'acesso') {
      const t = dados.tarefa[tarefa], q = dados.quem[quem], r = t[q.id], root = q.id === 'root';
      const texto = criar('p'); texto.innerHTML = r.texto; // HTML gerado e escapado por gerar.py
      const grupo = (nome, ...b) => { const g = opcoes(...b); g.setAttribute('role', 'group'); g.setAttribute('aria-label', nome); return g; };
      c = [criar('p', { className: 'pergunta', textContent: 'Quem está no terminal?' }), grupo('Quem está no terminal?', ...dados.quem.map((x, i) => botao(x.botao, () => { quem = i; encenar(); mostrar(x.botao); }, i === quem))),
        criar('p', { className: 'pergunta', textContent: 'O que vai tentar fazer?' }), grupo('O que vai tentar fazer?', ...dados.tarefa.map((x, i) => botao(x.nome, () => { tarefa = i; encenar(); mostrar(x.nome); }, i === tarefa))),
        criar('div', { className: 'mini' }, criar('p', {}, criar('span', { className: root ? 's-root' : 's-comum', textContent: root ? 'root@debian:~' : 'ana@debian:~' }), criar('b', { className: root ? 's-root' : 's-comum', textContent: root ? '#' : '$' }), ' ' + r.linha), criar('p', { className: 'resposta', textContent: r.saida })),
        criar('h2', { textContent: r.resumo }), texto, criar('p', { className: 'analogia', textContent: q.analogia }),
        opcoes(botao('Ver de novo', () => { encenar(); mostrar('Ver de novo'); }))];
    } else if (modo === 'distros') {
      const d = dados.distro[distro];
      const dl = criar('dl');
      for (const [t, x] of [['Muda: instala programas com', d.pacotes], ['Muda: visual que vem com ela', d.gnome], ['Igual em todas', 'Kernel Linux, hardware e a maior parte das ferramentas']]) dl.append(criar('dt', { textContent: t }), criar('dd', { textContent: x }));
      c = [opcoes(...dados.distro.map((x, i) => botao(x.nome, () => { distro = i; mostrar(x.nome); }, i === distro))), criar('h2', { textContent: d.nome }), criar('p', { textContent: d.ideia }), dl,
        criar('p', { className: 'quando', textContent: 'No modelo, em cinza está o que é igual. Em cores, o que muda.' })];
    } else {
      const n = NOMES[modo === 'pecas' ? 'pecas' : 'camadas'][escolhida];
      const texto = aberta ? 'Juntar tudo' : 'Separar';
      c = [criar('h2', { textContent: n.nome }), criar('p', { textContent: n.papel }), criar('p', { className: 'analogia', textContent: n.analogia })];
      if (n.detalhe) c.push(criar('p', { textContent: n.detalhe }));
      c.push(criar('p'), opcoes(botao(texto, () => { aberta = !aberta; mostrar(aberta ? 'Juntar tudo' : 'Separar'); })));
    }
    painel.replaceChildren(...c);
    if (focar) [...painel.querySelectorAll('button')].find(b => b.textContent === focar)?.focus({ preventScroll: true });
    for (const p of cena) p.rotulo?.setAttribute('aria-pressed', p.id === escolhida);
    redesenhar();
  }
  function escolher(id) {
    if (cena === cenas.acesso) {
      id = id === 'maquinas' ? 'sistema' : id.replace('porta-', '');
      if (id === 'sudo') quem = dados.quem.findIndex(q => q.id === 'sudo');
      else if (SALAS[id] !== undefined) tarefa = dados.tarefa.findIndex(t => t.porta === id);
      encenar(); return mostrar();
    }
    if (modo === 'viagem' || modo === 'distros') trocarModo('camadas');
    escolhida = id; mostrar();
  }
  function trocarModo(m) {
    modo = m; cena = cenas[m] || cenas.camadas; sim.dataset.modo = m; rota = []; aberta = true; zoom = 1;
    giro = { pecas: 2.55, acesso: .32 }[m] ?? .6; altura = { pecas: .62, acesso: .85 }[m] ?? .42;
    escolhida = { camadas: 'kernel', pecas: 'cpu', distros: '', viagem: '' }[m];
    if (m === 'viagem') { passo = 0; }
    for (const b of modos.children) b.setAttribute('aria-pressed', b.dataset.modo === m);
    rotulos.replaceChildren(...[...cena].reverse().filter(p => !MUDAS.test(p.id)).map(p => (p.rotulo ||= botao(CURTO[p.id] || NOMES[cena === cenas.pecas ? 'pecas' : 'camadas'][p.id].nome, () => escolher(p.id)))));
    if (m === 'acesso') encenar();
    mostrar();
  }
  for (const [m, t] of [['camadas', 'Camadas'], ['pecas', 'Peças do computador'], ['viagem', 'Seguir uma ação'], ['acesso', 'Root e usuário'], ['distros', 'Distribuições']]) {
    const b = botao(t, () => trocarModo(m), false); b.dataset.modo = m; modos.append(b);
  }

  // ---------- Interação
  let toque = null;
  tela.addEventListener('pointerdown', e => { toque = { x: e.clientX, y: e.clientY, andou: 0 }; tela.setPointerCapture(e.pointerId); });
  tela.addEventListener('pointermove', e => {
    if (!toque) return;
    const dx = e.clientX - toque.x, dy = e.clientY - toque.y;
    toque.andou += Math.abs(dx) + Math.abs(dy); toque.x = e.clientX; toque.y = e.clientY;
    giro -= dx * .008; altura = Math.max(.08, Math.min(1.3, altura + dy * .006));
    redesenhar();
  });
  tela.addEventListener('pointercancel', () => (toque = null));
  tela.addEventListener('pointerup', e => {
    const t = toque; toque = null;
    if (!t || t.andou > 8) return;
    const r = tela.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2;
    const dir = cam.f.map((f, i) => f + cam.d[i] * x * cam.asp / cam.F + cam.c[i] * y / cam.F);
    let perto = 1e9, achou;
    for (const p of cena) {
      if (p.oculto || p.id === 'predio') continue;
      let a = 0, b = 1e9;
      for (let i = 0; i < 3; i++) {
        const o = cam.olho[i] - [p.x, p.y, p.z][i], t1 = (p.malha.min[i] - o) / dir[i], t2 = (p.malha.max[i] - o) / dir[i];
        a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2));
      }
      if (a <= b && a < perto) { perto = a; achou = p.id; }
    }
    if (achou) escolher(achou);
  });
  tela.addEventListener('keydown', e => {
    const m = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key];
    if (m) { giro += m[0]; altura = Math.max(.08, Math.min(1.3, altura + m[1])); }
    else if (e.key === '+' || e.key === '=') zoom = Math.max(.6, zoom - .1);
    else if (e.key === '-') zoom = Math.min(1.5, zoom + .1);
    else return;
    e.preventDefault(); redesenhar();
  });
  tela.addEventListener('webglcontextlost', () => { sim.hidden = true; });
  new ResizeObserver(redesenhar).observe(tela);
  trocarModo('camadas');
  const ver = document.getElementById('ver-acesso');
  ver.hidden = false;
  ver.firstElementChild.onclick = () => {
    trocarModo('acesso');
    sim.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth' });
    modos.querySelector('[data-modo=acesso]').focus({ preventScroll: true });
  };
})();
