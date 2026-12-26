"""Busca versões e prazos de suporte em endoflife.date e grava conteudo/versoes.json.

Uso: python atualizar_versoes.py
Se um site falhar, os dados anteriores daquele sistema são mantidos.
"""
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

ARQUIVO = Path(__file__).parent / "conteudo" / "versoes.json"
# (código no endoflife.date, nome no site, quantas versões mostrar)
SISTEMAS = [
    ("debian", "Debian", 3),
    ("ubuntu", "Ubuntu", 6),
    ("linuxmint", "Linux Mint", 2),
    ("fedora", "Fedora", 3),
    ("opensuse", "openSUSE Leap", 3),
    ("rhel", "Red Hat Enterprise Linux", 3),
    ("almalinux", "AlmaLinux", 3),
    ("rocky-linux", "Rocky Linux", 3),
    ("centos", "CentOS Linux", 2),
    ("alpine-linux", "Alpine Linux", 2),
    ("linux", "Kernel Linux", 2),
    ("kde-plasma", "KDE Plasma", 2),
]


def buscar(item):
    codigo, nome, quantas = item
    pedido = urllib.request.Request(
        f"https://endoflife.date/api/{codigo}.json", headers={"User-Agent": "atualizador-de-versoes"}
    )
    try:
        with urllib.request.urlopen(pedido, timeout=25) as resposta:
            ciclos = json.load(resposta)
    except Exception as erro:  # rede fora do ar, formato novo etc.
        return codigo, None, str(erro)
    versoes = [
        {
            "versao": str(c["cycle"]),
            "ultima": str(c.get("latest") or c["cycle"]),
            "lancamento": c.get("releaseDate"),
            "fim": c.get("eol"),
            "lts": codigo == "ubuntu" and bool(c.get("lts")),
        }
        for c in ciclos[:quantas]
    ]
    return codigo, {"nome": nome, "versoes": versoes}, None


def main():
    antigos = json.loads(ARQUIVO.read_text("utf-8"))["sistemas"] if ARQUIVO.exists() else {}
    novos, falhas = {}, 0
    with ThreadPoolExecutor(8) as grupo:
        for codigo, dados, erro in grupo.map(buscar, SISTEMAS):
            if erro:
                falhas += 1
                print(f"  {codigo}: falhou ({erro}); mantidos os dados anteriores")
                dados = antigos.get(codigo)
            if dados:
                if antigos and dados != antigos.get(codigo):
                    print(f"  {codigo}: mudou")
                novos[codigo] = dados
    if falhas == len(SISTEMAS):
        raise SystemExit("Nada foi atualizado: verifique a internet.")
    ARQUIVO.write_text(
        json.dumps({"consultado": date.today().isoformat(), "sistemas": novos}, ensure_ascii=False, indent=1),
        "utf-8",
    )
    print(f"{len(novos)} sistemas gravados em {ARQUIVO.name}. Agora rode: python gerar.py")


if __name__ == "__main__":
    main()
