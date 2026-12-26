// Desenha a nebulosa e as estrelas uma única vez. Só se anima no "salto" entre páginas.
(() => {
  const tela = document.getElementById('ceu');
  const ctx = tela.getContext('2d');
  if (!ctx) return;
  let semente = 1969;
  const sorte = () => ((semente = (semente * 16807) % 2147483647) - 1) / 2147483646;
  const grade = Float32Array.from({ length: 4096 }, sorte);
  const no = (x, y) => grade[((y & 63) << 6) | (x & 63)];
  const suave = t => t * t * (3 - 2 * t);
  const ruido = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = suave(x - xi), v = suave(y - yi);
    const a = no(xi, yi), b = no(xi + 1, yi), c = no(xi, yi + 1), d = no(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
  };
  const nuvem = (x, y) => {
    let s = 0, f = 0.5;
    for (let i = 0; i < 5; i++) { s += ruido(x, y) * f; x *= 2.03; y *= 2.03; f /= 2; }
    return s;
  };
  const limitar = v => Math.max(0, Math.min(1, v));

  // Nebulosa em baixa resolução, ampliada depois: leve e naturalmente difusa.
  const NL = 200, NA = 120, neb = document.createElement('canvas');
  neb.width = NL; neb.height = NA;
  const nctx = neb.getContext('2d'), img = nctx.createImageData(NL, NA);
  for (let y = 0; y < NA; y++) for (let x = 0; x < NL; x++) {
    const px = x / 34, py = y / 34, torcao = nuvem(px + 9, py + 3);
    const n = nuvem(px + torcao * 1.8, py + torcao * 1.4);
    const eixo = 1 - Math.abs(y / NA - 0.85 + 0.75 * x / NL) * 1.5; // faixa diagonal, como a Via Láctea
    const gas = limitar((n - 0.4) * 3) * limitar(eixo + 0.15);
    const poeira = limitar((nuvem(px * 1.7 + 20, py * 1.7) - 0.47) * 4);
    const nucleo = limitar((gas - 0.45) * 2);
    const i = (y * NL + x) * 4, f = gas * (1 - poeira * 0.65);
    img.data[i] = 7 + f * (40 + nucleo * 190);
    img.data[i + 1] = 26 + f * (110 + nucleo * 45);
    img.data[i + 2] = 38 + f * (118 - nucleo * 60);
    img.data[i + 3] = 255;
  }
  nctx.putImageData(img, 0, 0);

  let L, A, estrelas = [], larguraAntes = 0;
  function pintar(salto = 0) {
    ctx.globalAlpha = 1;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(neb, 0, 0, L, A);
    for (const e of estrelas) {
      ctx.globalAlpha = e.b;
      ctx.fillStyle = ctx.strokeStyle = e.c;
      if (salto) {
        const dx = e.x - L / 2, dy = e.y - A / 2;
        ctx.lineWidth = e.r * 1.6;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + dx * salto, e.y + dy * salto); ctx.stroke();
      } else { ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 7); ctx.fill(); }
    }
  }
  function medir() {
    if (innerWidth === larguraAntes) return; // no celular, a barra do navegador muda só a altura
    larguraAntes = innerWidth;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    L = tela.width = Math.round(innerWidth * dpr);
    A = tela.height = Math.round(Math.max(innerHeight, 500) * dpr);
    semente = 1991;
    estrelas = Array.from({ length: Math.min(420, Math.round(innerWidth * innerHeight / 3600)) }, () => {
      const g = sorte() ** 7;
      return { x: sorte() * L, y: sorte() * A, r: (0.45 + g * 1.7) * dpr, b: 0.3 + sorte() * 0.7, c: sorte() > 0.82 ? '#ffd9a0' : '#e4f4ff' };
    });
    pintar();
  }
  medir();
  addEventListener('resize', medir);
  addEventListener('pageshow', e => { if (e.persisted) pintar(); });

  window.saltar = destino => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return void (location.href = destino);
    const inicio = performance.now();
    (function quadro(agora) {
      const t = Math.min(1, Math.max(0, agora - inicio) / 550);
      pintar(0.01 + t ** 3 * 2);
      t < 1 ? requestAnimationFrame(quadro) : (location.href = destino);
    })(inicio);
  };
})();
