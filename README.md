# Qlashh — versão 9

Gincana de estudos multiplayer em HTML, CSS e JavaScript com Firebase Authentication, Realtime Database e Storage.

## Mudança principal da v9

A criação de conteúdo deixou de ser uma fase coletiva. Agora **somente o criador da sala configura a atividade**.

### Banco de questões

Nas configurações, o criador pode:

- cadastrar questões de múltipla escolha;
- cadastrar questões discursivas;
- definir a alternativa correta das questões objetivas;
- remover questões antes de iniciar;
- escolher se existe tempo por questão;
- escolher se a atividade utiliza pontuação.

Os participantes não podem cadastrar ou excluir questões.

Durante a atividade eles podem marcar **Gostei** ou **Não gostei** em cada questão. Esse feedback é apenas informativo. Uma questão com mais avaliações negativas **não é removida automaticamente**. O criador continua decidindo o que permanece no banco.

## Distribuição individual e aleatória

Ao iniciar um banco de questões:

- cada jogador recebe uma ordem própria das questões;
- as ordens são deslocadas para reduzir a chance de duas pessoas começarem pela mesma questão;
- cada pessoa avança individualmente depois de responder;
- se houver tempo, uma questão não respondida avança automaticamente quando o prazo termina;
- sem tempo, o jogador pode permanecer na questão até responder;
- cada participante precisa passar por todo o banco;
- a atividade só termina quando todos os jogadores ativos concluírem todas as questões.

## Atividade em PDF

O criador também pode escolher o modo PDF:

- anexar um PDF nas configurações;
- informar quantas respostas a atividade possui;
- ativar ou desativar limite total de tempo;
- definir o tempo total quando o limite estiver ativo.

Cada participante vê o PDF e recebe exatamente a quantidade configurada de campos de resposta.

## Editor matemático

Respostas discursivas e respostas do PDF usam **MathLive** com `<math-field>`.

Isso permite escrever expressões como:

- raízes;
- frações;
- potências;
- pi;
- mais ou menos;
- integrais;
- somatórios;
- expressões LaTeX completas.

O projeto carrega MathLive via CDN e inclui uma barra rápida para os símbolos mais comuns.

## Firebase

O `js/firebase-config.js` já contém os dados públicos fornecidos para o projeto `qlashh`.

Para publicar as alterações desta versão, atualize também:

- `database.rules.json`;
- `storage.rules`.

### Deploy pela Firebase CLI

```bash
firebase deploy --only hosting,database,storage
```

## Estrutura

```text
Qlashh/
├── index.html
├── arena.html
├── database.rules.json
├── storage.rules
├── firebase.json
├── assets/
├── css/
│   └── styles.css
└── js/
    ├── arena.js
    ├── firebase-config.js
    ├── firebase-service.js
    ├── room-service.js
    └── utils.js
```

## Observação de arquitetura

O projeto continua sem backend próprio ou Cloud Functions. O criador autenticado atua como orquestrador de início, encerramento e cálculo final de pontuação. Convidados usam identificadores locais para participar da sala.
