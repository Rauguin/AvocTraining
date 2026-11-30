# Treinos da semana → Garmin

PWA para iPhone: treinos de corrida, natação e bike da semana, com marcação de feito, histórico, previsão e download do treino em `.fit` para o Garmin Fênix 5X.

```bash
npm install
npm run dev        # http://localhost:5173
npm test
npm run validar    # valida data/plano.json
npm run fase0      # arquivos de teste de importação em fase0/
npm run build
```

## Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie este projeto para a branch `main`.
2. Em Settings › Pages, escolha **Source: GitHub Actions**.
3. Cada push na `main` roda validação, testes e build, e publica o site.
4. No iPhone, abra o endereço no Safari › Compartilhar › Adicionar à Tela de Início.

Os treinos ficam em `data/plano.json` e são montados em conversa com o Claude (regras em `CLAUDE.md`). As marcações de feito ficam no aparelho; faça backup em Ajustes.
