# Treinos da semana → Garmin

App web (PWA) para ver os treinos da semana no iPhone, marcar como feito e baixar cada treino em `.fit` para o Fênix 5X. O plano completo está em `PLANO.md`, que fica fora do repositório (`.gitignore`) por ter dados pessoais; se não estiver na pasta, peça ao usuário.

## Regras

- Responder em português do Brasil.
- Ao receber a descrição de um treino: propor a estrutura em passos, com durações e alvos; apontar o que ficou ambíguo; só gravar depois do "ok" do usuário.
- `data/plano.json` tem formato canônico: a saída de `JSON.stringify(plano, null, 2)` mais uma linha final (`serializarPlano` em `src/dados/formato.ts`). Depois de editar, regrave nesse formato; `npm test` falha se o arquivo sair dele.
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

- Treino: campo opcional `atividade` (id da atividade no intervals.icu, ex.: `i216891402`) corrige à mão o pareamento com o executado.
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
- `npm run feito`: baixa do intervals.icu o resumo do executado e grava `data/feito.json` (fora do git; precisa de `INTERVALS_API_KEY`). O deploy roda isso antes do build.
- `npm run build`: build de produção em `dist/` (o deploy roda no GitHub Actions a cada push na `main`).

## Envio ao relógio

O app do Garmin Connect no iPhone trata o `.fit` como percurso e o site do Connect só importa atividades (testado em 30/11/2026). Por isso os treinos vão ao relógio pelo intervals.icu: `src/intervals/sync.ts` sobe cada treino (o nosso FIT em base64, `external_id` = `avoc-` + id) e o intervals.icu repassa ao Garmin Connect os próximos ~7 dias. Só treinos de hoje em diante são criados; exemplos não sobem. Treino que muda de data leva o mesmo evento junto (nunca nasce um segundo com o mesmo `external_id`); evento que já passou e não foi movido nunca é tocado.

## Feito (v2): o que foi executado

- O deploy roda a cada push, por disparo manual e **duas vezes por hora** (`schedule`, minutos 13 e 43; o GitHub atrasa e às vezes pula execuções, então conte com até 1 hora ou mais). Ele gera `feito.json` com `npm run feito` e publica ao lado de `plano.json`. O arquivo nunca entra no git.
- **`feito.json` é público.** Só sai resumo por atividade: data, esporte, duração, distância, velocidade média, potência média, FC média, cadência, carga, intensidade, aderência; mais CTL/ATL por dia e eFTP da bike. **Nunca publicar**: GPS, mapa, nome da atividade, hora de início, peso, sono, FC de repouso, HRV. O filtro fica em `src/feito/montar.ts` (cada campo é copiado à mão) e tem teste em `tests/feito.test.ts`; campo novo só entra com o ok do usuário.
- Pareamento treino ↔ atividade (`src/feito/parear.ts`): campo `atividade` do treino (correção manual, id da atividade no intervals.icu) › pareamento do intervals.icu pelo evento `avoc-<id>` › mesma data e esporte. Atividade sem treino aparece como "extra".
- % de feito (`src/feito/aderencia.ts`): pela carga quando há carga planejada; senão pela distância (treino só por distância) ou duração (só por tempo); treino misto ou com botão lap fica sem %.
- No app, feito = marcação manual OU atividade pareada; o sync nunca desfaz a manual.
- Na prática o agendamento do GitHub quase não roda (2 execuções em 3 dias, em dezembro de 2026). Por isso o app, quando tem token guardado no aparelho, dispara o deploy sozinho ao abrir ou voltar ao primeiro plano se os dados têm mais de 30 minutos (`src/sync/auto.ts`). Sem token, só o botão sync manual e o agendamento.
- O agendamento do GitHub pode atrasar alguns minutos e, em repositório público, é desligado após 60 dias sem commits. Se o "dados de" parar de andar, um commit qualquer (ou Actions › Deploy › Enable) religa.
- VO2max é digitado em Ajustes e fica só no aparelho (entra no backup). O token do GitHub do sync imediato também fica só no aparelho e não entra no backup.

## Edição pelo app (v2.1)

- O botão **editar** da tela do treino grava em `data/plano.json` pela API do GitHub (um commit "Editar treino <id> pelo app"), com o token guardado no aparelho (precisa de Contents: write). O commit dispara o deploy normal, que publica e manda o treino ao intervals.icu. Por isso podem aparecer commits que não são do Claude: sempre faça `git pull` antes de editar o plano.
- Pelo app dá para mudar: data, título, resumo, duração de cada passo (sem trocar tempo por distância) e número de repetições; e ligar uma atividade extra a um treino (campo `atividade`). Criar e apagar treinos, esporte, alvos, lista de passos e rua × rolo continuam só em conversa com o Claude.
- Travas (`src/edicao/aplicar.ts`): o id nunca muda; treino já feito só muda título e resumo; mudar a data de um treino com `combinado` move o par junto.
- Extras (atividades sem treino no plano) vêm do `feito.json` a cada sync e **não são escritos no `plano.json`**. Aparecem como linhas `[+]`, com tela própria (`#/extra/<id>`), e não contam no % da semana.
- A página publicada tem Content-Security-Policy (em `vite.config.ts`, só no build): nada de script ou estilo embutido em `index.html`, e rede só para o próprio site e `api.github.com`. Host novo precisa entrar no `connect-src`.

## Estrutura

- `src/dados`: esquema e tipos. `src/semana`: datas (fuso UTC-3) e totais. `src/estado`: marcações em localStorage e backup. `src/fit`: conversão treino → FIT. `src/intervals`: envio do plano ao intervals.icu. `src/feito`: formato, pareamento, aderência e montagem do `feito.json`. `src/sync`: disparo do deploy pelo botão Sync e gravação do plano pela API do GitHub. `src/edicao`: regras da edição pelo app. `src/estado/pendente.ts`: edições gravadas e ainda não publicadas. `src/ui`: telas (`tema.ts`: tema terminal escuro, o padrão, ou claro; a preferência fica em `treinos:prefs:v1` e é aplicada em `index.html` antes da primeira pintura; cores em `src/estilo.css`). `src/sw.js`: service worker (o build injeta a lista de arquivos).
- `data/plano.json` e `feito.json` são lidos em tempo de execução, com rede primeiro e cache como reserva offline.
