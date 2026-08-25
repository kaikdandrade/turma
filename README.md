<p align="center">
  <a href="https://quellesh.web.app">
    <img src="./assets/qlash-logo.png" alt="Qlashh" width="310">
  </a>
</p>

<h1 align="center">Qlashh</h1>

<p align="center">
  Uma sala de estudos multiplayer que transforma revisão, exercícios e atividades em uma experiência de grupo mais dinâmica.
</p>

<p align="center">
  <a href="https://quellesh.web.app">
    <img src="https://img.shields.io/badge/Acessar-quellesh.web.app-075BFF?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Acessar o Qlashh">
  </a>
  <img src="https://img.shields.io/badge/jogadores-at%C3%A9%2010-F8C52C?style=for-the-badge" alt="Até 10 jogadores">
  <img src="https://img.shields.io/badge/licen%C3%A7a-MIT-22C55E?style=for-the-badge" alt="Licença MIT">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-estrutura-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/CSS3-interface-1572B6?style=flat-square&logo=css3&logoColor=white" alt="CSS3">
  <img src="https://img.shields.io/badge/JavaScript-l%C3%B3gica-F7DF1E?style=flat-square&logo=javascript&logoColor=111" alt="JavaScript">
  <img src="https://img.shields.io/badge/Firebase-auth%20%2B%20banco-FFCA28?style=flat-square&logo=firebase&logoColor=111" alt="Firebase">
  <img src="https://img.shields.io/badge/WebRTC-canal%20de%20voz-333333?style=flat-square&logo=webrtc&logoColor=white" alt="WebRTC">
  <img src="https://img.shields.io/badge/PDF.js-visualizador-B30B00?style=flat-square&logo=adobeacrobatreader&logoColor=white" alt="PDF.js">
  <img src="https://img.shields.io/badge/MathLive-matem%C3%A1tica-6C5CE7?style=flat-square" alt="MathLive">
</p>

<p align="center">
  <strong><a href="https://quellesh.web.app">Abrir o Qlashh</a></strong>
</p>

---

## Sobre o projeto

O **Qlashh** é uma plataforma web de estudo em grupo com dinâmica de gincana. Um usuário cria a sala, organiza a atividade e convida os demais participantes. A turma pode responder questões, trabalhar a partir de um PDF, conversar pelo canal de voz e avaliar respostas em conjunto.

A proposta é manter a experiência simples para quem está estudando: os detalhes técnicos ficam por trás da interface e o participante vê apenas o que precisa para entrar, responder, conversar e acompanhar a sessão.

O projeto foi pensado para funcionar diretamente no navegador, sem aplicação para instalar e sem um servidor próprio dedicado.

## Principais recursos

- Salas multiplayer para **até 10 jogadores**.
- Criação de sala vinculada a uma conta Google.
- Entrada de participantes por apelido, código ou link de convite.
- Permissão configurável para que integrantes possam ou não compartilhar convites.
- Opção de permitir ou bloquear a entrada de novos jogadores depois que a atividade começa.
- Banco de questões administrado pelo criador da sala.
- Questões de **múltipla escolha** e **discursivas**.
- Editor e teclado matemático para enunciados, alternativas e respostas.
- Pontuação opcional e valor configurável por questão.
- Tempo por questão opcional.
- Atividades baseadas em **PDF de até 4 MB**.
- Visualizador de PDF próprio, com navegação, zoom, ajuste de largura e tela cheia.
- Uma resposta por vez nas atividades em PDF, com navegação entre questões.
- Avaliação coletiva das respostas discursivas e das respostas do PDF.
- Votação para classificar respostas como corretas ou incorretas.
- Ordem individual de questões para cada participante.
- Lista de jogadores funcionando também como ranking quando a pontuação está ativa.
- Contagem regressiva antes do início da sessão com efeitos sonoros.
- Efeitos sonoros de interação para mouse e toque.
- Persistência da sala e do progresso após recarregar a página.
- Retorno automático ao lobby depois da conclusão de uma sessão.
- Possibilidade de iniciar várias sessões de estudo na mesma sala.
- Encerramento da partida atual pelo criador sem apagar a sala.
- Saída voluntária do estudante a qualquer momento.
- Fechamento definitivo da sala pelo criador, removendo seus dados e participantes.
- Interface responsiva para desktop e dispositivos móveis.

## Canal de voz

O Qlashh possui comunicação por voz diretamente dentro da sala.

Quando o canal de voz está habilitado nas configurações, os participantes podem permitir o uso do microfone e conversar sem precisar abrir outro aplicativo. A interface utiliza os próprios blocos da lista de jogadores para indicar e controlar o áudio.

Entre os recursos estão:

- microfone do próprio jogador;
- indicação visual de quem está falando;
- botão para mutar e desmutar o próprio microfone;
- mute individual de outros participantes;
- opção para deixar de ouvir todos os participantes de uma só vez;
- cancelamento de eco;
- supressão de ruído oferecida pelo navegador;
- controle automático de ganho quando suportado;
- filtro base para reduzir ruídos de baixa intensidade;
- restauração da participação após reload sem transformar uma atualização da página em saída da sala.

O áudio utiliza **WebRTC** para comunicação entre os navegadores. O banco é usado para a sinalização necessária à conexão; o áudio não é salvo como gravação.

> Em redes muito restritivas, conexões WebRTC puramente ponto a ponto podem não ser estabelecidas entre todos os participantes. O projeto não depende de um servidor TURN pago.

## Banco de questões

O conteúdo das atividades é controlado pelo criador da sala.

### Múltipla escolha

O criador pode escrever o enunciado, criar alternativas, marcar a correta e definir a pontuação quando esse recurso estiver habilitado. Campos matemáticos permitem utilizar frações, potências, raízes, símbolos e outras expressões.

Durante a atividade, cada participante recebe sua própria sequência de questões. A correção das questões objetivas utiliza a alternativa marcada como correta.

### Discursivas

As respostas discursivas utilizam o editor matemático e podem ser avaliadas coletivamente ao final da etapa. Os integrantes visualizam as respostas da turma e podem votar em **Correta** ou **Incorreta**.

## Atividades em PDF

O criador também pode utilizar uma atividade pronta em PDF.

O fluxo é simples:

1. selecionar um PDF de até 4 MB;
2. informar a quantidade de respostas da atividade;
3. salvar o conteúdo na sala;
4. iniciar a sessão;
5. cada jogador consulta o PDF e responde uma questão por vez;
6. ao final, a turma pode avaliar as respostas dos demais participantes.

Se o criador apenas alterar a quantidade de respostas sem trocar o arquivo, o PDF não precisa ser enviado novamente. Se selecionar outro arquivo, o conteúdo anterior é substituído.

O visualizador é integrado ao layout do Qlashh e não utiliza a interface padrão de PDF do navegador.

## Sessões de estudo

A sala e a sessão de estudo são tratadas separadamente.

Isso significa que terminar uma atividade **não fecha a sala**. Depois da conclusão, todos retornam ao lobby e o criador pode:

- iniciar outra sessão com as mesmas configurações;
- alterar tempos e pontuação;
- trocar o modo da atividade;
- editar o banco de questões;
- substituir o PDF;
- alterar permissões da sala.

Durante uma atividade, o criador também pode usar **Encerrar partida** para devolver todos ao lobby sem apagar a sala, as configurações ou o conteúdo preparado.

## Persistência e presença

O Qlashh diferencia **recarregar a página** de **sair da sala**.

Ao atualizar o navegador, a participação é restaurada e o jogador volta ao ponto correspondente da sessão. O sistema preserva informações de progresso e rascunhos necessários para continuar a atividade.

Já o botão **Sair da sala** representa uma saída real. Nesse caso, os dados daquele participante deixam de contar na atividade e as esperas dos demais jogadores são recalculadas considerando apenas quem continua na sala.

## Permissões do criador

O criador da sala possui controles adicionais para administrar a experiência:

| Ação | Criador | Participante |
| --- | :---: | :---: |
| Criar a sala | Sim | Não |
| Alterar configurações | Sim | Não |
| Cadastrar questões | Sim | Não |
| Enviar ou substituir PDF | Sim | Não |
| Iniciar atividade | Sim | Não |
| Encerrar a partida e voltar ao lobby | Sim | Não |
| Fechar definitivamente a sala | Sim | Não |
| Responder atividades | Sim | Sim |
| Participar das avaliações | Sim | Sim |
| Sair da sala | — | Sim |
| Compartilhar código/link | Sim | Conforme configuração |
| Usar o canal de voz | Conforme configuração | Conforme configuração |

## Arquitetura

```mermaid
flowchart LR
    U[Jogadores] --> UI[Interface Qlashh]
    UI --> AUTH[Autenticação]
    UI <--> DB[Banco da sala]
    UI <--> RTC[WebRTC P2P]
    UI --> PDF[PDF.js]
    UI --> MATH[MathLive]
    RTC -. sinalização .-> DB
```

### Tecnologias utilizadas

- **HTML5** para a estrutura das páginas.
- **CSS3** para layout, identidade visual, responsividade e animações.
- **JavaScript ES Modules** para toda a lógica da aplicação.
- **Firebase Authentication** para autenticação do criador da sala.
- **Firebase Realtime Database** para salas, presença, progresso, respostas, votos e sinalização do canal de voz.
- **Firebase Hosting** para publicação da aplicação.
- **WebRTC** para comunicação de voz ponto a ponto.
- **Web Audio API** para processamento básico do áudio e efeitos sonoros.
- **PDF.js** para o visualizador personalizado de documentos.
- **MathLive** para entrada e renderização de expressões matemáticas.

O projeto **não utiliza Firebase Storage**. O PDF da atividade é mantido nos dados da própria sala, respeitando o limite definido pela aplicação.

## Estrutura de arquivos

```text
Qlashh/
├── index.html
├── arena.html
├── README.md
├── LICENSE
├── firebase.json
├── database.rules.json
├── .firebaserc.example
├── assets/
│   ├── qlash-logo.png
│   ├── qlash-mascot.png
│   ├── google-g-logo.png
│   ├── room-code-eye.png
│   ├── voice-mic-idle.png
│   ├── voice-mic-speaking.png
│   ├── voice-mic-muted.png
│   ├── voice-headphones-on.png
│   └── voice-headphones-muted.png
├── css/
│   └── styles.css
└── js/
    ├── arena.js
    ├── firebase-config.js
    ├── firebase-service.js
    ├── room-service.js
    ├── voice-service.js
    ├── pdf-viewer.js
    └── utils.js
```

## Executando localmente

Como o projeto utiliza módulos JavaScript, não é recomendado abrir os arquivos HTML diretamente pelo `file://`.

Você pode iniciar um servidor local simples na raiz do projeto:

```bash
python -m http.server 8080
```

Depois acesse:

```text
http://localhost:8080
```

Também é possível usar as ferramentas locais do Firebase.

## Configurando o Firebase

Antes de publicar o projeto em outra conta Firebase:

1. crie um projeto no Firebase;
2. habilite **Authentication** com o provedor Google;
3. crie um **Realtime Database**;
4. copie as informações do aplicativo Web para `js/firebase-config.js`;
5. configure o projeto usado pelo Firebase CLI;
6. publique as regras do banco e o Hosting.

O arquivo `.firebaserc.example` pode ser usado como referência para criar seu `.firebaserc` local.

## Deploy

Com o Firebase CLI instalado e autenticado:

```bash
firebase deploy --only hosting,database
```

O site público do projeto está disponível em:

**https://quellesh.web.app**

## Observações importantes

- O acesso ao microfone depende da permissão do navegador e de uma origem segura, normalmente HTTPS.
- O PDF deve respeitar o limite de 4 MB definido pela aplicação.
- O canal de voz utiliza conexão ponto a ponto e pode ter limitações em redes corporativas, NATs ou firewalls muito restritivos.
- A aplicação foi desenhada para salas pequenas, com até 10 participantes.
- As regras do banco fazem parte da segurança do projeto e devem ser publicadas junto com alterações que dependam delas.

## Identidade visual

A interface do Qlashh utiliza azul e ciano como base para transmitir clareza e confiança, com amarelo como cor de contraste para ações e estados importantes. A identidade é complementada pelo mascote em formato de **Q**, associado à proposta de estudo e leitura.

## Licença

Este projeto é distribuído sob a **Licença MIT**. Consulte o arquivo [`LICENSE`](./LICENSE) para os termos completos.

---

<p align="center">
  <strong>Qlashh</strong><br>
  Estude em equipe. Jogue para aprender.<br><br>
  <a href="https://quellesh.web.app">quellesh.web.app</a>
</p>
