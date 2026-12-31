# Colocar o Tá na Lista no ar

Escrito para o Railway. Serve também em outra hospedagem que rode Docker com **disco permanente** em `/data` e **uma única cópia** do serviço. Os nomes dos botões podem mudar um pouco.

As chaves e senhas vão direto nos sites. Nunca coloque no código nem em conversa.

## 1. Peça a conta de pagamento primeiro

É a parte que depende de análise de outra empresa. Escolha uma:

- **Sem CNPJ: Stripe.** Aceita pessoa física, com CPF e conta bancária no mesmo CPF. Recebe no **cartão**. O Pix costuma ser liberado só depois de uns 60 dias de uso. O dinheiro do cartão cai em cerca de 30 dias.
- **Com CNPJ ou MEI: AbacatePay.** Recebe no Pix. Os termos falam em até 3 dias úteis de análise.

Enquanto a conta é analisada, siga os passos 2 a 4. O site funciona sem o pagamento.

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
SELLER_NAME=SEU NOME COMPLETO
CONTACT_EMAIL=SEU-EMAIL-DE-CONTATO
TRUST_PROXY=x-real-ip
PRICE_CENTS=49000
SETUP_LISTS=20
SEASON_END=2027-03-31
```

Depois acrescente, uma a uma:

- `ADMIN_PASSWORD`: uma senha nova, com 16 caracteres ou mais, criada no seu gerenciador de senhas.
- `CONTACT_WHATSAPP` (opcional): o número que as papelarias usam para falar com você, com DDD. Ele fica **visível para qualquer pessoa** no site. Sem ele, o contato é só o e-mail.
- `ANTHROPIC_API_KEY` (opcional, é paga): liga a leitura de fotos. Crie em platform.claude.com e, antes, defina lá um **limite mensal de gasto**. Sem ela, o site não fala em fotos, e a família escolhe a turma ou cola a lista.

## 4. Conferir

1. Abra `/saude` no seu endereço. Deve aparecer `{"ok":true}`.
2. Entre em `/admin`, com o usuário `admin` e a sua senha.
3. Monte uma papelaria de teste e cadastre uma lista real pelo celular, por foto ou colando o texto copiado do papel. Confira itens e quantidades.
4. Mande o link da papelaria para você mesmo no WhatsApp. Deve aparecer a imagem do Tá na Lista.
5. No Railway, faça um **Redeploy** (reiniciar não basta, porque reaproveita a mesma máquina). A papelaria de teste precisa continuar lá.

## 5. Ligar o pagamento

### Com a Stripe

1. No painel da Stripe, em chaves de API, crie uma **chave restrita** só com permissão de escrita em **Checkout Sessions**. Se o painel recusar a cobrança por permissão, o registro do Railway mostra o código do erro. Salve em `STRIPE_SECRET_KEY`.
2. Em webhooks, crie o destino `https://SEU-ENDERECO/webhooks/stripe` para o evento `checkout.session.completed`. Salve o segredo dele, que começa com `whsec_`, em `STRIPE_WEBHOOK_SECRET`.
3. Primeiro use as chaves do **modo de teste** e o cartão de teste `4242 4242 4242 4242`. O plano deve ficar ativo sozinho.
4. Troque pelas chaves de verdade. São outras, inclusive a do webhook.

### Com a AbacatePay

1. Em produção, crie a chave e salve em `ABACATEPAY_API_KEY`.
2. Crie o webhook `https://SEU-ENDERECO/webhooks/abacatepay` para o evento `transparent.completed`. Salve o segredo dele em `ABACATEPAY_WEBHOOK_SECRET`.

### Nos dois casos

1. Faça um pagamento de verdade em uma conta de teste, veja o plano ficar ativo e devolva pelo painel. Para gastar pouco, mude `PRICE_CENTS` para `500` só durante o teste, e depois volte para `49000`.
2. Conecte o meio de pagamento ao ListaMRR com uma chave **só de leitura**, separada da chave do site.

Esse pagamento de teste aparece na sua receita. Na dúvida, avise a organização do concurso.

## Cópia de segurança

Os dados ficam em um arquivo só, dentro do volume. Baixe uma cópia em `/admin` toda semana. Ative também as cópias automáticas do volume, se o seu plano oferecer.
