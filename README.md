# Bootnauta

Site para aprender Linux com comparações simples. Você edita textos em `conteudo/`, e o Python monta as páginas em `publico/`.

É como um restaurante: `conteudo/` são os ingredientes, `gerar.py` é a receita e `publico/` é o prato pronto. **Nunca edite `publico/`**, porque ele é refeito a cada geração.

## Ver o site no seu computador

Precisa só do Python 3.11 ou mais novo. No Debian, use `python3` no lugar de `python`.

```
python gerar.py --servir
```

Abra http://localhost:8000. Para parar, aperte Ctrl+C.

## Atualizar

1. Edite o arquivo certo em `conteudo/`:

| Quero mudar | Arquivo |
|---|---|
| Comandos | `comandos.toml` |
| Perguntas do treino | `treino.toml` |
| Linha do tempo e pessoas | `historia.toml` |
| Textos da máquina em 3D | `maquina.toml` |
| Distribuições, usos e encerradas | `distros.toml` |
| Glossário | `glossario.toml` |
| Links | `links.toml` |
| Endereço do site e contato | `site.toml` |

2. Conte a mudança no topo de `atualizacoes.toml`. É isso que muda a data "Atualizado em" das páginas listadas:

```toml
[[atualizacao]]
data = 2027-01-15
titulo = "Novo comando: cowsay"
texto = "Entrou o cowsay, uma vaca que fala."
paginas = ["comandos", "comandos/basico"]
```

3. Gere e confira:

```
python gerar.py
python verificar.py --externos
```

Se faltar uma aspa, o gerador diz o arquivo e a linha do erro.

### Exemplo: um comando novo

```toml
[[comando]]
nome = "cowsay"
busca = "vaca diversão"
nivel = "basico"
significa = "a vaca diz"
faz = "Desenha uma vaca que fala o seu texto."
analogia = "É um balão de gibi dentro do terminal."
exemplos = [['sudo apt install cowsay', 'Instala'], ['cowsay "Olá"', 'A vaca diz Olá']]
cuidado = "Opcional: apague esta linha se não houver."
```

### Versões e prazos das distribuições

A tabela vem do endoflife.date. Uma vez por mês, rode:

```
python atualizar_versoes.py
python gerar.py
```

## Publicar

Cada envio (push) para a branch `main` gera, confere e publica o site sozinho no GitHub Pages: https://fernandodoc.github.io/bootnauta/

O roteiro está em `.github/workflows/publicar.yml`. Se algo falhar, a aba **Actions** do repositório mostra o motivo, e o site antigo continua no ar.

Se trocar de endereço, mude `url` em `conteudo/site.toml`.

## O que há em cada pasta

- `conteudo/`: os textos
- `recursos/`: visual (`estilo.css`), nebulosa (`ceu.js`), terminal (`terminal.js`) e 3D (`maquina.js`)
- `publico/`: o site pronto. Não vai para o GitHub, porque é refeito a cada publicação
