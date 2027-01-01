"""Gera o site Bootnauta na pasta publico/.

    python gerar.py            gera o site
    python gerar.py --servir   gera e abre em http://localhost:8000

Só usa o que já vem no Python 3.11 ou mais novo.
"""
import hashlib
import json
import os
import re
import shutil
import sys
import tomllib
import unicodedata
from datetime import date, datetime, timezone
from email.utils import format_datetime
from html import escape
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
CONTEUDO, RECURSOS, SAIDA = RAIZ / "conteudo", RAIZ / "recursos", RAIZ / "publico"
MARCA = ".gerado-por-gerar-py"
MESES = "jan fev mar abr mai jun jul ago set out nov dez".split()
NIVEIS = {
    "basico": ("Básico", "Lançamento", "Andar pelas pastas, ler e criar arquivos. Comece por aqui."),
    "intermediario": ("Intermediário", "Órbita", "Instalar programas, buscar, dar permissões e combinar comandos."),
    "avancado": ("Avançado", "Espaço profundo", "Serviços, automação, redes e diagnóstico."),
    "seguranca": ("Segurança", "Escudos", "Proteger contas, conexões e arquivos."),
}
ERAS = {
    "maquinas": "As primeiras máquinas",
    "unix": "A era Unix",
    "liberdade": "A busca por liberdade",
    "linux": "Nasce o Linux",
    "mundo": "Linux em toda parte",
}
MENU = [
    ("maquina", "máquina", "A máquina em 3D: do hardware aos aplicativos"),
    ("comandos", "comandos", "Comandos em quatro níveis, com comparações"),
    ("historia", "história", "Quem construiu tudo isso, e quando"),
    ("distros", "distros", "Qual escolher, onde o Linux é usado e prazos de suporte"),
    ("glossario", "glossário", "Palavras difíceis em linguagem simples"),
    ("links", "links", "Os melhores sites da comunidade"),
    ("atualizacoes", "atualizações", "O que mudou por aqui"),
]


def ler(nome):
    try:
        with open(CONTEUDO / nome, "rb") as f:
            return tomllib.load(f)
    except tomllib.TOMLDecodeError as erro:
        raise SystemExit(f"Erro de escrita em conteudo/{nome}: {erro}")


def rico(texto):
    """Escapa o texto e aceita `código` e **negrito**."""
    t = escape(texto)
    t = re.sub(r"`([^`]+)`", r"<code>\1</code>", t)
    return re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", t)


def apelido(texto):
    t = unicodedata.normalize("NFKD", texto).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-") or "pipe"


def data(d, curta=False):
    if isinstance(d, str):
        d = date.fromisoformat(d)
    return f"{MESES[d.month - 1]} de {d.year}" if curta else f"{d.day} {MESES[d.month - 1]} {d.year}"


def tempo(d, curta=False):
    iso = d if isinstance(d, str) else d.isoformat()
    return f'<time datetime="{iso}">{data(d, curta)}</time>'


def bloco_json(id_, dados):
    texto = json.dumps(dados, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    return f'<script type="application/json" id="{id_}">{texto}</script>'


class Site:
    def __init__(self):
        self.cfg = ler("site.toml")
        self.url = (os.environ.get("SITE_URL") or self.cfg["url"]).rstrip("/")
        self.comandos = ler("comandos.toml")["comando"]
        self.treino = ler("treino.toml")["pergunta"]
        self.maquina = ler("maquina.toml")
        self.historia = ler("historia.toml")
        self.distros = ler("distros.toml")
        self.termos = sorted(ler("glossario.toml")["termo"], key=lambda t: apelido(t["nome"]))
        self.links = ler("links.toml")["grupo"]
        self.diario = sorted(ler("atualizacoes.toml")["atualizacao"], key=lambda a: a["data"], reverse=True)
        self.versoes = json.loads((CONTEUDO / "versoes.json").read_text("utf-8"))
        self.paginas = []
        self.validar()

    def validar(self):
        for c in self.comandos:
            if c["nivel"] not in NIVEIS:
                raise SystemExit(f"Comando {c['nome']}: nível desconhecido “{c['nivel']}”.")
        for m in self.historia["marco"]:
            if m["era"] not in ERAS:
                raise SystemExit(f"Marco {m['titulo']}: era desconhecida “{m['era']}”.")
        nomes, ids = {c["nome"] for c in self.comandos}, set()
        for p in self.treino:
            onde = f"Treino, pergunta “{p.get('pede', '?')}”"
            if p.get("comando") not in nomes:
                raise SystemExit(f"{onde}: o comando “{p.get('comando')}” não existe em comandos.toml.")
            if p.get("etapa") not in (1, 2, 3) or not p.get("respostas") or not p.get("depois"):
                raise SystemExit(f"{onde}: confira etapa (1, 2 ou 3), respostas e depois.")
            if p["respostas"][0] in ids:
                raise SystemExit(f"{onde}: já existe outra pergunta com a resposta “{p['respostas'][0]}”.")
            ids.add(p["respostas"][0])
        validas = {m[0] for m in MENU} | {f"comandos/{n}" for n in NIVEIS} | {"comandos/treino"}
        for a in self.diario:
            for p in a["paginas"]:
                if p not in validas:
                    raise SystemExit(f"Atualização “{a['titulo']}”: página desconhecida “{p}”.")

    def atualizado(self, caminho):
        if caminho in ("", "atualizacoes"):
            return self.diario[0]["data"]
        return next((a["data"] for a in self.diario if caminho in a["paginas"]), self.diario[-1]["data"])

    # ---------------------------------------------------------- estrutura

    def preparar(self):
        if SAIDA.exists():
            if not (SAIDA / MARCA).exists():
                raise SystemExit(f"A pasta {SAIDA} não foi criada por este gerador. Mova-a antes de continuar.")
            for item in SAIDA.iterdir():
                shutil.rmtree(item) if item.is_dir() else item.unlink()
        SAIDA.mkdir(exist_ok=True)
        (SAIDA / MARCA).touch()
        (SAIDA / "recursos").mkdir()
        self.arquivos = {}
        for f in sorted(RECURSOS.iterdir()):
            conteudo = f.read_bytes()
            nome = f.name
            if f.suffix in (".css", ".js"):  # nome muda com o conteúdo: o navegador pode guardar para sempre
                nome = f"{f.stem}.{hashlib.sha256(conteudo).hexdigest()[:8]}{f.suffix}"
            (SAIDA / "recursos" / nome).write_bytes(conteudo)
            self.arquivos[f.name] = nome

    def pagina(self, caminho, titulo, descricao, corpo, scripts=(), h1=None, abre="", classe=""):
        fundo = "../" * (caminho.count("/") + 1) if caminho else "./"
        rec = lambda n: f"{fundo}recursos/{self.arquivos[n]}"
        nome = self.cfg["nome"]
        titulo_aba = f"{titulo} | {nome}" if caminho else titulo
        endereco = f"{self.url}/{caminho + '/' if caminho else ''}" if self.url else ""
        atual = self.atualizado(caminho)
        secao = caminho.split("/")[0]
        nav = "".join(
            f'<li><a href="{fundo}{m[0]}/"{" aria-current=page" if m[0] == secao else ""}>{m[1]}</a></li>' for m in MENU
        )
        seo = ""
        if endereco:
            seo = (
                f'<link rel="canonical" href="{endereco}"><meta property="og:url" content="{endereco}">'
                f'<meta property="og:image" content="{self.url}/recursos/cartao.png">'
                f'<link rel="alternate" type="application/rss+xml" title="{nome}" href="{fundo}feed.xml">'
            )
            dados = {"@context": "https://schema.org", "@type": "WebSite", "name": nome, "url": endereco,
                     "inLanguage": "pt-BR", "description": descricao}
            if caminho:
                partes, itens = caminho.split("/"), []
                for i, _ in enumerate(partes):
                    rotulo = titulo if i == len(partes) - 1 else "Comandos"
                    itens.append({"@type": "ListItem", "position": i + 2, "name": rotulo,
                                  "item": f"{self.url}/{'/'.join(partes[:i + 1])}/"})
                dados = {"@context": "https://schema.org", "@graph": [
                    {"@type": "WebPage", "name": titulo, "url": endereco, "inLanguage": "pt-BR",
                     "description": descricao, "dateModified": atual.isoformat()},
                    {"@type": "BreadcrumbList", "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": nome, "item": f"{self.url}/"}, *itens]}]}
            seo += '<script type="application/ld+json">' + json.dumps(dados, ensure_ascii=False).replace("<", "\\u003c") + "</script>"
        topo = ""
        if h1:
            trilha, acumulado = [f'<a href="{fundo}">~</a>'], ""
            for i, p in enumerate(caminho.split("/")):
                acumulado += p + "/"
                ultimo = i == caminho.count("/")
                trilha.append(f'<span aria-current="page">{p}</span>' if ultimo else f'<a href="{fundo}{acumulado}">{p}</a>')
            topo = (
                f'<div class="abertura"><nav class="trilha" aria-label="Você está em">{"<span>/</span>".join(trilha)}</nav>'
                f'<h1>{escape(h1)}</h1><p class="lide">{rico(abre)}</p>'
                f'<p class="quando">Atualizado em {tempo(atual)}</p></div>'
            )
        html = f"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'none'">
<title>{escape(titulo_aba)}</title>
<meta name="description" content="{escape(descricao)}">
<meta name="theme-color" content="#071a26">
<meta property="og:type" content="website"><meta property="og:site_name" content="{nome}">
<meta property="og:locale" content="pt_BR"><meta property="og:title" content="{escape(titulo_aba)}">
<meta property="og:description" content="{escape(descricao)}"><meta name="twitter:card" content="summary_large_image">
{seo}
<link rel="icon" href="{fundo}recursos/icone.svg" type="image/svg+xml">
<link rel="stylesheet" href="{rec('estilo.css')}">
<script src="{rec('ceu.js')}" defer></script>
<script src="{rec('site.js')}" defer></script>
{''.join(f'<script src="{rec(s)}" defer></script>' for s in scripts)}
</head>
<body class="{classe or 'interna'}">
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<canvas id="ceu" aria-hidden="true"></canvas>
<header class="topo">
<a class="marca" href="{fundo}"><svg viewBox="0 0 32 32" aria-hidden="true"><ellipse cx="16" cy="16" rx="14.5" ry="5.5" transform="rotate(-28 16 16)"/><path d="M11 11l5 5-5 5M17.500 21h5"/></svg>{nome}</a>
<nav aria-label="Principal"><ul>{nav}</ul></nav>
</header>
<main id="conteudo">
{topo}{corpo}
</main>
<footer class="rodape">
<p>{nome} é um projeto independente de estudo. Linux é marca registrada de Linus Torvalds.</p>
<p>Achou um erro ou um link quebrado? Veja <a href="{fundo}atualizacoes/">o diário do site</a>. Última mudança: {tempo(self.diario[0]["data"])}.</p>
</footer>
</body>
</html>
"""
        destino = SAIDA / caminho
        destino.mkdir(parents=True, exist_ok=True)
        (destino / "index.html").write_text(html, "utf-8", newline="\n")
        self.paginas.append((caminho, atual))

    # ------------------------------------------------------------ páginas

    def inicio(self):
        linhas = "".join(
            f'<li><a href="{c}/"><span class="dir">{c}/</span><span class="oque">{escape(d)}</span>'
            f"{tempo(self.atualizado(c))}</a></li>"
            for c, n, d in MENU
        )
        arvore = {c: {"d": d} for c, _, d in MENU}
        arvore["comandos"]["filhos"] = [*NIVEIS, "treino"]
        manual = {c["nome"]: [c["faz"], c["analogia"], c["exemplos"][0][0]] for c in self.comandos}
        corpo = f"""<section class="heroi">
<div class="chamada"><h1>O espaço parece complicado até alguém explicar. Linux também.</h1>
<p class="lide">Este terminal funciona. Digite o comando da missão, aperte Enter e veja o que acontece. Nada aqui mexe no seu computador.</p></div>
<div class="console" id="console">
<div class="missao" aria-live="polite"><p id="missao-texto">Missão 1 de 7: descubra em que pasta você está. Digite <code>pwd</code>.</p><progress id="missao-barra" max="7" value="0" aria-label="Missões concluídas"></progress></div>
<div class="saida" id="saida" role="log" aria-label="Saída do terminal" tabindex="0"><p>Bem-vindo a bordo. Digite <b>ajuda</b> para ver o que este terminal entende.</p></div>
<form class="entrada" id="entrada"><label for="linha" id="prompt"><span>visitante@bootnauta:</span><b id="pasta">~$</b></label><input id="linha" type="text" aria-label="Linha de comando" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"><button type="submit">Enter</button></form>
<div class="teclas" id="teclas" aria-label="Atalhos"></div>
</div>
</section>
<section class="faixa"><h2>Para onde você quer ir?</h2>
<p>É assim que o comando <code>ls -l</code> mostra uma pasta: o nome e a data da última mudança.</p>
<ul class="listagem">{linhas}</ul></section>
<section class="faixa rota"><h2>Uma rota para quem nunca usou Linux</h2>
<ol>
<li><h3><a href="maquina/">Entenda a máquina</a></h3><p>Veja em 3D onde o Linux entra e o que é kernel, shell e GNOME.</p></li>
<li><h3><a href="distros/">Escolha uma distribuição</a></h3><p>Teste em uma máquina virtual, sem tocar no sistema que você já tem.</p></li>
<li><h3><a href="comandos/basico/">Aprenda os comandos básicos</a></h3><p>Com {sum(c["nivel"] == "basico" for c in self.comandos)} deles, você já anda pelo sistema com segurança. Depois, fixe no <a href="comandos/treino/">treino</a>.</p></li>
<li><h3><a href="links/">Encontre a comunidade</a></h3><p>Todo mundo já foi iniciante. Pergunte, e depois ajude o próximo.</p></li>
</ol></section>
<section class="faixa"><h2>Mudanças recentes</h2>{self.lista_diario(self.diario[:3], "")}
<p><a href="atualizacoes/">Ver todas as mudanças</a></p></section>
{bloco_json("dados-terminal", {"pastas": arvore, "manual": manual})}"""
        self.pagina("", f"{self.cfg['nome']}: aprenda Linux do zero, com comparações simples", self.cfg["descricao"],
                    corpo, ["terminal.js"], classe="inicio")

    def lista_diario(self, itens, fundo):
        nomes = {m[0]: m[1] for m in MENU} | {f"comandos/{n}": f"comandos/{n}" for n in NIVEIS} | {"comandos/treino": "comandos/treino"}
        saida = ""
        for a in itens:
            pag = ", ".join(f'<a href="{fundo}{p}/">{nomes[p]}</a>' for p in a["paginas"])
            saida += (f'<li>{tempo(a["data"])}<div><h3>{escape(a["titulo"])}</h3><p>{rico(a["texto"])}</p>'
                      + (f'<p class="onde">Páginas: {pag}</p>' if pag else "") + "</div></li>")
        return f'<ol class="diario">{saida}</ol>'

    def pag_maquina(self):
        m = self.maquina
        def fichas(lista, prefixo):
            return "".join(
                f'<div class="ficha" id="{prefixo}-{c["id"]}"><h3>{escape(c["nome"])}</h3><div><p>{rico(c["papel"])}</p>'
                f'<p class="analogia">{rico(c["analogia"])}</p>'
                + (f'<p>{rico(c["detalhe"])}</p>' if c.get("detalhe") else "") + "</div></div>" for c in lista)
        viagens = "".join(
            f'<details><summary>{escape(v["nome"])}</summary><ol>'
            + "".join(f"<li>{rico(t)}</li>" for _, t in v["passos"]) + "</ol></details>" for v in m["viagem"])
        linhas = "".join(
            f'<tr><th scope="row">{escape(d["nome"])}</th><td data-r="Ideia">{escape(d["ideia"])}</td>'
            f'<td data-r="Programas">{escape(d["pacotes"])}</td><td data-r="Visual">{escape(d["gnome"])}</td></tr>' for d in m["distro"])
        ricos = json.loads(json.dumps(m))
        for v in ricos["viagem"]:
            v["passos"] = [[p, rico(t)] for p, t in v["passos"]]
        for t in ricos["tarefa"]:
            for q in m["quem"]:
                t[q["id"]]["texto"] = rico(t[q["id"]]["texto"])
        chaves = "".join(
            f'<tr><th scope="row">{escape(t["nome"])}</th>'
            + "".join(f'<td data-r="{escape(q["nome"])}">{escape(t[q["id"]]["resumo"])}</td>' for q in m["quem"]) + "</tr>" for t in m["tarefa"])
        corpo = f"""<section class="simulador" id="simulador" hidden>
<div class="modos" role="group" aria-label="O que mostrar"></div>
<div class="cena"><canvas id="cena" tabindex="0" role="img" aria-label="Modelo 3D da máquina. Use as setas para girar. A mesma informação está em texto abaixo."></canvas><div class="rotulos"></div>
<p class="dica">Arraste para girar. Toque em uma peça para conhecê-la.</p></div>
<div class="painel" aria-live="polite"></div>
</section>
<section class="faixa"><h2>As camadas, de baixo para cima</h2>
<p>Pense em um restaurante. Cada camada do computador faz o papel de alguém ou de algum lugar dele.</p>{fichas(m["camada"], "camada")}</section>
<section class="faixa"><h2>As peças do computador</h2>{fichas(m["peca"], "peca")}</section>
<section class="faixa"><h2>O caminho de uma ação</h2><p>Abra cada uma para acompanhar o pedido, da sua mão até a tela.</p>{viagens}</section>
<section class="faixa" id="root-e-usuario"><h2>Root e usuário comum: quem tem a chave de quê</h2>
<p>Agora pense em um prédio. Você mora em um apartamento e tem a chave dele. A casa de máquinas, com a bomba de água e a energia de todos, fica trancada. No Linux é igual: os seus arquivos são o apartamento, e o sistema é a casa de máquinas.</p>
<p id="ver-acesso" hidden><button type="button" class="acao">Ver as portas em 3D</button></p>
{fichas(m["quem"], "quem")}
<h3 class="titulo">Olhe o fim da linha: $ ou #</h3>
<p>Antes de cada comando, o terminal mostra uma linha que diz quem está no comando. O último símbolo é o crachá.</p>
<div class="crachas">
<figure><p class="linha-prompt"><span class="p-quem">ana</span>@<span class="p-maq">debian</span>:<span class="p-pasta">~</span><b class="s-comum">$</b></p>
<figcaption><strong>Cifrão: usuário comum.</strong> Você mexe no que é seu. Pode explorar com calma.</figcaption></figure>
<figure class="perigo"><p class="linha-prompt"><span class="p-quem">root</span>@<span class="p-maq">debian</span>:<span class="p-pasta">~</span><b class="s-root">#</b></p>
<figcaption><strong>Cerquilha: root.</strong> Parece uma grade de proteção, e é um bom lembrete: pare, releia e só então aperte Enter.</figcaption></figure>
</div>
<dl class="pares">
<dt>ana ou root</dt><dd>Quem está usando o terminal.</dd>
<dt>debian</dt><dd>O nome do computador. O @ quer dizer “em”: ana, em debian.</dd>
<dt>~</dt><dd>A pasta em que você está. O til é a sua pasta pessoal.</dd>
<dt>$ ou #</dt><dd>O tipo de conta: comum ou root. Na dúvida, digite <code>whoami</code>, e o terminal responde quem é você.</dd>
</dl>
<p>Quando um tutorial começar a linha com <code>$</code> ou <code>#</code>, não digite o símbolo. Ele só avisa com qual conta o comando deve ser usado.</p>
<h3 class="titulo">Por que não usar o root o tempo todo</h3>
<p>Ninguém anda com a chave-mestra do prédio no bolso para ir à padaria. Se ela cair, o problema é de todos.</p>
<ul class="motivos">
<li><strong>Um erro de digitação vira desastre.</strong> Como usuário comum, o sistema barra o comando errado. Como root, ele obedece.</li>
<li><strong>Todo programa aberto ganha o mesmo poder.</strong> Se um deles for malicioso, recebe a chave-mestra junto.</li>
<li><strong>Fica difícil saber quem fez o quê.</strong> Se várias pessoas entram como root, todas parecem a mesma.</li>
</ul>
<h3 class="titulo">Como o sudo resolve</h3>
<p>Você continua na sua conta e escreve <code>sudo</code> na frente só do comando que precisa. Por exemplo: <code>sudo apt update</code>.</p>
<ol class="passos">
<li>O sudo confere se você está na lista de quem pode pedir.</li>
<li>Ele pede a sua senha. Nada aparece enquanto você digita, nem asteriscos: é normal.</li>
<li>O comando roda com poder de root, e o pedido fica anotado.</li>
<li>Quando o comando termina, você volta a ser um usuário comum.</li>
</ol>
<p>Por alguns minutos, ele não pede a senha de novo naquele terminal. Isso é prático, mas pede atenção.</p>
<p class="cuidado"><strong>Cuidado:</strong> o sudo não torna um comando seguro. Nunca use sudo em algo que você copiou da internet e não entendeu.</p>
<h3 class="titulo">A mesma tarefa, três contas</h3>
<table class="tabela"><thead><tr><th scope="col">Tarefa</th>{"".join(f'<th scope="col">{escape(q["nome"])}</th>' for q in m["quem"])}</tr></thead><tbody>{chaves}</tbody></table>
<details><summary>O meu Debian diz que não estou no arquivo sudoers</summary>
<p>Isso acontece quando você cria uma senha para o root na instalação: o Debian então não coloca a sua conta na lista do porteiro. Para entrar nela:</p>
<ol><li>Digite <code>su -</code> e informe a senha do root. A linha passa a terminar com <code>#</code>.</li>
<li>Digite <code>usermod -aG sudo ana</code>, trocando ana pelo seu usuário.</li>
<li>Digite <code>exit</code> para deixar de ser root.</li>
<li>Saia da sua sessão e entre de novo, ou reinicie. Agora o sudo funciona.</li></ol></details>
<p><a href="../comandos/intermediario/#sudo">Veja mais exemplos do comando sudo</a></p></section>
<section class="faixa"><h2>O que muda entre as distribuições</h2>
<p>O kernel é o mesmo projeto em todas. O que muda é o que vem em volta, como redes de restaurante que usam o mesmo modelo de cozinha.</p>
<table class="tabela"><thead><tr><th scope="col">Distribuição</th><th scope="col">Ideia</th><th scope="col">Instala programas com</th><th scope="col">Visual que vem com ela</th></tr></thead><tbody>{linhas}</tbody></table>
<p><a href="../distros/">Compare e escolha a sua</a></p></section>
{bloco_json("dados-maquina", ricos)}"""
        self.pagina("maquina", "Como o computador funciona, em 3D",
                    "Explore em 3D o que é hardware, kernel, shell, GNOME e distribuição, e entenda a diferença entre root e usuário comum no Linux.",
                    corpo, ["maquina.js"], "O que acontece dentro da máquina",
                    "Gire o modelo, separe as camadas e siga um comando do teclado até o disco. Linux é uma dessas camadas, e aqui você descobre qual.")

    def pag_comandos(self):
        blocos = ""
        for n, (rotulo, etapa, desc) in NIVEIS.items():
            itens = "".join(
                f'<li data-busca="{escape((c["nome"] + " " + c["faz"] + " " + c["significa"] + " " + c.get("busca", "")).lower())}"><a href="{n}/#{apelido(c["nome"])}">'
                f'<code>{escape(c["nome"])}</code><span>{escape(c["faz"])}</span></a></li>'
                for c in self.comandos if c["nivel"] == n)
            blocos += (f'<section class="nivel {n}"><h2><a href="{n}/">{rotulo}</a></h2><p>{desc}</p><ul class="indice">{itens}</ul></section>')
        corpo = f"""<div class="convite"><p>Ler ajuda, mas é digitando que se aprende. No treino, você recebe uma situação e responde com o comando.</p><a class="acao" href="treino/">Começar o treino</a></div>
<div class="busca"><label for="filtro">O que você quer fazer?</label><input type="search" id="filtro" placeholder="copiar, senha, rede" autocomplete="off"><p id="contagem" role="status"></p></div>
{blocos}"""
        self.pagina("comandos", "Comandos Linux explicados para leigos",
                    f"{len(self.comandos)} comandos Linux em quatro níveis, do básico à segurança, com exemplos e comparações do dia a dia.",
                    corpo, h1="Comandos, do primeiro passo aos escudos",
                    abre="A cor indica o nível. Procure pelo que você quer fazer, mesmo sem saber o nome do comando.")
        ordem = list(NIVEIS)
        for i, (n, (rotulo, etapa, desc)) in enumerate(NIVEIS.items()):
            lista = [c for c in self.comandos if c["nivel"] == n]
            itens = ""
            for c in lista:
                exemplos = "".join(f"<dt><code>{escape(a)}</code></dt><dd>{rico(b)}</dd>" for a, b in c["exemplos"])
                cuidado = f'<p class="cuidado"><strong>Cuidado.</strong> {rico(c["cuidado"])}</p>' if c.get("cuidado") else ""
                itens += (f'<article class="comando" id="{apelido(c["nome"])}"><header><h2>{escape(c["nome"])}</h2>'
                          f'<p>{escape(c["significa"])}</p></header><div><p class="faz">{rico(c["faz"])}</p>'
                          f'<p class="analogia">{rico(c["analogia"])}</p><dl class="exemplos">{exemplos}</dl>{cuidado}</div></article>')
            atalhos = "".join(f'<li><a href="#{apelido(c["nome"])}">{escape(c["nome"])}</a></li>' for c in lista)
            seguinte = ""
            if i + 1 < len(ordem):
                p = ordem[i + 1]
                seguinte = f'<p class="seguinte">Terminou? Siga para <a href="../{p}/">{NIVEIS[p][0].lower()}</a>.</p>'
            seguinte = f'<p class="seguinte">Hora de praticar: <a href="../treino/#treinar-{n}">treine estes comandos</a>.</p>' + seguinte
            dica = ("Só teste em computadores seus ou com autorização. " if n == "seguranca" else "")
            self.pagina(f"comandos/{n}", f"Comandos Linux: {rotulo.lower()}",
                        f"{rotulo}: {', '.join(c['nome'] for c in lista[:8])} e outros comandos Linux, com exemplos prontos e comparações simples.",
                        f'<div class="{n}"><ul class="atalhos" aria-label="Comandos desta página">{atalhos}</ul>{itens}{seguinte}</div>',
                        h1=f"{etapa}: comandos de nível {rotulo.lower()}" if n != "seguranca" else "Escudos: comandos de segurança",
                        abre=desc + " " + dica + "Os exemplos valem para Debian, Ubuntu e Mint.")

    def pag_treino(self):
        por_nome = {c["nome"]: c for c in self.comandos}
        # Dicionário para explicar o que faz um comando digitado no lugar de outro
        dicionario = {c["nome"]: c["faz"] for c in self.comandos if " " not in c["nome"]}
        for c in self.comandos:
            for parte in re.findall(r"[a-z][a-z0-9-]+", c["nome"].split("(")[0]) if re.search(r"[ ,]", c["nome"]) else ():
                dicionario.setdefault(parte, c["faz"])
        perguntas, estrelas = [], {n: [] for n in NIVEIS}
        for p in self.treino:
            c = por_nome[p["comando"]]
            k = apelido(c["nome"])
            perguntas.append({"i": p["respostas"][0], "k": k, "n": c["nivel"], "g": p["etapa"], "q": p["pede"], "r": p["respostas"],
                              "o": p.get("livre", []), "e": p.get("engano", []), "d": p["depois"], "a": p.get("dica", c["analogia"]), "l": f'../{c["nivel"]}/#{k}'})
            if c not in estrelas[c["nivel"]]:
                estrelas[c["nivel"]].append(c)
        mapa = ""
        for n, lista in estrelas.items():
            pontos, astros = [], ""
            for i, c in enumerate(lista):
                lin, col = divmod(i, 3)
                col = 2 - col if lin % 2 else col  # vai e volta, para a linha ligar vizinhas
                sorte = hashlib.sha256(c["nome"].encode()).digest()
                x, y, k = 66 + col * 124 + sorte[0] % 17 - 8, 30 + lin * 62 + sorte[1] % 21 - 10, apelido(c["nome"])
                pontos.append(f"{x} {y}")
                nome = c["nome"].replace(" (curinga)", "")
                astros += (f'<a href="../{n}/#{k}" data-k="{k}" data-nome="{escape(nome)}"><rect class="alvo" x="{x - 50}" y="{y - 20}" width="100" height="48"/>'
                           f'<path class="astro" d="M{x} {y - 11}Q{x + 2} {y - 2} {x + 11} {y}Q{x + 2} {y + 2} {x} {y + 11}Q{x - 2} {y + 2} {x - 11} {y}Q{x - 2} {y - 2} {x} {y - 11}Z"/>'
                           f'<text x="{x}" y="{y + 24}">{escape(nome)}</text></a>')
            altura = (len(lista) + 2) // 3 * 62 + 14
            mapa += (f'<div class="constelacao {n}"><h3>{NIVEIS[n][0]}</h3><p class="conta">{len(lista)} comandos</p>'
                     f'<svg viewBox="0 0 380 {altura}" role="group" aria-label="Estrelas do nível {NIVEIS[n][0].lower()}"><path d="M{"L".join(pontos)}"/>{astros}</svg></div>')
        botoes = "".join(f'<button type="button" class="{n}" id="treinar-{n}" data-nivel="{n}"><b>{r[0]}</b><small>{sum(p["n"] == n for p in perguntas)} perguntas</small></button>' for n, r in NIVEIS.items())
        corpo = f"""<noscript><p>O treino precisa de JavaScript ligado no navegador. As <a href="../">explicações dos comandos</a> funcionam sem ele.</p></noscript>
<div id="treino" hidden>
<section id="escolha"><h2>O que você quer treinar?</h2><p>Cada rodada tem 10 perguntas. Nunca usou Linux? Comece pelo básico.</p>
<div class="partidas">{botoes}<button type="button" class="todos" id="treinar-tudo" data-nivel="todos"><b>Misturado</b><small>{len(perguntas)} perguntas</small></button></div></section>
<section class="console" id="jogo" aria-label="Rodada de treino" hidden>
<div class="missao"><div class="placar"><span id="t-numero"></span><span>Vale <b id="t-vale">0</b></span><span>Pontos <b id="t-pontos">0</b></span><span>Sequência <b id="t-seq">0</b></span><button type="button" id="t-sair">Sair</button></div>
<p class="pede" id="t-pede" aria-live="polite"></p><progress id="t-barra" max="10" value="0" aria-label="Andamento da rodada"></progress></div>
<div class="saida" id="t-saida" role="log" aria-label="Suas respostas" tabindex="0"></div>
<form class="entrada" id="t-entrada"><label for="t-linha"><span>ana@bootnauta:</span><b>~$</b></label><input id="t-linha" type="text" aria-label="Digite o comando" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"><button type="submit" id="t-enviar">Enter</button></form>
<div class="teclas" id="t-teclas"></div></section>
<section id="fim" hidden><h2 id="fim-titulo" tabindex="-1"><span id="fim-pontos"></span></h2><p id="fim-resumo"></p><ul class="rever" id="fim-rever"></ul>
<p id="guardado" hidden>Este navegador não deixou guardar o progresso. Isso acontece em janelas anônimas.</p>
<div class="acoes"><button type="button" class="acao" id="fim-outra">Jogar outra rodada</button><button type="button" class="secundaria" id="fim-nivel">Trocar de nível</button></div></section>
</div>
<section class="faixa"><h2>Seu mapa de estrelas</h2><p>Cada estrela é um comando. Ela acende por completo quando você acerta de primeira em pelo menos três dias diferentes. Toque em uma para ler a explicação.</p>
<p class="legenda"><span>Total de pontos: <b id="total">0</b></span><span>Maior sequência: <b id="recorde">0</b></span></p>
<div class="mapa">{mapa}</div></section>
<section class="faixa"><h2>Como funciona</h2><dl class="pares">
<dt>Pontos</dt><dd>Uma pergunta vale de 10 a 20 pontos. Cada dica ou erro diminui o valor dela, mas você nunca perde o que já ganhou. Acertos seguidos dão bônus.</dd>
<dt>Errou?</dt><dd>A pergunta volta na mesma rodada, um pouco depois. Trocar uma letra sem querer não custa nada.</dd>
<dt>Revisão</dt><dd>O que você acerta volta depois de 1, 3, 7 e 21 dias. É como regar uma planta antes que ela seque: a memória fica mais forte.</dd>
<dt>Segurança</dt><dd>Nada do que você digita é executado. Dá para treinar até os comandos perigosos.</dd>
<dt>Seus dados</dt><dd>Não há cadastro. O progresso fica guardado só neste navegador. Se você trocar de aparelho, começa de novo.</dd>
</dl><p><button type="button" class="secundaria" id="apagar" hidden>Apagar meu progresso</button></p></section>
{bloco_json("dados-treino", {"perguntas": perguntas, "dicionario": dicionario})}"""
        self.pagina("comandos/treino", "Treino de comandos Linux", "Treine comandos Linux digitando: situações reais, dicas, correção que explica o erro e revisão no tempo certo. Grátis e sem cadastro.",
                    corpo, ["corretor.js", "treino.js"], h1="Treino: você no comando",
                    abre="Leia a situação, digite o comando e veja na hora se acertou. Se errar, o treino explica o porquê.")

    def pag_historia(self):
        corpo_marcos = ""
        for era, nome in ERAS.items():
            itens = "".join(
                f'<li><time datetime="{m["ano"]}">{m["ano"]}</time><div><h3>{escape(m["titulo"])}</h3><p>{rico(m["texto"])}</p></div></li>'
                for m in self.historia["marco"] if m["era"] == era)
            corpo_marcos += f'<section class="era" id="{era}"><h2>{nome}</h2><ol>{itens}</ol></section>'
        pessoas = "".join(
            f'<li><h3>{escape(p["nome"])}</h3>' + (f'<p class="vida">{p["vida"]}</p>' if p["vida"] else "")
            + f'<p class="feito">{escape(p["feito"])}</p><p>{rico(p["texto"])}</p></li>' for p in self.historia["pessoa"])
        atalhos = "".join(f'<li><a href="#{e}">{n}</a></li>' for e, n in ERAS.items()) + '<li><a href="#pessoas">Pessoas</a></li>'
        self.pagina("historia", "História do computador e do Linux: linha do tempo",
                    "De Ada Lovelace e do ENIAC ao Linux em Marte: a linha do tempo da computação e as pessoas que a construíram.",
                    f'<ul class="atalhos" aria-label="Partes da página">{atalhos}</ul><div class="tempo">{corpo_marcos}</div>'
                    f'<section class="faixa" id="pessoas"><h2>Quem abriu o caminho</h2><ul class="pessoas">{pessoas}</ul></section>',
                    h1="Da engrenagem ao espaço",
                    abre="Nenhum gênio fez isso sozinho. Cada pessoa aqui subiu no ombro da anterior, de uma máquina que nunca saiu do papel até um helicóptero em Marte.")

    def pag_distros(self):
        d, hoje = self.distros, date.today().isoformat()
        escolhas = "".join(f'<li><p class="perfil">{escape(e["perfil"])}</p><h3><a href="{e["link"]}" rel="noopener">{escape(e["distro"])}</a></h3><p>{rico(e["porque"])}</p></li>' for e in d["escolha"])
        usos = "".join(f'<dt>{escape(u["onde"])}</dt><dd>{rico(u["texto"])}</dd>' for u in d["uso"])
        desk = "".join(f'<tr><th scope="row"><a href="{k["link"]}" rel="noopener">{escape(k["nome"])}</a></th><td data-r="Como é">{escape(k["ideia"])}</td><td data-r="Para quem">{escape(k["para"])}</td><td data-r="Peso">{escape(k["peso"])}</td></tr>' for k in d["desktop"])
        emp = "".join(f'<dt><a href="{k["link"]}" rel="noopener">{escape(k["nome"])}</a></dt><dd>{rico(k["texto"])}</dd>' for k in d["empresa"])
        fim = "".join(f'<li><h3>{escape(k["nome"])}</h3><p class="vida">{escape(k["quando"])}</p><p>{rico(k["texto"])}</p><p>Hoje: {escape(k["depois"])}.</p></li>' for k in d["fim"])
        linhas = ""
        for s in self.versoes["sistemas"].values():
            for i, v in enumerate(s["versoes"]):
                eol = v["fim"]
                if isinstance(eol, str):
                    estado, texto, prazo = ("fim", "Encerrada", tempo(eol)) if eol < hoje else ("ok", "Com correções", tempo(eol))
                else:
                    estado, texto, prazo = ("fim", "Encerrada", "") if eol else ("ok", "Com correções", "Sem data anunciada")
                rotulo = f'{s["nome"]} {v["versao"]}{" LTS" if v["lts"] else ""}'
                ultima = v["ultima"] if v["ultima"] != v["versao"] else "–"
                linhas += (f'<tr{" class=primeira" if i == 0 else ""}><th scope="row">{escape(rotulo)}</th><td data-r="Lançada">{tempo(v["lancamento"]) if v["lancamento"] else "–"}</td>'
                           f'<td data-r="Edição mais nova">{escape(ultima)}</td><td data-r="Correções até">{prazo}</td>'
                           f'<td data-r="Situação"><span class="estado {estado}"{f" data-fim={eol}" if isinstance(eol, str) else ""}>{texto}</span></td></tr>')
        corpo = f"""<ul class="atalhos" aria-label="Partes da página"><li><a href="#escolher">Escolher</a></li><li><a href="#usos">Onde é usado</a></li><li><a href="#desktops">Desktops</a></li><li><a href="#empresas">Empresas</a></li><li><a href="#prazos">Versões e prazos</a></li><li><a href="#encerradas">Encerradas</a></li></ul>
<section class="faixa" id="escolher"><h2>Qual combina com você?</h2><ul class="escolhas">{escolhas}</ul></section>
<section class="faixa" id="usos"><h2>Onde o Linux é usado</h2><dl class="pares">{usos}</dl></section>
<section class="faixa" id="desktops"><h2>Ambientes gráficos</h2><p>É o painel do carro. Você pode trocar sem trocar o motor.</p>
<table class="tabela"><thead><tr><th scope="col">Nome</th><th scope="col">Como é</th><th scope="col">Para quem</th><th scope="col">Peso</th></tr></thead><tbody>{desk}</tbody></table></section>
<section class="faixa" id="empresas"><h2>Nas empresas</h2><p>Aqui importa ter suporte por muitos anos e alguém para chamar quando algo falha.</p><dl class="pares">{emp}</dl></section>
<section class="faixa" id="prazos"><h2>Versões e prazos</h2><p>Sistema tem validade, como remédio. Depois do prazo, ele ainda liga, mas para de receber correções de segurança gratuitas.</p>
<table class="tabela versoes"><thead><tr><th scope="col">Versão</th><th scope="col">Lançada</th><th scope="col">Edição mais nova</th><th scope="col">Correções até</th><th scope="col">Situação</th></tr></thead><tbody>{linhas}</tbody></table>
<p class="onde">Dados de <a href="https://endoflife.date/" rel="noopener">endoflife.date</a>, consultados em {tempo(self.versoes["consultado"])}. No Debian, o prazo inclui a equipe de suporte estendido (LTS). Suporte pago pode ir além.</p></section>
<section class="faixa" id="encerradas"><h2>Estrelas que se apagaram</h2><p>Se um tutorial mandar instalar uma destas, ele está desatualizado.</p><ul class="pessoas">{fim}</ul></section>"""
        self.pagina("distros", "Distribuições Linux: qual escolher e prazos de suporte",
                    "Qual distribuição Linux escolher, onde o Linux é usado, ambientes gráficos, opções para empresas, prazos de suporte e projetos encerrados.",
                    corpo, h1="Distribuições: muitos planetas, um mesmo sol",
                    abre="O sol é o kernel Linux. Cada distribuição é um planeta com clima próprio, e você pode visitar vários antes de escolher onde morar.")

    def pag_glossario(self):
        itens = "".join(f'<div class="ficha" id="{apelido(t["nome"])}"><h2>{escape(t["nome"])}</h2><div><p>{rico(t["texto"])}</p><p class="analogia">{rico(t["analogia"])}</p></div></div>' for t in self.termos)
        self.pagina("glossario", "Glossário Linux em linguagem simples",
                    "Kernel, shell, root, distribuição, contêiner e outros termos do Linux explicados com comparações do dia a dia.",
                    itens, h1="Palavras difíceis, sem complicação",
                    abre="Cada termo traz o que é e uma comparação. Se a comparação bastar, siga em frente.")

    def pag_links(self):
        corpo = ""
        for g in self.links:
            itens = "".join(f'<li><h3><a href="{l["url"]}" rel="noopener"{" hreflang=en" if l["idioma"] == "en" else ""}>{escape(l["nome"])}</a></h3><p>{rico(l["texto"])}</p><p class="idioma">{"Em inglês" if l["idioma"] == "en" else "Em português"}</p></li>' for l in g["link"])
            corpo += f'<section class="faixa" id="{apelido(g["nome"])}"><h2>{escape(g["nome"])}</h2><ul class="elos">{itens}</ul></section>'
        self.pagina("links", "Melhores sites para aprender Linux",
                    "Sites de referência para aprender Linux: guias em português, prática no navegador, documentação, comunidade, segurança e certificações.",
                    corpo, h1="Outras estações que valem a visita",
                    abre="Sites que são referência na comunidade. Os que estão em português vêm marcados.")

    def pag_atualizacoes(self):
        convite = ""
        if self.cfg.get("repositorio") or self.cfg.get("contato"):
            vias = []
            if self.cfg.get("repositorio"):
                vias.append(f'pelo <a href="{escape(self.cfg["repositorio"])}" rel="noopener">repositório do projeto</a>')
            if self.cfg.get("contato"):
                vias.append(f'por <a href="{escape(self.cfg["contato"])}">mensagem</a>')
            convite = f'<section class="faixa"><h2>Quer ajudar?</h2><p>Mande correções, comparações melhores e links novos {" ou ".join(vias)}.</p></section>'
        feed = '<p><a href="../feed.xml">Acompanhe por RSS</a></p>' if self.url else ""
        self.pagina("atualizacoes", "Atualizações do site", "O que mudou no Bootnauta, com data e páginas afetadas.",
                    self.lista_diario(self.diario, "../") + feed + convite, h1="Diário de bordo",
                    abre="Tudo o que mudou no site, do mais novo para o mais antigo.")

    def extras(self):
        base = self.url + "/" if self.url else "/"
        (SAIDA / "404.html").write_text(f"""<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Página não encontrada | {self.cfg["nome"]}</title><style>body{{background:#071a26;color:#e4eef0;font:1.1rem/1.6 ui-monospace,Consolas,monospace;margin:0;min-height:100vh;display:grid;place-content:center;padding:1.5rem}}a{{color:#7fd6cf}}h1{{font-size:1.5rem}}</style></head><body><h1>cd: este lugar não existe no mapa</h1><p>O endereço pode ter mudado ou ter sido digitado errado.</p><p><a href="{base}">Voltar para o início</a></p></body></html>""", "utf-8")
        robots = "User-agent: *\nAllow: /\n"
        if self.url:
            robots += f"Sitemap: {self.url}/sitemap.xml\n"
            urls = "".join(f"<url><loc>{self.url}/{c + '/' if c else ''}</loc><lastmod>{d.isoformat()}</lastmod></url>" for c, d in self.paginas)
            (SAIDA / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>', "utf-8")
            itens = ""
            for a in self.diario[:20]:
                quando = format_datetime(datetime(a["data"].year, a["data"].month, a["data"].day, 12, tzinfo=timezone.utc))
                guid = f'{a["data"].isoformat()}-{apelido(a["titulo"])}'
                itens += f'<item><title>{escape(a["titulo"])}</title><link>{self.url}/atualizacoes/</link><guid isPermaLink="false">{guid}</guid><pubDate>{quando}</pubDate><description>{escape(a["texto"])}</description></item>'
            (SAIDA / "feed.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>{self.cfg["nome"]}</title><link>{self.url}/</link><description>{escape(self.cfg["descricao"])}</description><language>pt-BR</language>{itens}</channel></rss>', "utf-8")
        (SAIDA / "robots.txt").write_text(robots, "utf-8")

    def gerar(self):
        self.preparar()
        for pagina in (self.inicio, self.pag_maquina, self.pag_comandos, self.pag_treino, self.pag_historia, self.pag_distros,
                       self.pag_glossario, self.pag_links, self.pag_atualizacoes, self.extras):
            pagina()
        print(f"{len(self.paginas)} páginas geradas em {SAIDA}")
        if not self.url:
            print("Aviso: preencha url em conteudo/site.toml antes de publicar, para criar sitemap, RSS e endereços oficiais.")


def servir(porta=8000):
    from functools import partial
    from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
    SimpleHTTPRequestHandler.extensions_map[".js"] = "text/javascript"
    print(f"Abra http://localhost:{porta} (Ctrl+C para parar)", flush=True)
    ThreadingHTTPServer(("127.0.0.1", porta), partial(SimpleHTTPRequestHandler, directory=str(SAIDA))).serve_forever()


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    Site().gerar()
    if "--servir" in sys.argv:
        try:
            servir()
        except KeyboardInterrupt:
            pass
