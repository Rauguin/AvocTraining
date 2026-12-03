# Treinos da semana → Garmin

PWA para iPhone: treinos de corrida, natação e bike da semana, com marcação de feito, histórico, previsão e download do treino em `.fit` para o Garmin Fênix 5X.

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run validar    # valida data/plano.json
npm run fase0      # arquivos de teste de importação em fase0/
npm run feito      # resumo do executado (precisa de INTERVALS_API_KEY)
npm run build
```

## Versão 2

- **Sync com o Garmin**: duas vezes por hora o GitHub Actions lê as atividades no intervals.icu e publica `feito.json`. O app marca o treino como feito sozinho e mostra o % do planejado.
- **Planejado × feito** na tela do treino, aba **forma** (condição, fadiga, forma, carga, VO2max manual, eFTP) e tema terminal com botão dia/noite.
- `feito.json` é público e só leva resumo: nada de GPS, nome da atividade, hora de início, peso, sono ou HRV. Ele não entra no git.
- Sync imediato (opcional): em Ajustes, um token fine-grained do GitHub só deste repositório, com Actions: escrita, faz o botão sync disparar a atualização.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie este projeto para a branch `main`.
2. Em Settings › Pages, escolha **Source: GitHub Actions**.
3. Cada push na `main` roda validação, testes e build, e publica o site.
4. No iPhone, abra o endereço no Safari › Compartilhar › Adicionar à Tela de Início.

Os treinos ficam em `data/plano.json` e são montados em conversa com o Claude (regras em `CLAUDE.md`). As marcações de feito ficam no aparelho; faça backup em Ajustes.

## Versão 2.1

- **Editar pelo app**: na tela do treino, o botão editar muda data, título, resumo, duração dos passos e repetições. A mudança vira um commit em `data/plano.json` e segue para o relógio pelo deploy. Precisa de um token fine-grained do GitHub só deste repositório, com Actions e Contents em leitura e escrita, guardado em Ajustes (só no aparelho).
- **Extras como treinos**: atividades feitas fora do plano aparecem como linhas `[+]`, com tela própria, e podem ser ligadas a um treino planejado do mesmo esporte a até 3 dias de distância.
- Criar e apagar treinos, alvos e estrutura dos passos continuam em conversa com o Claude.
