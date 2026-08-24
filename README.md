# Study Arena — Firebase Edition

Projeto de gincana de estudos multiplayer feito somente com **HTML + CSS + JavaScript + Firebase Authentication + Firebase Realtime Database**.

Não existe servidor Node.js do projeto. O Firebase funciona como backend gerenciado.

## Regras principais implementadas

- Criar sala exige login com **Google**.
- Entrar em sala pode ser:
  - como convidado, digitando apenas um apelido;
  - com Google, também escolhendo obrigatoriamente um apelido para a sala.
- O único login visível é Google.
- Convidados usam **Firebase Anonymous Auth internamente** para que as regras do banco consigam identificar cada navegador por UID sem deixar o banco público.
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
- **Anonymous** — usado somente de forma técnica para convidados que entram com apelido.

Não é necessário ativar e-mail/senha, Facebook, GitHub etc.

## 3. Criar o Realtime Database

No Firebase Console:

**Realtime Database > Create Database**

Crie o banco e depois copie o conteúdo de `database.rules.json` para a aba **Rules**.

Não use regras públicas como:

```json
{
  "rules": {
    ".read": true,
    ".write": true
  }
}
```

O projeto já inclui regras que exigem autenticação e limitam várias operações por UID/dono da sala.

## 4. Domínios autorizados do Google

Em **Authentication > Settings > Authorized domains**, deixe autorizado o domínio onde o projeto será hospedado.

Exemplos:

- `SEU_PROJETO.web.app`
- seu domínio personalizado
- domínio do GitHub Pages, se usar GitHub Pages

## 5. Executar

Como o projeto usa JavaScript Modules e Google Login, ele deve ser servido por HTTP/HTTPS. Não é recomendado abrir `index.html` diretamente usando `file://`.

Você pode hospedar no Firebase Hosting, GitHub Pages ou usar qualquer servidor estático local durante o desenvolvimento.

### Firebase Hosting

Se você já possui Firebase CLI:

```bash
firebase login
firebase use SEU_PROJECT_ID
firebase deploy --only hosting,database
```

O projeto em si continua sem Node.js no backend. A CLI serve apenas para publicar os arquivos e as regras.

## Estrutura

```text
study_arena_firebase/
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

Isso é adequado para uma gincana colaborativa entre estudantes, mas não deve ser tratado como um sistema antifraude de competição com prêmio ou valor financeiro. Para esse nível de segurança, a correção e a pontuação deveriam acontecer em ambiente confiável, como Cloud Functions ou servidor próprio.
