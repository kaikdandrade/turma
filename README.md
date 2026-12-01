<p align="center">
  <a href="https://turma-e100.web.app">
    <img src="./assets/turma-logo.png" alt="Turma" width="310">
  </a>
</p>

<h1 align="center">Turma</h1>

<p align="center">
  Uma plataforma de estudos multiplayer que transforma revisão, exercícios e atividades em uma experiência colaborativa e dinâmica.
</p>

<p align="center">
  <a href="https://turma-e100.web.app">
    <img src="https://img.shields.io/badge/Acessar-turma--e100.web.app-075BFF?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Acessar Turma">
  </a>
  <img src="https://img.shields.io/badge/jogadores-at%C3%A9%2010-F8C52C?style=for-the-badge" alt="Até 10 jogadores">
  <img src="https://img.shields.io/badge/licen%C3%A7a-MIT-22C55E?style=for-the-badge" alt="Licença MIT">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white" alt="HTML5">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/Heroicons-0B0449?style=flat-square" alt="Heroicons">
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=111" alt="JavaScript">
  <img src="https://img.shields.io/badge/Firebase-FFCA28?style=flat-square&logo=firebase&logoColor=111" alt="Firebase">
  <img src="https://img.shields.io/badge/Google%20AdSense-4285F4?style=flat-square&logo=googleadsense&logoColor=white" alt="Google AdSense">
  <img src="https://img.shields.io/badge/WebRTC-333333?style=flat-square&logo=webrtc&logoColor=white" alt="WebRTC">
  <img src="https://img.shields.io/badge/PDF.js-B30B00?style=flat-square&logo=adobeacrobatreader&logoColor=white" alt="PDF.js">
  <img src="https://img.shields.io/badge/MathLive-6C5CE7?style=flat-square" alt="MathLive">
</p>

<p align="center">
  <strong><a href="https://turma-e100.web.app">Abrir Turma</a></strong>
</p>

---

## Sobre o projeto

A **Turma** é uma plataforma web de estudo em grupo com dinâmica de gincana. Um usuário cria uma sala, configura a atividade e convida outros participantes para estudar em conjunto.

As atividades podem utilizar um **banco de questões** ou um **arquivo PDF**. A plataforma também possui pontuação, temporizadores, avaliação coletiva de respostas, canal de voz, persistência de sessão e recursos voltados para conteúdos matemáticos.

Tudo funciona diretamente no navegador, com uma interface pensada para desktop e dispositivos móveis.

## Principais recursos

- Salas multiplayer para **até 10 jogadores**.
- Criação de sala vinculada à autenticação Google.
- Entrada por apelido, código da sala ou link de convite.
- Qualquer participante pode compartilhar o código e o link.
- Turmas públicas ou privadas: nas privadas, só entra quem souber a senha (guardada apenas como hash SHA-256 e conferida pelas regras do Realtime Database).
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
- Editor de texto com fórmulas: texto comum pelo teclado do próprio dispositivo e fórmulas inline.
- Teclado matemático próprio, fixo na parte de baixo da tela, que funciona em computador, celular e tablet.
- Canal de voz integrado utilizando WebRTC.
- Lista de jogadores com pontuação e posição.
- Contagem regressiva antes do início das atividades.
- Persistência após recarregar a página.
- Saída voluntária de estudantes durante a sessão.
- Recalculo da espera quando participantes deixam a sala.
- Possibilidade de realizar várias sessões de estudo na mesma sala.
- Encerramento da atividade atual sem apagar a sala.
- Fechamento definitivo da sala pelo criador.
- Rotas inexistentes levam o usuário de volta à página inicial.

## Modos de atividade

A Turma possui dois formatos principais de atividade.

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

O texto comum é digitado com o teclado nativo do dispositivo (acentos, ditado e autocorreção funcionam normalmente). As fórmulas são blocos inline editados com o teclado matemático da Turma, que tem abas **Básico**, **Relações**, **Funções**, **Cálculo** e **Grego**.

- **∑ Fórmula** ou **Ctrl+M** insere uma fórmula na posição do cursor;
- **⌨ Teclado** deixa o teclado matemático aberto enquanto se escreve o texto;
- **Enter**, **Esc** ou as setas saem da fórmula e voltam ao texto;
- em celulares o teclado matemático fica posicionado acima do teclado nativo.

Os valores são salvos como texto com as fórmulas entre `$...$` (LaTeX). Um `$` digitado no texto é guardado como `\$`, então valores como "R$ 10" continuam funcionando. A implementação fica em `js/rich-editor.js`.

## Atividades em PDF

O modo PDF permite utilizar uma atividade pronta como documento da sessão.

O criador pode:

1. selecionar um PDF de até 4 MB;
2. visualizar o documento no próprio lobby antes da atividade;
3. informar a quantidade de respostas esperadas;
4. configurar o tempo quando desejado;
5. salvar o conteúdo da sala;
6. iniciar a atividade.

Durante a sessão, o PDF é apresentado em um visualizador próprio da Turma.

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
| Acesso à turma | Pública ou privada com senha |
| Permitir entrada | Permite novos jogadores durante a atividade; ativado por padrão |
| Tempo por questão | Define limite individual para questões do banco |
| Pontuação | Ativa o sistema de pontos |
| Tempo do PDF | Define limite de tempo quando utilizado no modo PDF |

A opção de cadastro colaborativo aparece somente quando a sala utiliza o modo **Banco de questões**.

## Canal de voz

A Turma possui comunicação por voz diretamente dentro da sala.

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

A Turma diferencia recarregar a página de abandonar a sala.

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
    U[Jogadores] --> UI[Interface da Turma]
    UI --> AUTH[Firebase Authentication]
    UI <--> DB[Firebase Realtime Database]
    UI <--> RTC[WebRTC P2P]
    UI --> PDF[PDF.js]
    UI --> MATH[MathLive]
    RTC -. sinalização .-> DB
```

## Tecnologias utilizadas

- **HTML5** — estrutura das páginas.
- **Tailwind CSS (CDN)** — layout, responsividade, identidade visual e animações.
- **Heroicons (CDN)** — ícones da interface.
- **JavaScript ES Modules** — lógica da aplicação.
- **Firebase Authentication** — autenticação Google.
- **Firebase Realtime Database** — salas, jogadores, presença, questões, respostas, votos, progresso e sinalização WebRTC.
- **Firebase Hosting** — hospedagem da aplicação.
- **Google AdSense** — infraestrutura de monetização preparada para páginas públicas elegíveis.
- **WebRTC** — comunicação de voz ponto a ponto.
- **Web Audio API** — processamento do áudio do canal de voz.
- **PDF.js** — renderização e navegação de documentos PDF.
- **MathLive** — edição e renderização de expressões matemáticas.

O projeto **não utiliza Firebase Storage**. O PDF da atividade é armazenado dentro dos dados da própria sala, respeitando o limite definido pela aplicação.

## Estrutura do projeto

```text
Turma/
├── index.html
├── arena.html
├── privacidade.html
├── termos.html
├── como-funciona.html
├── guias.html
├── guia-revisao-em-grupo.html
├── guia-questoes-multipla-escolha.html
├── guia-estudar-com-jogos.html
├── sobre.html
├── contato.html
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
│   ├── turma-logo.png
│   └── turma-mascot.png
├── css/
│   └── style.css
└── js/
    ├── arena.js
    ├── index.js
    ├── legal.js
    ├── icons.js
    ├── tailwind-config.js
    ├── firebase-config.js
    ├── firebase-service.js
    ├── room-service.js
    ├── voice-service.js
    ├── pdf-viewer.js
    ├── rich-editor.js
    └── utils.js
```

### Organização dos estilos

O visual é feito com **Tailwind CSS via CDN** (`https://cdn.tailwindcss.com`), sem etapa de build:

- `js/tailwind-config.js` define a identidade visual compartilhada: cores da logo (`navy`, `royal`, `cyan`, `sun`), fontes **Baloo 2** e **Inter**, sombras e animações. Ele é carregado logo após o script do Tailwind em todas as páginas;
- a página inicial, a Privacidade e os Termos usam classes utilitárias direto no HTML;
- a Arena usa classes de componente (`.btn`, `.panel`, `.player-row`…) definidas com `@apply` no bloco `<style type="text/tailwindcss">` do `arena.html`, porque boa parte do HTML é gerada pelo `arena.js`;
- `css/style.css` guarda só o que o Tailwind não cobre: máscara dos ícones, animação de revelar no scroll, fundo dos diálogos, partes internas do MathLive e espaço do teclado matemático.

Os ícones são **Heroicons** carregados do jsDelivr. No HTML: `<span data-hi="academic-cap" class="h-5 w-5"></span>`; no JavaScript: `icon("academic-cap")` de `js/icons.js`. O ícone herda a cor do texto.

### Identidade visual

| Cor | Hex | Uso |
| --- | --- | --- |
| Navy | `#0b0449` | textos, contornos e sombras "de jogo" |
| Royal | `#0d36ff` / `#0662ff` | ações secundárias, destaques |
| Ciano | `#2cf2f9` | brilhos e degradês |
| Amarelo/laranja | `#fdc80a` → `#ff9a1f` | botões principais e chamadas de atenção |

## Google AdSense

O projeto está preparado para integração com o **Google AdSense** usando o Publisher ID já configurado no site.

- a página inicial contém a metatag de verificação `google-adsense-account`;
- `ads.txt` fica na raiz pública e autoriza diretamente a conta Google do projeto;
- `privacidade.html` descreve publicidade, cookies, identificadores e uso de dados por Google e terceiros;
- `robots.txt` e `sitemap.xml` facilitam o rastreamento das páginas públicas;
- a página inicial possui conteúdo institucional, recursos, explicação de funcionamento e perguntas frequentes;
- A Arena não é tratada como inventário publicitário principal.

O arquivo `ads.txt` deve continuar acessível em:

```text
https://turma-e100.web.app/ads.txt
```

A linha configurada é:

```text
google.com, pub-4578037304455366, DIRECT, f08c47fec0942fa0
```

Para publicidade em regiões onde consentimento é obrigatório, a configuração da **CMP** deve ser feita no próprio Google AdSense conforme as exigências aplicáveis. Ao adicionar blocos de anúncio, mantenha-os separados de botões, menus, alternativas, controles do PDF e demais elementos interativos para evitar cliques acidentais.

> A preparação técnica e de conteúdo melhora a conformidade e a capacidade de rastreamento, mas a aprovação do site continua sendo uma decisão do Google AdSense.

## Rotas inexistentes

Não há página 404. O `firebase.json` possui um *rewrite* que serve o `index.html` para qualquer rota que não corresponda a um arquivo existente, e a página inicial corrige a URL para `/`.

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

**https://turma-e100.web.app**

## Observações importantes

- A aplicação foi desenhada para salas pequenas, com até 10 participantes.
- O uso do microfone exige permissão do navegador e uma origem segura, normalmente HTTPS.
- PDFs devem respeitar o limite de 4 MB definido pela aplicação.
- As regras do Realtime Database fazem parte da segurança do projeto e devem ser publicadas junto com alterações que dependam delas.
- Rotas inexistentes são redirecionadas para a página inicial pelo *rewrite* do `firebase.json`.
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
  <strong>Turma</strong><br>
  Estude em equipe. Jogue para aprender.<br><br>
  <a href="https://turma-e100.web.app">turma-e100.web.app</a>
</p>
