# Qlash

Projeto web de gincana de estudos multiplayer feito com **HTML + CSS + JavaScript + Firebase Authentication + Firebase Realtime Database**.

## Estrutura desta versão

- `index.html`: apresentação do projeto e da proposta.
- `arena.html`: local onde a criação e a partida acontecem.
- `assets/qlash-logo.png`: logo principal enviada pelo usuário.
- `assets/qlash-mascot.png`: mascote/fav icon enviado pelo usuário.

## Mudanças pedidas e aplicadas

- Nome do projeto padronizado para **Qlash**.
- Layout refeito nas cores da marca: azul, ciano e amarelo.
- Logo principal integrada ao site.
- Mascote integrado como favicon e imagem auxiliar.
- Página inicial separada da arena.
- Criação da sala agora pede **nome da sala** e **apelido**.
- Configurações da sala foram movidas para dentro da própria sala.
- A lista **Jogadores na sala** também reflete a ordem por pontuação, sem um ranking separado.
- O dono da sala não precisa permanecer no topo da lista.

## Fluxo principal

### Criar sala
- Requer login com Google.
- Pede apenas:
  - nome da sala;
  - apelido.

### Entrar na sala
- Pede apenas:
  - código da sala;
  - apelido.
- O login com Google continua opcional para entrar.

### Dentro da sala
O dono pode configurar, ainda no lobby:
- máximo de jogadores;
- tempo para criação de questões;
- tempo para resposta por questão;
- permitir apenas múltipla escolha, apenas discursiva ou ambas;
- ligar ou desligar pontuação.

## Configurar Firebase

1. Crie um projeto no Firebase.
2. Adicione um app Web.
3. Copie as credenciais para `js/firebase-config.js`.
4. Ative **Google** em Authentication.
5. Crie um Realtime Database e publique as regras de `database.rules.json`.
6. Hospede os arquivos no Firebase Hosting ou em outro servidor estático.

## Observação

Como a aplicação é front-end com Firebase, este projeto é adequado para uso acadêmico, estudo em grupo e gincanas colaborativas. Não é um ambiente antifraude para competições com premiação financeira.
