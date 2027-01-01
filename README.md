# Tá na Lista

A família faz o orçamento da lista escolar sozinha, e a papelaria só separa. As listas das escolas já vêm cadastradas, com os preços da loja. A família escolhe a escola, recebe o orçamento e confirma. Se a escola não estiver lá, manda a foto da lista.

## Ver funcionando

Precisa do Node 22.13 ou mais novo.

```bash
npm install
```

```bash
npm run demo
```

A demonstração usa leitura e Pix de mentira e não guarda nada. O endereço e as senhas aparecem no terminal.

## Colocar no ar

O passo a passo está em [COLOCAR-NO-AR.md](COLOCAR-NO-AR.md).

## Escolher o modelo que lê as fotos

O modelo define boa parte do seu custo. Compare com umas dez listas reais, incluindo escritas à mão:

```bash
npm run testar-foto -- lista1.jpg lista2.jpg
```

Repita com outro `AI_MODEL`, por exemplo `claude-haiku-5-5`, que custa bem menos. Confira itens e quantidades antes de decidir. O `/admin` mostra os tokens gastos por papelaria.

O `claude-opus-5-6` exige que a Anthropic guarde os dados por 30 dias. Se um modelo recusar a leitura por engano, a API tenta outro sozinha, exceto no Haiku.

## Montar a loja de uma papelaria

O preço (`PRICE_CENTS`) inclui o cadastro de até `SETUP_LISTS` listas, feito por você.

1. Em `/admin`, abra "Montar uma papelaria nova". Bastam o nome e o WhatsApp: sem e-mail, a papelaria escreve o dela no fim.
2. A página da loja mostra as etapas e o que falta. Cada botão entra na conta dela, por um dia, já na tela certa. A faixa amarela leva de volta à montagem.
3. Se alguma escola já está em **Listas guardadas**, marque em "Trazer listas guardadas". Vão só os itens, sem preço, e só as turmas que a loja ainda não tem.
4. Para as outras, em **Listas**, abra "Cadastrar uma lista", escreva a escola e a turma e mande a foto ou o PDF, ou digite os itens. Pode mandar a próxima enquanto a anterior é lida. Confira cada uma com a foto do lado. Se já tiver o texto, cole várias de uma vez neste formato:

```text
# Colégio Exemplo | 4º ano
2 cadernos universitários 96 folhas
1 tesoura sem ponta

# Colégio Exemplo | 5º ano
3 cadernos universitários 96 folhas
```

5. Em **Preços**, cole a planilha dela. Depois, em Listas, toque em "Preencher todos de uma vez". A tela mostra só o que falta e tem uma mensagem pronta para pedir os preços pelo WhatsApp. A resposta pode ser colada em Preços.
6. Em **Divulgar**, imprima o cartaz.
7. Volte à montagem e gere a cobrança. Se ela pagou por fora, use "Liberar o plano": não entra no total recebido pelo site.
8. Crie o link de entrega e envie pelo WhatsApp. Vale por 3 dias. Quando a papelaria cria a senha, o seu acesso termina.

Quem criou a conta sozinho também pode pedir o cadastro, pelo painel. A loja aparece em **Pediram o cadastro**, e os passos são os mesmos, sem o link de entrega: ela já tem senha. Ao terminar, toque em "Encerrar o acesso". A papelaria também pode encerrar quando quiser, em Loja.

Toda lista cadastrada durante uma montagem fica em **Listas guardadas**, com a última versão salva. O que a papelaria muda depois da entrega é só dela. Também dá para colar listas ali antes das visitas.

A papelaria decide se liga a **resposta na hora**. Ela só vale para listas de escola com todos os preços e sem itens escritos pela família. As outras sempre passam por conferência.

## Atender no balcão

Em **Pedidos**, "Atender no balcão" faz o orçamento de quem chegou com a lista no papel. A equipe escolhe a turma ou digita os itens, risca o que o cliente já tem e vê as duas opções na hora, se todos os itens tiverem preço. Dali, fecha o pedido ou imprime o orçamento, com um QR Code para o cliente confirmar de casa. Nome e WhatsApp são opcionais. Cada orçamento desses também conta no teste grátis.

Um orçamento mandado pela página também pode ser fechado pela loja, em "Confirmar pelo cliente".

## Quando o pedido muda

Depois da confirmação, "Ajustar o pedido" tira o que acabou, muda quantidade ou opção e inclui itens que tenham preço na tabela. O total é refeito, a família vê o que saiu e a mensagem para avisar fica pronta. O que aumentou volta para a separação.

A loja e a família podem cancelar até a entrega. O cancelado não entra na soma, e a loja vê o que devolver à prateleira. Entregue, cancelado e pronto têm um botão para desfazer.

## Orçamento que não foi confirmado

Um orçamento vale 5 dias. Em **Pedidos**, cada um mostra quando vence e se ainda falta avisar a família. A tela do pedido traz um lembrete pronto, e anota quando alguém da equipe abriu a conversa no WhatsApp. O envio é da pessoa: o serviço só sabe que a conversa foi aberta.

Depois de vencido, a loja renova com os preços de hoje em um toque. A família também pode pedir pela página: se a resposta na hora estiver ligada e a lista tiver todos os preços, ela recebe na mesma hora. Renovar não gasta orçamento do teste.

## Dia a dia

- `/admin` mostra o que está em montagem, as lojas entregues, o total recebido e, em cada loja, os pedidos e o gasto de leitura.
- Se alguém esquecer a senha, crie o link em `/admin` e envie **só para o e-mail da conta**.
- Os dados ficam em um arquivo só, no volume `/data`. Baixe uma cópia em `/admin` toda semana e antes de atualizar. Ela tem dados de famílias e lojas: guarde em lugar seguro e apague as antigas.
- Para devolver um pagamento, use o painel da Stripe ou da AbacatePay.

## Limites

- O WhatsApp não é automático: o serviço prepara a mensagem e a pessoa envia.
- A família paga na loja. O serviço não recebe esse dinheiro nem controla estoque.
- O aviso de uso coletivo é uma orientação geral, não um parecer jurídico.
- A privacidade e os termos são um ponto de partida. Peça a revisão de um advogado quando puder.

## Testes

```bash
npm test
```

O teste de telas usa o Chromium do Playwright. Como root, rode com `CHROMIUM_SANDBOX=0`.
