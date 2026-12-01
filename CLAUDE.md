# Treinos da semana → Garmin

App web (PWA) para ver os treinos da semana no iPhone, marcar como feito e baixar cada treino em `.fit` para o Fênix 5X. O plano completo está em `PLANO.md`, que fica fora do repositório (`.gitignore`) por ter dados pessoais; se não estiver na pasta, peça ao usuário.

## Regras

- Responder em português do Brasil.
- Ao receber a descrição de um treino: propor a estrutura em passos, com durações e alvos; apontar o que ficou ambíguo; só gravar depois do "ok" do usuário.
- Ao gravar: editar `data/plano.json`, manter ids estáveis, rodar `npm run validar` (esquema + FIT) e `npm test` (inclui a ida e volta FIT de cada treino do plano), e só então fazer commit.
- Nunca apagar ou renomear o id de um treino passado: o histórico de marcações depende dele.
- Só aceitar treinos de corrida, natação e ciclismo. Se o usuário pedir outro esporte, avisar que está fora do escopo deste plano.
- Em treino de bike, sempre perguntar ou confirmar se é rua ou rolo. Perguntar também se é dia de T2 e, se for, criar bike e corrida ligadas por `combinado` (mesmo `grupo`, `ordem` 1 e 2).
- Em natação, assumir piscina de 25 m, salvo aviso do usuário, e recusar distância que não fecha com a piscina.
- Ritmos, zonas de FC, FTP e tamanho da piscina vêm do usuário. Não inventar valores; perguntar.
- Não guardar credenciais de Garmin nem de terceiros no repositório.
- Treinos com `"exemplo": true` são só demonstração; remover quando o plano real entrar (são futuros, então podem sair).

## Formato de `data/plano.json`

Esquema completo em `src/dados/esquema.ts` (Zod). Resumo:

- Treino: `id` (minúsculas, números e hífen; padrão `AAAA-MM-DD-esporte-descricao`), `data`, `esporte` (`corrida` | `natacao` | `bike`), `titulo`, `resumo?`, `observacoes?`, `combinado?`, `passos`.
  - Bike: `ambiente` obrigatório (`rua` | `rolo`). Natação: `piscina?` (herda `config.piscinaPadrao`).
- Passo: `tipo` (`aquecimento` | `ativo` | `tiro` | `recuperacao` | `descanso` | `desaquecimento`), `nome?`, `duracao`, `alvo?`, `equipamento?` (natação), `nota?`.
  - `duracao`: `{ "tempo": s }`, `{ "distancia": m }` ou `{ "botaoLap": true }`.
  - Repetição: `{ "tipo": "repeticao", "vezes": n, "passos": [...] }`, um nível só.
- Alvos: corrida `livre`/`ritmo` (`de`,`ate` em "m:ss" por km)/`fc` (`zona` ou `de`,`ate` bpm); natação `livre`/`nado` (`estilo`: crawl, costas, peito, borboleta, educativo, misto, medley); bike `livre`/`potencia` (`zona`, ou `unidade` `watts`|`ftp` com `de`,`ate`)/`fc`/`cadencia` (`de`,`ate` rpm).
- `config.rotaImportacao`: `A`, `B`, `C` ou `D`, preencher quando a Fase 0 confirmar a rota (muda as instruções no app).

## Comandos

- `npm run dev`: servidor local.
- `npm test`: testes (Vitest).
- `npm run validar`: valida `data/plano.json` e gera o FIT de cada treino.
- `npm run fase0`: gera os `.fit` de teste em `fase0/`.
- `npm run sync`: envia os treinos de hoje em diante ao intervals.icu (precisa de `INTERVALS_API_KEY`; `-- --teste` só mostra o que faria). Roda sozinho no GitHub Actions a cada push, com o segredo `INTERVALS_API_KEY` do repositório.
- `npm run build`: build de produção em `dist/` (o deploy roda no GitHub Actions a cada push na `main`).

## Envio ao relógio

O app do Garmin Connect no iPhone trata o `.fit` como percurso e o site do Connect só importa atividades (testado em 30/11/2026). Por isso os treinos vão ao relógio pelo intervals.icu: `src/intervals/sync.ts` sobe cada treino (o nosso FIT em base64, `external_id` = `avoc-` + id) e o intervals.icu repassa ao Garmin Connect os próximos ~7 dias. Só treinos de hoje em diante são criados, atualizados ou apagados; exemplos não sobem.

## Estrutura

- `src/dados`: esquema e tipos. `src/semana`: datas (fuso UTC-3) e totais. `src/estado`: marcações em localStorage e backup. `src/fit`: conversão treino → FIT. `src/ui`: telas (`tema.ts`: tema terminal escuro, o padrão, ou claro; a preferência fica em `treinos:prefs:v1` e é aplicada em `index.html` antes da primeira pintura; cores em `src/estilo.css`). `src/sw.js`: service worker (o build injeta a lista de arquivos).
- `data/plano.json` é lido em tempo de execução (`plano.json` no site), com rede primeiro e cache como reserva offline.
