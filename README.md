# Qlashh — versão 14

Qlashh é uma gincana de estudos multiplayer feita com HTML, CSS, JavaScript, Firebase Authentication, Firebase Realtime Database e Firebase Hosting.

O projeto não usa Firebase Storage.

## Novidades da v14

### Voice da sala

Foi adicionado voice chat com WebRTC.

- O microfone só é solicitado quando o jogador clica em **Ativar voice**.
- O áudio é transmitido diretamente entre os navegadores por WebRTC.
- O Realtime Database é usado somente para presença e sinalização da conexão de voz.
- Cada jogador pode ligar e desligar o próprio microfone.
- Na lista **Jogadores na sala**, é possível mutar ou desmutar individualmente outro participante para você.
- A interface indica quem está no voice e destaca discretamente quem está falando.
- Ao sair da sala, as conexões e o microfone são encerrados.

A implementação usa servidores STUN públicos e não possui TURN. Isso mantém o projeto sem um servidor de voz pago, mas algumas combinações específicas de rede, NAT ou firewall podem impedir uma conexão P2P entre dois participantes.

O microfone exige HTTPS em produção. Firebase Hosting já atende esse requisito.

### Visualizador próprio de PDF

O visualizador padrão do navegador foi removido da atividade.

O PDF agora é renderizado pelo PDF.js dentro de um visualizador do próprio Qlashh com:

- página anterior e próxima;
- indicador de página atual;
- zoom;
- ajuste automático à largura;
- canvas em alta resolução;
- scroll personalizado;
- visual integrado à identidade do projeto.

As respostas continuam abaixo do PDF e aparecem uma por vez, com navegação entre as questões.

O PDF.js é carregado pelo CDN público do pacote `pdfjs-dist`. O arquivo PDF da atividade continua sendo armazenado no Realtime Database em partes, com limite de 4 MB.

## Serviços Firebase utilizados

- Firebase Authentication
- Firebase Realtime Database
- Firebase Hosting

Não é utilizado Firebase Storage.

## Configuração

Os dados públicos do projeto Firebase ficam em:

`js/firebase-config.js`

No Firebase Authentication, ative o provedor Google. O login Google é obrigatório para criar uma sala e opcional para entrar em uma sala existente.

## Publicação

Publique as regras atualizadas do Realtime Database junto com o Hosting:

```bash
firebase deploy --only hosting,database
```

As regras da v14 incluem os caminhos temporários utilizados para a sinalização do WebRTC.

## Estrutura principal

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
    ├── pdf-viewer.js
    ├── room-service.js
    ├── utils.js
    └── voice-service.js
```

## Observação sobre segurança

O Qlashh continua sendo um projeto front-end voltado para estudo em grupo. A ausência de backend próprio mantém a infraestrutura simples e barata, mas não transforma a aplicação em um ambiente antifraude para competições com premiação financeira.
