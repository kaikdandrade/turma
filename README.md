# Qlashh — versão 16

Qlashh é uma gincana de estudos multiplayer feita com HTML, CSS, JavaScript, Firebase Authentication, Firebase Realtime Database e Firebase Hosting.

O projeto não usa Firebase Storage.

## Novidades da v16

### Canal de voz automático

Quando o criador permite áudio na sala, o Qlashh tenta conectar automaticamente todos os jogadores ao canal de voz e solicita a permissão de microfone do navegador. Não existe mais o bloco separado “Canal de voz ativo”.

Os controles ficam diretamente na lista **Jogadores na sala**:

- no próprio jogador, o ícone de microfone liga/desliga o próprio microfone;
- o microfone alterna visualmente entre parado, falando e mutado;
- no próprio jogador, o ícone de fone permite parar de ouvir todos e voltar a ouvir;
- nos demais jogadores, clicar no microfone muta/desmuta apenas aquele jogador para você;
- o destaque da caixa continua indicando quem está falando.

Se o navegador bloquear a permissão de microfone, o jogador continua na sala e pode tocar no próprio ícone de microfone para tentar novamente.

O áudio usa WebRTC entre os navegadores. O Realtime Database é usado apenas para sinalização e estado temporário da chamada. Não existe TURN pago nesta versão.

### Convites da sala

Foi adicionada uma configuração para definir se os demais integrantes podem compartilhar a sala:

- **Permitir convites**: jogadores podem copiar código e link;
- **Somente o criador**: somente o criador recebe essas ações.

No lobby, **Copiar código**, **Copiar link** e **Configurações** agora ficam em uma barra logo abaixo do cabeçalho da sala. A configuração continua disponível apenas para o criador.

### Contagem regressiva sincronizada

Ao iniciar a atividade, uma sobreposição de contagem **5, 4, 3, 2, 1, 0** é exibida em todos os jogadores usando o horário do servidor como referência.

Os efeitos sonoros da contagem foram refeitos com um som mais forte e característico, gerado pelo próprio navegador com Web Audio API.

### Visualizador de PDF

O visualizador personalizado com PDF.js foi refinado:

- documento com área maior;
- navegação anterior/próxima;
- campo para ir diretamente a uma página;
- indicador de progresso do documento;
- zoom;
- ajuste à largura;
- modo tela cheia;
- toolbar e área do papel redesenhadas para o visual do Qlashh.

As respostas continuam abaixo do PDF e aparecem uma por vez.

## Serviços Firebase utilizados

- Firebase Authentication
- Firebase Realtime Database
- Firebase Hosting

Não é utilizado Firebase Storage.

## Publicação

Como `database.rules.json` foi atualizado, publique Hosting e Database:

```bash
firebase deploy --only hosting,database
```
