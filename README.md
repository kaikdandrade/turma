# QLashh — Firebase Edition

Projeto de gincana de estudos multiplayer feito somente com **HTML + CSS + JavaScript + Firebase Authentication + Firebase Realtime Database**.

Não existe servidor Node.js do projeto. O Firebase funciona como backend gerenciado.

## O que mudou nesta versão

- Nome do projeto atualizado para **QLashh**.
- Interface sem emojis e sem caracteres usados como ícones decorativos.
- O botão **Copiar código** copia exclusivamente os 6 caracteres do código da sala, com fallback de clipboard.
- O botão separado **Copiar link** gera um endereço que abre diretamente o formulário de entrada daquela sala, com o código já preenchido.
- O fluxo de entrada em sala não depende mais de **Anonymous Auth**, então o erro `auth/admin-restricted-operation` deixa de acontecer para convidados.
- Apenas quem cria a sala precisa estar logado com **Google**.
- Quem entra na sala pode:
  - usar só um apelido;
  - ou entrar com Google e ainda assim escolher um apelido para a sala.

## Regras principais implementadas

- Criar sala exige login com **Google**.
- Entrar em sala pode ser:
  - como convidado, digitando apenas um apelido;
  - com Google, também escolhendo obrigatoriamente um apelido para a sala.
- O único login visível é Google.
- Sala configurável de **2 a 10 jogadores**.
- Tempo configurável para criação de questões: 15–300 segundos.
- Tempo configurável por questão: 5–180 segundos.
- Durante a criação, cada jogador pode cadastrar quantas questões conseguir.
- Questões de:
  - múltipla escolha;
  - discursiva.
- Múltipla escolha: 2–6 alternativas e uma correta.
- Discursiva: respostas aparecem após o tempo e os jogadores podem votar contra várias respostas.
- Uma resposta discursiva é anulada quando alcança `ceil(jogadoresOnline / 2)` votos contra.
- Um jogador não pode votar contra a própria resposta.
- Ranking: +100 por múltipla escolha correta e +100 por resposta discursiva que não for anulada.
- Presença online usa `/.info/connected` + `onDisconnect()` do Realtime Database.

## 1. Criar o projeto Firebase

1. Abra o Firebase Console.
2. Crie um projeto.
3. Adicione um aplicativo **Web**.
4. Copie o objeto `firebaseConfig`.
5. Cole os valores em `js/firebase-config.js`.

O campo `databaseURL` precisa apontar para a sua instância do Realtime Database.

## 2. Ativar Authentication

No Firebase Console:

**Authentication > Sign-in method**

Ative:

- **Google** — é o único login mostrado ao usuário.

Não é necessário ativar **Anonymous**, porque convidados entram apenas com apelido.

## 3. Criar o Realtime Database

No Firebase Console:

**Realtime Database > Create Database**

Crie o banco e depois copie o conteúdo de `database.rules.json` para a aba **Rules**.

## 4. Domínios autorizados do Google

Em **Authentication > Settings > Authorized domains**, deixe autorizado o domínio onde o projeto será hospedado.

Exemplos:

- `SEU_PROJETO.web.app`
- seu domínio personalizado
- domínio do GitHub Pages, se usar GitHub Pages

## 5. Executar

Como o projeto usa JavaScript Modules e Google Login, ele deve ser servido por HTTP/HTTPS. Não é recomendado abrir `index.html` diretamente usando `file://`.

Você pode hospedar no Firebase Hosting, GitHub Pages ou usar qualquer servidor estático local durante o desenvolvimento.

## Estrutura

```text
qlashh/
├── assets/
│   └── qlashh-logo.svg
├── index.html
├── database.rules.json
├── firebase.json
├── .firebaserc.example
├── README.md
├── css/
│   └── styles.css
└── js/
    ├── app.js
    ├── firebase-config.js
    ├── firebase-service.js
    ├── room-service.js
    └── utils.js
```

## Observação de segurança

Como não existe backend próprio/Cloud Functions, o **dono da sala funciona como orquestrador** de algumas etapas: embaralhamento, correção, pontuação e avanço de rodadas. As respostas corretas ficam em `roomSecrets`, separadas dos dados públicos e protegidas por Security Rules durante a fase de resposta.

Isso é adequado para uma gincana colaborativa entre estudantes, mas não deve ser tratado como um sistema antifraude de competição com prêmio ou valor financeiro.
