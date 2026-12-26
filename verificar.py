"""Procura problemas no site já gerado em publico/.

    python verificar.py            links internos, títulos, descrições e ids
    python verificar.py --externos também testa os links para outros sites
"""
import sys
import tomllib
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urldefrag

SAIDA = Path(__file__).resolve().parent / "publico"
VAZIAS = {"meta", "link", "input", "img", "br", "hr", "ellipse", "path"}


class Pagina(HTMLParser):
    def __init__(self, texto):
        super().__init__()
        self.ids, self.links, self.h1, self.titulo, self.descricao = [], [], 0, "", ""
        self.pilha, self.erros = [], []
        self.feed(texto)
        if self.pilha:
            self.erros.append(f"tags sem fechar: {self.pilha}")

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if "id" in a:
            self.ids.append(a["id"])
        for k in ("href", "src"):
            if a.get(k):
                self.links.append(a[k])
        self.h1 += tag == "h1"
        if tag == "meta" and a.get("name") == "description":
            self.descricao = a["content"]
        if tag not in VAZIAS:
            self.pilha.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VAZIAS:
            self.pilha.pop()

    def handle_endtag(self, tag):
        if not self.pilha or self.pilha.pop() != tag:
            self.erros.append(f"</{tag}> fora de lugar")

    def handle_data(self, data):
        if self.pilha and self.pilha[-1] == "title":
            self.titulo += data


def externo(url):
    pedido = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (verificador de links)"})
    try:
        with urllib.request.urlopen(pedido, timeout=20) as r:
            return url, r.status
    except urllib.error.HTTPError as e:
        return url, e.code
    except Exception as e:
        return url, str(e)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    paginas = {f: Pagina(f.read_text("utf-8")) for f in SAIDA.rglob("*.html")}
    url = tomllib.loads((SAIDA.parent / "conteudo" / "site.toml").read_text("utf-8"))["url"].rstrip("/")
    proprio = url + "/" if url else ""
    problemas, fora, titulos = [], set(), {}
    for f, p in paginas.items():
        nome = f.relative_to(SAIDA).as_posix()
        problemas += [f"{nome}: {e}" for e in p.erros]
        problemas += [f"{nome}: id repetido {i}" for i in {i for i in p.ids if p.ids.count(i) > 1}]
        if p.h1 != 1:
            problemas.append(f"{nome}: tem {p.h1} títulos h1, o certo é 1")
        if nome != "404.html":
            if not 50 <= len(p.descricao) <= 170:
                problemas.append(f"{nome}: descrição com {len(p.descricao)} letras (ideal: 50 a 170)")
            if len(p.titulo) > 75:
                problemas.append(f"{nome}: título longo, {len(p.titulo)} letras")
        if p.titulo in titulos:
            problemas.append(f"{nome}: mesmo título de {titulos[p.titulo]}")
        titulos[p.titulo] = nome
        for link in p.links:
            if proprio and (link + "/").startswith(proprio):  # endereço do próprio site: confere no arquivo local
                if not (SAIDA / link[len(proprio):] / "index.html").exists():
                    problemas.append(f"{nome}: endereço oficial sem página {link}")
                continue
            if link.startswith(("http://", "https://")):
                fora.add(link)
                continue
            if link.startswith(("mailto:", "data:", "/")):
                continue
            caminho, ancora = urldefrag(link)
            alvo = (f.parent / unquote(caminho)).resolve() if caminho else f
            if alvo.is_dir():
                alvo /= "index.html"
            if not alvo.exists():
                problemas.append(f"{nome}: link quebrado {link}")
            elif ancora and alvo in paginas and unquote(ancora) not in paginas[alvo].ids:
                problemas.append(f"{nome}: âncora inexistente {link}")
    if "--externos" in sys.argv:
        with ThreadPoolExecutor(16) as grupo:
            for url, estado in grupo.map(externo, sorted(fora)):
                if estado in (403, 429):
                    print(f"  confira à mão (o site recusa robôs): {url}")
                elif estado != 200:
                    problemas.append(f"link externo com problema ({estado}): {url}")
    print("\n".join(problemas) or f"Tudo certo em {len(paginas)} páginas.")
    raise SystemExit(bool(problemas))


if __name__ == "__main__":
    main()
