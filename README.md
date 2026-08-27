<p align="center">
  <a href="https://qlashh.web.app">
    <img src="./assets/qlash-logo.png" alt="QLashh" width="310">
  </a>
</p>

<h1 align="center">QLashh</h1>

<p align="center">
  Uma plataforma de estudos multiplayer que transforma revisão, exercícios e atividades em uma experiência colaborativa e dinâmica.
</p>

<p align="center">
  <a href="https://qlashh.web.app">
    <img src="https://img.shields.io/badge/Acessar-qlashh.web.app-075BFF?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Acessar QLashh">
  </a>
  <img src="https://img.shields.io/badge/jogadores-at%C3%A9%2010-F8C52C?style=for-the-badge" alt="Até 10 jogadores">
  <img src="https://img.shields.io/badge/licen%C3%A7a-MIT-22C55E?style=for-the-badge" alt="Licença MIT">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white" alt="CSS3">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=111" alt="JavaScript">
  <img src="https://img.shields.io/badge/Firebase-FFCA28?style=flat-square&logo=firebase&logoColor=111" alt="Firebase">
  <img src="https://img.shields.io/badge/Google%20AdSense-4285F4?style=flat-square&logo=googleadsense&logoColor=white" alt="Google AdSense">
  <img src="https://img.shields.io/badge/WebRTC-333333?style=flat-square&logo=webrtc&logoColor=white" alt="WebRTC">
  <img src="https://img.shields.io/badge/PDF.js-B30B00?style=flat-square&logo=adobeacrobatreader&logoColor=white" alt="PDF.js">
  <img src="https://img.shields.io/badge/MathLive-6C5CE7?style=flat-square" alt="MathLive">
</p>

<p align="center">
  <strong><a href="https://qlashh.web.app">Abrir QLashh</a></strong>
</p>

---

## Sobre o projeto

O **QLashh** é uma plataforma web de estudo em grupo com dinâmica de gincana. Um usuário cria uma sala, configura a atividade e convida outros participantes para estudar em conjunto.

As atividades podem utilizar um **banco de questões** ou um **arquivo PDF**. A plataforma também possui pontuação, temporizadores, avaliação coletiva de respostas, canal de voz, persistência de sessão e recursos voltados para conteúdos matemáticos.

Tudo funciona diretamente no navegador, com uma interface pensada para desktop e dispositivos móveis.

## Principais recursos

- Salas multiplayer para **até 10 jogadores**.
- Criação de sala vinculada à autenticação Google.
- Entrada por apelido, código da sala ou link de convite.
- Compartilhamento de código e link conforme permissão definida pelo criador.
- Opção **Permitir entrada** ativada por padrão para novos jogadores durante a atividade.
- Banco de questões com perguntas de **múltipla escolha** e **discursivas**.
- Cadastro colaborativo opcional de questões pelos estudantes.
- Pré-visualização pessoal das questões cadastradas no lobby.
- Questões dos outros participantes ocultas até o início da atividade.
- Sequência global de questões igual para todos os jogadores.
- Pontuação opcional e valor configurável por questão.
- Tempo por questão opcional.
- Atividades em **PDF de até 4 MB**.
- Pré-visualização do PDF diretamente no lobby.
- Visualizador próprio com navegação, zoom, ajuste de largura e tela cheia.
- Respostas do PDF organizadas em um painel separado para avaliação coletiva.
- Avaliação de respostas discursivas e do PDF com votos em **Correta** ou **Incorreta**.
- Teclado matemático integrado aos campos de texto.
- Sincronização entre teclado matemático e teclado padrão do dispositivo.
- Canal de voz integrado utilizando WebRTC.
- Lista de jogadores com pontuação e posição.
- Contagem regressiva antes do início das atividades.
- Efeitos sonoros de interação.
- Persistência após recarregar a página.
- Saída voluntária de estudantes durante a sessão.
- Recalculo da espera quando participantes deixam a sala.
- Possibilidade de realizar várias sessões de estudo na mesma sala.
- Encerramento da atividade atual sem apagar a sala.
- Fechamento definitivo da sala pelo criador.
- Página personalizada de erro **404** para o Firebase Hosting.

## Modos de atividade

O QLashh possui dois formatos principais de atividade.

### Banco de questões

O modo Banco de questões permite cadastrar perguntas diretamente no lobby.

São suportadas:

- questões de múltipla escolha;
- questões discursivas;
- enunciados com expressões matemáticas;
- alternativas com conteúdo matemático;
- respostas utilizando o editor matemático;
- pontuação configurável;
- tempo individual por questão.

### Cadastro colaborativo

O criador pode ativar a opção **Permitir estudantes adicionarem questões**.

Quando essa configuração está **desativada**:

- apenas as questões cadastradas pelo criador participam da atividade;
- a ordem utilizada é exatamente a ordem em que o criador cadastrou as questões.

Quando está **ativada**:

- estudantes também podem cadastrar suas próprias questões no lobby;
- cada participante vê na pré-visualização somente as questões que ele próprio cadastrou;
- as questões cadastradas pelos demais permanecem ocultas;
- todas as questões válidas da sala são reunidas ao iniciar a atividade;
- o conjunto é embaralhado **uma única vez**;
- todos os jogadores recebem exatamente a **mesma sequência**.

A antiga etapa de votação das questões antes do início da atividade não faz parte desse fluxo. A sessão começa diretamente utilizando a sequência definida para a sala.

## Pré-visualização das questões

Ao cadastrar uma questão, ela aparece imediatamente em um bloco de pré-visualização no lobby.

Essa visualização é pessoal. No modo colaborativo, um participante não consegue consultar antecipadamente as questões cadastradas por outros jogadores. Isso preserva a surpresa da atividade até que a sessão seja iniciada.

## Editor e teclado matemático

Os campos utilizados em enunciados, alternativas e respostas possuem suporte a entrada matemática.

O editor permite trabalhar com elementos como:

- frações;
- potências;
- raízes;
- limites;
- operadores;
- símbolos gregos;
- relações matemáticas;
- expressões estruturadas.

O teclado matemático e o teclado padrão utilizam o mesmo estado de entrada para evitar perda de foco, sobrescrita de conteúdo ou conflitos entre os dois métodos de digitação.

## Atividades em PDF

O modo PDF permite utilizar uma atividade pronta como documento da sessão.

O criador pode:

1. selecionar um PDF de até 4 MB;
2. visualizar o documento no próprio lobby antes da atividade;
3. informar a quantidade de respostas esperadas;
4. configurar o tempo quando desejado;
5. salvar o conteúdo da sala;
6. iniciar a atividade.

Durante a sessão, o PDF é apresentado em um visualizador próprio do QLashh.

Depois que as respostas são concluídas, a área de avaliação não fica comprimida junto ao visualizador. As respostas são renderizadas em um **bloco independente abaixo da área principal**, utilizando toda a largura disponível da página para melhorar a leitura e a votação.

## Avaliação coletiva de respostas

Respostas discursivas e respostas de atividades em PDF podem passar por uma etapa de avaliação coletiva.

Cada participante pode avaliar as respostas dos demais como:

- **Correta**;
- **Incorreta**.

O participante não vota na própria resposta.

Quando a pontuação está habilitada, respostas discursivas podem utilizar o resultado da votação coletiva para determinar a pontuação correspondente.

## Configurações da sala

O criador controla as principais regras da sessão através das configurações.

Entre as opções disponíveis estão:

| Configuração | Função |
| --- | --- |
| Formato da atividade | Alterna entre Banco de questões e Atividade em PDF |
| Permitir estudantes adicionarem questões | Libera o cadastro colaborativo no modo Banco de questões |
| Canal de voz | Permite ou bloqueia comunicação por áudio |
| Convites da sala | Define quem pode copiar código e link |
| Permitir entrada | Permite novos jogadores durante a atividade; ativado por padrão |
| Tempo por questão | Define limite individual para questões do banco |
| Pontuação | Ativa o sistema de pontos |
| Tempo do PDF | Define limite de tempo quando utilizado no modo PDF |

A opção de cadastro colaborativo aparece somente quando a sala utiliza o modo **Banco de questões**.

## Canal de voz

O QLashh possui comunicação por voz diretamente dentro da sala.

Quando habilitado, os participantes podem utilizar o microfone sem precisar abrir outro aplicativo.

Entre os recursos estão:

- ativação e desativação do próprio microfone;
- indicação visual de quem está falando;
- mute individual de participantes;
- opção para deixar de ouvir todos os participantes;
- cancelamento de eco;
- supressão de ruído oferecida pelo navegador;
- controle automático de ganho quando suportado;
- restauração da sessão de áudio após reload quando possível.

O áudio utiliza **WebRTC** para a comunicação ponto a ponto. O Firebase Realtime Database é utilizado para a sinalização necessária às conexões; o áudio não é armazenado como gravação.

> Redes corporativas, NATs ou firewalls muito restritivos podem impedir algumas conexões WebRTC ponto a ponto.

## Sessões de estudo

A sala e a atividade atual são tratadas separadamente.

Concluir ou encerrar uma atividade **não apaga a sala**. O criador pode voltar ao lobby e preparar outra sessão, mantendo a mesma sala para os participantes.

É possível:

- reutilizar a sala;
- trocar o modo da atividade;
- cadastrar novas questões;
- substituir o PDF;
- alterar permissões;
- alterar tempo e pontuação;
- iniciar uma nova sessão.

O criador também pode encerrar a partida atual e devolver todos ao lobby sem excluir a sala.

## Persistência e presença

O QLashh diferencia recarregar a página de abandonar a sala.

Ao atualizar o navegador, o sistema tenta restaurar:

- identificação do participante;
- sala atual;
- etapa da atividade;
- progresso nas questões;
- respostas e rascunhos necessários;
- posição correspondente na sessão.

Quando um estudante utiliza **Sair da sala**, a saída é tratada como definitiva para aquela participação. O jogador deixa de ser considerado nas contagens de conclusão e espera da atividade.

## Permissões

| Ação | Criador | Participante |
| --- | :---: | :---: |
| Criar sala | Sim | Não |
| Alterar configurações | Sim | Não |
| Cadastrar questões | Sim | Conforme configuração |
| Visualizar previamente questões próprias | Sim | Sim |
| Visualizar previamente questões de outros | Não | Não |
| Enviar ou substituir PDF | Sim | Não |
| Iniciar atividade | Sim | Não |
| Encerrar atividade e voltar ao lobby | Sim | Não |
| Fechar definitivamente a sala | Sim | Não |
| Responder atividades | Sim | Sim |
| Avaliar respostas | Sim | Sim |
| Compartilhar código/link | Sim | Conforme configuração |
| Usar canal de voz | Conforme configuração | Conforme configuração |
| Sair voluntariamente da sala | — | Sim |

## Arquitetura

```mermaid
flowchart LR
    U[Jogadores] --> UI[Interface QLashh]
    UI --> AUTH[Firebase Authentication]
    UI <--> DB[Firebase Realtime Database]
    UI <--> RTC[WebRTC P2P]
    UI --> PDF[PDF.js]
    UI --> MATH[MathLive]
    RTC -. sinalização .-> DB
```

## Tecnologias utilizadas

- **HTML5** — estrutura das páginas.
- **CSS3** — layout, responsividade, identidade visual e animações.
- **JavaScript ES Modules** — lógica da aplicação.
- **Firebase Authentication** — autenticação Google.
- **Firebase Realtime Database** — salas, jogadores, presença, questões, respostas, votos, progresso e sinalização WebRTC.
- **Firebase Hosting** — hospedagem da aplicação.
- **Google AdSense** — infraestrutura de monetização preparada para páginas públicas elegíveis.
- **WebRTC** — comunicação de voz ponto a ponto.
- **Web Audio API** — suporte ao processamento de áudio e efeitos sonoros.
- **PDF.js** — renderização e navegação de documentos PDF.
- **MathLive** — edição e renderização de expressões matemáticas.

O projeto **não utiliza Firebase Storage**. O PDF da atividade é armazenado dentro dos dados da própria sala, respeitando o limite definido pela aplicação.

## Estrutura do projeto

```text
QLashh/
├── index.html
├── arena.html
├── 404.html
├── privacidade.html
├── termos.html
├── ads.txt
├── robots.txt
├── sitemap.xml
├── README.md
├── LICENSE
├── firebase.json
├── database.rules.json
├── .firebaserc
├── .gitignore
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
│   ├── style.css
│   ├── index.css
│   ├── arena.css
│   ├── 404.css
│   ├── privacidade.css
│   └── termos.css
└── js/
    ├── arena.js
    ├── firebase-config.js
    ├── firebase-service.js
    ├── room-service.js
    ├── voice-service.js
    ├── pdf-viewer.js
    └── utils.js
```

### Organização dos estilos

O CSS é dividido por responsabilidade para evitar que cada página carregue estilos que não utiliza:

- `css/style.css` contém somente a base compartilhada: variáveis, tipografia, fundo, botões, painéis, header, footer, foco, controles nativos e responsividade global;
- `css/index.css` contém apenas a landing page;
- `css/arena.css` contém apenas a Arena, lobby, atividade, PDF, voz, formulários e diálogos;
- `css/404.css` contém apenas a página de erro;
- `css/privacidade.css` e `css/termos.css` contêm os layouts das respectivas páginas institucionais.

As fontes **Inter** e **Baloo 2** são importadas uma única vez pelo `style.css`, sem links do Google Fonts repetidos no `<head>` de cada HTML.

## Google AdSense

O projeto está preparado para integração com o **Google AdSense** usando o Publisher ID já configurado no site.

- a página inicial contém a metatag de verificação `google-adsense-account`;
- `ads.txt` fica na raiz pública e autoriza diretamente a conta Google do projeto;
- `privacidade.html` descreve publicidade, cookies, identificadores e uso de dados por Google e terceiros;
- `robots.txt` e `sitemap.xml` facilitam o rastreamento das páginas públicas;
- a página inicial possui conteúdo institucional, recursos, explicação de funcionamento e perguntas frequentes;
- Arena e página 404 não são tratadas como inventário publicitário principal.

O arquivo `ads.txt` deve continuar acessível em:

```text
https://qlashh.web.app/ads.txt
```

A linha configurada é:

```text
google.com, pub-4578037304455366, DIRECT, f08c47fec0942fa0
```

Para publicidade em regiões onde consentimento é obrigatório, a configuração da **CMP** deve ser feita no próprio Google AdSense conforme as exigências aplicáveis. Ao adicionar blocos de anúncio, mantenha-os separados de botões, menus, alternativas, controles do PDF e demais elementos interativos para evitar cliques acidentais.

> A preparação técnica e de conteúdo melhora a conformidade e a capacidade de rastreamento, mas a aprovação do site continua sendo uma decisão do Google AdSense.

## Página 404

O arquivo `404.html` é utilizado pelo **Firebase Hosting** como página personalizada para rotas inexistentes.

Ele deve permanecer com exatamente esse nome na raiz pública do projeto:

```text
404.html
```

## Executando localmente

Como o projeto utiliza módulos JavaScript, não é recomendado abrir os arquivos diretamente pelo protocolo `file://`.

Na raiz do projeto, utilize um servidor HTTP local, por exemplo:

```bash
python -m http.server 8080
```

Depois abra:

```text
http://localhost:8080
```

Também é possível executar o projeto através das ferramentas locais do Firebase.

## Configurando o Firebase

Para utilizar o projeto em outra conta Firebase:

1. crie um projeto no Firebase;
2. habilite o provedor Google no **Firebase Authentication**;
3. crie um **Realtime Database**;
4. configure os dados do aplicativo Web em `js/firebase-config.js`;
5. configure o projeto correspondente no `.firebaserc`;
6. publique as regras do Realtime Database;
7. publique o Firebase Hosting.

As regras de segurança utilizadas pela aplicação estão em:

```text
database.rules.json
```

## Deploy

Com o Firebase CLI instalado e autenticado:

```bash
firebase deploy --only hosting,database
```

O projeto está disponível em:

**https://qlashh.web.app**

## Observações importantes

- A aplicação foi desenhada para salas pequenas, com até 10 participantes.
- O uso do microfone exige permissão do navegador e uma origem segura, normalmente HTTPS.
- PDFs devem respeitar o limite de 4 MB definido pela aplicação.
- As regras do Realtime Database fazem parte da segurança do projeto e devem ser publicadas junto com alterações que dependam delas.
- O Firebase Hosting serve automaticamente o `404.html` personalizado quando uma rota inexistente não corresponde a outro recurso configurado.
- `ads.txt`, `robots.txt`, `sitemap.xml`, `privacidade.html` e `termos.html` devem ser publicados junto com o site.
- A metatag do Google AdSense permanece na página inicial para verificação; anúncios não devem ser posicionados de forma que se confundam com controles da Arena.
- O comportamento de WebRTC pode variar conforme a rede utilizada pelos participantes.

## Identidade visual

A interface utiliza principalmente tons de azul para transmitir clareza e confiança, combinados com amarelo em ações, ícones e elementos de destaque.

A identidade do projeto também utiliza o mascote em formato de **Q**, associado à proposta de estudo, leitura e colaboração.

## Licença

Este projeto é distribuído sob a **Licença MIT**.

Consulte o arquivo [`LICENSE`](./LICENSE) para os termos completos.

---

<p align="center">
  <strong>QLashh</strong><br>
  Estude em equipe. Jogue para aprender.<br><br>
  <a href="https://qlashh.web.app">qlashh.web.app</a>
</p>
