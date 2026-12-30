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

1. Em `/admin`, abra "Montar uma papelaria nova" e crie a conta com os dados dela.
2. Toque em "Montar a loja". Você entra na conta dela por um dia.
3. Em **Plano**, gere a cobrança para ela pagar na hora.
4. Em **Listas**, abra "Cadastrar uma lista", escreva a escola e a turma e mande a foto ou o PDF, ou digite os itens. Pode mandar a próxima enquanto a anterior é lida. Confira cada uma com a foto do lado. Se já tiver o texto, cole várias de uma vez neste formato:

```text
# Colégio Exemplo | 4º ano
2 cadernos universitários 96 folhas
1 tesoura sem ponta

# Colégio Exemplo | 5º ano
3 cadernos universitários 96 folhas
```

5. Em **Preços**, cole a planilha dela. Depois, em Listas, toque em "Preencher todos de uma vez". A tela mostra só o que falta e tem uma mensagem pronta para pedir os preços pelo WhatsApp. A resposta pode ser colada em Preços.
6. Em **Divulgar**, imprima o cartaz.
7. Volte ao `/admin`, crie o link de senha e envie para a papelaria. Quando ela cria a senha, o seu acesso termina.

A papelaria decide se liga a **resposta na hora**. Ela só vale para listas de escola com todos os preços e sem itens escritos pela família. As outras sempre passam por conferência.

## Dia a dia

- `/admin` mostra papelarias, pagamentos, pedidos e gasto de leitura.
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
