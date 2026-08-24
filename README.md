# Qlash

Gincana de estudos multiplayer feita em HTML, CSS e JavaScript com Firebase Authentication, Realtime Database e Cloud Storage.

## Arquivos principais

- `index.html`: apresentação do Qlash.
- `arena.html`: entrada, criação de sala, lobby e partida.
- `js/firebase-config.js`: configuração pública do projeto Firebase.
- `database.rules.json`: regras do Realtime Database.
- `storage.rules`: regras para os PDFs das atividades.

## Fluxo de acesso

- Para entrar em uma sala, basta código + apelido.
- Login com Google é opcional para participantes.
- Somente usuário autenticado com Google pode criar uma sala.
- A sala suporta até 10 jogadores.

## Configurações da sala

No lobby, o dono pode escolher entre dois formatos:

### Questões criadas na sala

- múltipla escolha;
- discursiva;
- cronômetro de criação opcional;
- cronômetro por questão opcional;
- pontuação opcional.

### Atividade em PDF

- o dono anexa um arquivo PDF;
- informa quantos campos de resposta serão necessários, contando subquestões;
- define o tempo total da atividade em minutos;
- ao iniciar, todos recebem o mesmo PDF e a quantidade exata de campos configurada;
- ao encerrar, as respostas ficam organizadas por questão para discussão.

O projeto limita o PDF a 15 MB.

## Firebase

A configuração pública fornecida já foi colocada em `js/firebase-config.js`.

Para o projeto funcionar, verifique no Firebase Console:

1. Authentication: Google habilitado.
2. Realtime Database: criado e com as regras de `database.rules.json` publicadas.
3. Storage: criado e com as regras de `storage.rules` publicadas.
4. Authorized domains: domínio do site autorizado para Google Sign-In.

O `databaseURL` não foi informado. Se sua instância do Realtime Database usar uma URL regional e o SDK não conseguir detectá-la automaticamente, adicione a URL exata ao `firebaseConfig`.

## Deploy

Com a Firebase CLI configurada:

```bash
firebase deploy --only hosting,database,storage
```

## Observação sobre Cloud Storage

O modo de PDF usa Cloud Storage for Firebase. Em 2026, o Firebase exige que projetos com Cloud Storage estejam no plano Blaze, embora ainda exista cota sem cobrança dependendo da região e do uso.
