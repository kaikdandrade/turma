# Qlashh — versão 17

Qlashh é uma gincana de estudos multiplayer feita com HTML, CSS, JavaScript, Firebase Authentication, Firebase Realtime Database e Firebase Hosting.

O projeto não usa Firebase Storage.

## Novidades da v17

### Persistência de sala e atividade

- Recarregar a página não remove mais o integrante da sala.
- O Realtime Database mantém a inscrição em `members`, enquanto `players` representa somente quem está conectado naquele momento.
- Ao recarregar, o Qlashh restaura a sala usando o código da URL e a identidade salva no navegador.
- O progresso das questões continua no ponto salvo no Firebase.
- Rascunhos da questão atual e respostas ainda não enviadas do PDF são preservados no `localStorage` do navegador.
- A sala deixa de ser apagada apenas porque todos perderam a conexão temporariamente.

Para realmente sair, o estudante deve usar **Sair da sala**. O criador possui **Fechar sala**.

### Fechar sala

O criador pode encerrar a sala explicitamente. O Qlashh:

1. envia o estado de encerramento para os participantes;
2. mostra um aviso de que a sala foi fechada;
3. remove jogadores e integrantes;
4. exclui dados da sala, pontuação, PDF, respostas privadas e sinalização do canal de voz.

### Microfone

Se o dispositivo não possuir microfone, a mensagem mostrada é somente:

`Nenhum microfone foi encontrado neste dispositivo.`

### Editor de respostas

Os botões de atalhos matemáticos abaixo do campo foram removidos. O editor continua usando o teclado matemático do MathLive.

- Espaço funciona dentro das linhas do editor.
- `Shift + Enter` cria uma nova linha com outro campo matemático integrado.
- O Enter do teclado virtual também pode criar uma nova linha.
- Cada linha continua aceitando fórmulas, frações, raízes e demais recursos do MathLive.

### PDF

O estado **Abrindo PDF...** ficou compacto. O visualizador só passa a ocupar a área grande depois que a primeira página estiver renderizada.

## Serviços Firebase utilizados

- Firebase Authentication
- Firebase Realtime Database
- Firebase Hosting

Não é utilizado Firebase Storage.

## Publicação

As regras do Realtime Database foram atualizadas. Publique com:

```bash
firebase deploy --only hosting,database
```
