# Qlash

Gincana de estudos multiplayer feita com **HTML + CSS + JavaScript + Firebase Authentication + Firebase Realtime Database**.

## Estrutura

```text
Qlash/
├── index.html
├── arena.html
├── assets/
│   ├── qlash-logo.png
│   ├── qlash-mascot.png
│   └── google-g-logo.png
├── css/
│   └── styles.css
├── js/
│   ├── arena.js
│   ├── firebase-config.js
│   ├── firebase-service.js
│   ├── room-service.js
│   └── utils.js
├── database.rules.json
├── firebase.json
└── .firebaserc.example
```

## Páginas

### `index.html`
Página de apresentação do Qlash. O visual foi simplificado para evitar excesso de imagens e blocos concorrendo pela atenção.

### `arena.html`
Página focada em ação e formulário. É nela que o usuário entra com Google, cria ou entra em salas e joga.

## Firebase

O arquivo `js/firebase-config.js` já foi preenchido com os dados públicos fornecidos para o projeto `qlashh`.

O `databaseURL` não foi informado. O Firebase Realtime Database consegue tentar o host padrão com base no `projectId`, mas, se o banco tiver sido criado em outra região ou usar outra URL, copie a URL exata exibida em **Firebase Console > Realtime Database** e adicione ao objeto:

```js
databaseURL: "SUA_URL_EXATA_DO_REALTIME_DATABASE"
```

## Login com Google

- Para **criar sala**, Google é obrigatório.
- Para **entrar em sala**, Google é opcional.
- Mesmo com Google conectado, o apelido da sala continua obrigatório.
- O botão utiliza o ícone oficial colorido do Google em fundo branco.

## Criação da sala

Na tela inicial da arena, criar uma sala pede somente:

- nome da sala;
- apelido.

As demais regras ficam dentro do lobby.

## Configurações no lobby

O dono da sala pode abrir **Configurações** e alterar:

- nome da sala;
- limite de 2 a 10 jogadores;
- usar ou não cronômetro para criação de questões;
- duração do cronômetro de criação;
- usar ou não cronômetro por questão;
- duração do cronômetro de resposta;
- permitir múltipla escolha;
- permitir discursiva;
- ligar ou desligar pontuação.

Quando um cronômetro é desligado, o dono recebe um controle manual para encerrar aquela fase.

## Jogadores na sala

Não existe um bloco separado de ranking durante a partida. A própria lista **Jogadores na sala** é ordenada por pontuação quando a pontuação está ativa. O dono não é forçado a permanecer na primeira posição.

## Firebase Hosting

Se você utiliza Firebase CLI, publique os arquivos e as regras com sua rotina normal de deploy. `firebase.json` já aponta para `database.rules.json`.

## Segurança

O projeto continua sendo uma aplicação front-end com Firebase e foi pensado para estudo colaborativo. Para uma competição com premiação ou necessidade real de antifraude, correção, pontuação e validações sensíveis deveriam ser executadas em backend confiável ou Cloud Functions.
