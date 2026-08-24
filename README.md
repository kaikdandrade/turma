# Qlashh — versão 15

Qlashh é uma gincana de estudos multiplayer feita com HTML, CSS, JavaScript, Firebase Authentication, Firebase Realtime Database e Firebase Hosting.

O projeto não usa Firebase Storage.

## Novidades da v15

### Canal de voz

O sistema WebRTC foi refinado e agora usa os ícones personalizados do projeto:

- `assets/voice-mic-idle.png`: jogador no canal, sem fala detectada;
- `assets/voice-mic-speaking.png`: jogador falando;
- `assets/voice-mic-muted.png`: jogador mutado localmente por você;
- `assets/voice-headphones-on.png`: você está ouvindo a sala;
- `assets/voice-headphones-muted.png`: você parou de ouvir todos;
- `assets/room-code-eye.png`: visualizar temporariamente o código da sala.

Na lista de jogadores, os ícones de microfone permitem mutar ou desmutar jogadores individualmente. No bloco do próprio jogador, o ícone de fone permite parar de ouvir todos os participantes de uma vez sem alterar o estado deles para os demais.

O destaque visual da caixa continua indicando quando alguém está falando.

Nas configurações, o criador da sala pode habilitar ou desabilitar o **Canal de voz**.

O áudio continua sendo transmitido diretamente entre navegadores com WebRTC. O Realtime Database é usado somente para presença e sinalização. A implementação usa STUN público e não possui TURN pago.

### Lobby reorganizado

- O antigo bloco superior da sala foi removido.
- O código agora aparece à direita do título do lobby.
- O código permanece oculto e só aparece enquanto o botão de olho estiver pressionado.
- Os botões **Copiar código**, **Copiar link** e **Configurações** ficam em um bloco próprio acima de **Jogadores na sala**.

### Banco de questões

Os radios foram personalizados para a identidade do Qlashh, inclusive a seleção da alternativa correta.

O aviso ao lado de **Adicionar alternativa** agora destaca em amarelo:

> Não esqueça de marcar a alternativa correta da questão.

### PDF

A área de envio foi realinhada e o aviso foi reduzido para **PDF de até 4 MB.**

O envio também evita retransmitir o mesmo PDF. O navegador calcula uma impressão digital do arquivo. Se o PDF selecionado for o mesmo já salvo, somente a quantidade de respostas é atualizada. Se o arquivo mudar, os dados anteriores são substituídos pelo novo PDF no Realtime Database.

## Serviços Firebase utilizados

- Firebase Authentication
- Firebase Realtime Database
- Firebase Hosting

Não é utilizado Firebase Storage.

## Configuração

Os dados públicos do projeto Firebase ficam em `js/firebase-config.js`.

No Firebase Authentication, ative o provedor Google. O login Google é obrigatório para criar uma sala e opcional para entrar em uma sala existente.

## Publicação

Publique as regras atualizadas do Realtime Database junto com o Hosting:

```bash
firebase deploy --only hosting,database
```

## Estrutura principal

```text
Qlashh/
├── index.html
├── arena.html
├── database.rules.json
├── firebase.json
├── README.md
├── assets/
│   ├── room-code-eye.png
│   ├── voice-headphones-muted.png
│   ├── voice-headphones-on.png
│   ├── voice-mic-idle.png
│   ├── voice-mic-muted.png
│   └── voice-mic-speaking.png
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
