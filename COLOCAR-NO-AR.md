# Colocar o Tá na Lista no ar

Escrito para o Railway. Serve também em outra hospedagem que rode Docker com **disco permanente** em `/data` e **uma única cópia** do serviço. Os nomes dos botões podem mudar um pouco.

As chaves e senhas vão direto nos sites. Nunca coloque no código nem em conversa.

## 1. Peça a conta de pagamento primeiro

É a parte que depende de análise de outra empresa.

1. Crie a conta em abacatepay.com e envie os documentos. Ela exige **CNPJ** e aceita MEI. Os termos falam em até 3 dias úteis de análise.
2. Enquanto isso, siga os passos 2 a 4. O site funciona sem o Pix.

## 2. Criar o serviço

1. Em railway.com, entre com o GitHub e assine o plano Hobby, a partir de US$ 5 por mês.
2. Crie um projeto a partir do repositório `ta-na-lista`. Ele encontra o `Dockerfile` sozinho.
3. Adicione um **volume** ao serviço, no caminho `/data`. Sem isso, os pedidos somem a cada atualização.
4. Em Settings, Networking, gere um domínio. Se ele pedir a porta, use `3000`.

## 3. Preencher as variáveis

Na aba Variables, cole este bloco e troque os textos em maiúsculas:

```text
PORT=3000
PUBLIC_URL=https://ENDERECO-QUE-O-RAILWAY-GEROU
SELLER_NAME=SEU NOME, CNPJ 00.000.000/0001-00
CONTACT_EMAIL=SEU-EMAIL-DE-CONTATO
TRUST_PROXY=x-real-ip
PRICE_CENTS=49000
SETUP_LISTS=20
SEASON_END=2027-03-31
```

Depois acrescente, uma a uma:

- `ADMIN_PASSWORD`: uma senha nova, com 16 caracteres ou mais, criada no seu gerenciador de senhas.
- `ANTHROPIC_API_KEY`: chave criada em platform.claude.com. Antes, defina lá um **limite mensal de gasto**.

## 4. Conferir

1. Abra `/saude` no seu endereço. Deve aparecer `{"ok":true}`.
2. Entre em `/admin`, com o usuário `admin` e a sua senha.
3. Monte uma papelaria de teste e mande a foto de uma lista real pelo celular. Confira itens e quantidades.
4. No Railway, reinicie o serviço. A papelaria de teste precisa continuar lá.

## 5. Ligar o Pix, quando a conta for aprovada

1. Na AbacatePay, em produção, crie a chave e salve em `ABACATEPAY_API_KEY`.
2. Crie o webhook `https://SEU-ENDERECO/webhooks/abacatepay` para o evento `transparent.completed`. Salve o segredo dele em `ABACATEPAY_WEBHOOK_SECRET`.
3. Pague um Pix de verdade em uma conta de teste, veja o plano ficar ativo e devolva pelo painel da AbacatePay. Para gastar pouco, mude `PRICE_CENTS` para `500` só durante o teste.
4. Volte `PRICE_CENTS` para `49000`.
5. Conecte a AbacatePay ao ListaMRR. Use a chave só de leitura das métricas, nunca a chave principal.

Esse Pix de teste aparece na sua receita. Faça a devolução e, na dúvida, avise a organização do concurso.

## Cópia de segurança

Os dados ficam em um arquivo só, dentro do volume. Ative as cópias automáticas do volume, se o seu plano oferecer.
