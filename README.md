# Qlashh

Projeto de gincana de estudos multiplayer feito com **HTML + CSS + JavaScript + Firebase Authentication + Firebase Realtime Database**.

## Firebase usado nesta versão

O projeto **não usa Firebase Storage**.

Serviços usados:

- Firebase Authentication, para login Google de quem cria a sala;
- Firebase Realtime Database, para salas, participantes, questões, respostas, votos, pontuação e compartilhamento de PDFs;
- Firebase Hosting, para publicar o site.

O campo `storageBucket` foi removido de `js/firebase-config.js`, o SDK `firebase-storage.js` não é importado e não existe mais `storage.rules`.

## PDFs sem Firebase Storage

Quando o dono seleciona um PDF, o navegador:

1. valida se o arquivo é PDF;
2. limita o arquivo a **4 MB** para preservar desempenho e consumo do plano gratuito;
3. converte o arquivo para Base64;
4. divide o conteúdo em partes menores;
5. grava essas partes em `roomFiles/{codigoDaSala}/pdf` no Realtime Database;
6. os demais participantes remontam o PDF no próprio navegador.

Quando a sala é apagada, `roomFiles/{codigoDaSala}` também é removido.

## Configuração

Preencha `js/firebase-config.js` com a configuração pública do projeto Firebase.

No Firebase Console:

1. ative **Authentication > Google**;
2. crie o **Realtime Database**;
3. publique `database.rules.json`;
4. publique o site pelo Firebase Hosting.

## Deploy

```bash
firebase deploy --only hosting,database
```

Não use `--only storage` nesta versão.

## Estrutura

```text
Qlashh/
├── index.html
├── arena.html
├── database.rules.json
├── firebase.json
├── README.md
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

## Observação de uso gratuito

O projeto foi estruturado para não depender do Cloud Storage. PDFs são propositalmente limitados a 4 MB porque Base64 aumenta o volume transferido e o Realtime Database possui cotas de armazenamento e tráfego. Para uso acadêmico em grupos pequenos, mantenha os PDFs compactos e apague salas que não serão mais utilizadas.

## Atualização v13

- Links de convite agora exibem a opção **Entrar em outra sala**, que remove o código recebido pelo link e volta a mostrar o campo para digitar outro código.
- Ao iniciar a atividade, todos entram em uma contagem regressiva sincronizada de **5, 4, 3, 2, 1, 0** antes do começo real.
- Foram adicionados efeitos sonoros leves de interface e da contagem regressiva usando **Web Audio API**, sem arquivos de áudio externos e sem serviços pagos.
- No modo PDF, o documento agora ocupa toda a largura disponível e os campos de resposta ficam abaixo dele.
- As respostas do PDF são exibidas **uma por vez**, com navegação por Anterior, Próxima e pelos números das questões.
- A lista **Jogadores na sala** não exibe mais o número de questões concluídas.
- O projeto continua sem Firebase Storage. O PDF continua sendo compartilhado pelo Realtime Database conforme a versão anterior.
