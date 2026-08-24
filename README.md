# Qlashh

Qlashh é uma gincana de estudos multiplayer para criar salas, responder atividades, conversar por áudio e estudar em grupo.

## Recursos principais

- Salas de até 10 jogadores.
- Banco de questões ou atividade em PDF.
- Questões de múltipla escolha e discursivas.
- Respostas matemáticas com editor próprio.
- Canal de voz integrado.
- Pontuação opcional.
- Persistência da sala e do progresso após recarregar a página.
- Encerramento explícito da sala pelo criador.
- PDFs de até 4 MB armazenados no Banco de dados da sala.

## Estrutura

- `index.html`: apresentação do Qlashh.
- `arena.html`: criação, entrada e execução das atividades.
- `css/`: estilos.
- `js/`: lógica da Arena, áudio, PDF e comunicação da sala.
- `assets/`: imagens e ícones do projeto.

## Observação

Os textos apresentados aos jogadores usam termos amigáveis. Detalhes técnicos de implementação ficam restritos ao código do projeto.

## Revisão v19

- O aviso ao fechar a sala foi simplificado.
- O cartão de código recebido por convite foi reorganizado para telas pequenas.
- O canal de voz reforça a supressão de ruído, cancelamento de eco e ganho automático quando o navegador oferece esses recursos.
- O cadastro de enunciados e alternativas do banco de questões agora usa o teclado matemático.
- O botão **Fechar sala** foi removido do lobby e passou para o final das configurações da sala.
- O botão **Sair da sala** dos participantes continua no final do lobby.
## Revisão v20

- Persistência de participação reforçada para reload, inclusive quando o navegador precisa ser recarregado após liberar o microfone.
- Nova opção para permitir ou bloquear novos jogadores depois que a atividade já começou.
- Supressão de ruído reforçada com os recursos nativos do navegador e um filtro base de voz quando Web Audio estiver disponível.
- Bloco de convite corrigido para telas pequenas.
- `index.html` recebeu uma revisão exclusiva de responsividade para celulares, sem alterar o layout de desktop.

