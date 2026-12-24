# English Sessions

App pessoal de conversação em inglês para iPhone e iPad, instalado pela Tela de Início (PWA), sem App Store.

## Como funciona
- **App** (GitHub Pages): HTML/JS estático. Dados no aparelho.
- **Proxy** (Cloudflare Worker, `worker/`): único lugar com a chave da API. Recusa qualquer site que não seja o seu e qualquer pedido sem o código de acesso.
- **Opcional, com KV no Worker:** backup automático na nuvem e teto diário de uso.

## Estrutura
```
src/            código do app, um arquivo por área (ordem pelo número do nome)
app.js          gerado por `npm run build` a partir de src/ (não edite à mão)
claude-shim.js  troca os recursos do Claude (IA, voz, ditado) pelos do navegador + proxy
worker/         proxy da API (Cloudflare Worker)
tests/          testes automáticos (jsdom); rodam no GitHub a cada envio
artifact/       página usada na versão artifact do Claude
```
Para mudar o app: edite `src/`, rode `npm run build` e `npm run check`. O CI falha se `app.js` não for regenerado.

## Instalação (uma vez)

1. **Chave da API (Anthropic Console):** crie uma chave e defina um **limite mensal de gasto**.
2. **GitHub Pages:** repositório público (exigência do plano grátis; só o código fica visível, nunca dados ou chave). *Settings > Pages*: branch `main`, pasta `/ (root)`. O site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.
3. **Worker (Cloudflare, grátis):** *Workers & Pages > Create > Worker* > *Edit code*, cole `worker/worker.js` > *Deploy*. Em *Settings*:
   - Secret `ANTHROPIC_API_KEY`: a chave.
   - Secret `APP_TOKEN`: um código longo que você inventa (30+ caracteres).
   - Text `ALLOWED_ORIGIN`: `https://SEU-USUARIO.github.io` (sem barra e sem o nome do repo).
   - Opcional, Text `DAILY_LIMIT` (padrão 200 chamadas/dia) e `WEB_DAILY_LIMIT` (padrão 8 buscas/dia).
4. **Recomendado, KV:** *Storage > KV > Create* (nome livre). No Worker, *Settings > Bindings > Add > KV namespace*, nome da variável `EF_KV`. Isso liga o teto diário e o backup na nuvem.
5. **Ligar app e proxy:** em `config.js`, troque `https://REPLACE-ME.workers.dev` pelo endereço do Worker.
6. **Instalar:** Safari > Compartilhar > *Adicionar à Tela de Início*. Abra **pelo ícone** (Safari e app instalado têm armazenamentos separados) e digite o `APP_TOKEN` na primeira sessão.
7. **Trazer os dados do artifact:** no artifact, *You > Backup > Export backup*; no app, cole e toque *Restore from backup*.

## Custo
- Cada turno manda a parte fixa do prompt (cerca de 1.750 tokens) com cache: dentro de 5 minutos ela custa cerca de 10% do preço normal. A parte variável é pequena.
- Resposta sempre em JSON validado pela própria API (sem respostas quebradas).
- Busca web: US$ 10 por 1.000 buscas, no máximo uma por sessão.
- Valores exatos: acompanhe no Console da Anthropic.

## Segurança e privacidade
- A chave só existe no Worker. Se o `APP_TOKEN` vazar, troque-o no Cloudflare e digite o novo no app.
- O backup na nuvem fica no **seu** KV da Cloudflare, sem criptografia própria. Se não quiser isso, não crie o KV: o backup volta a ser manual.
- Conversas e perfil são enviados à API da Anthropic para gerar as respostas.

## Vários aparelhos
- Com o KV ligado, o histórico acompanha você: ao abrir, o app puxa a nuvem e mescla item por item (sessões, fatos, pessoas, histórias, prática, marcos); ao fim da sessão, envia de volta. Exclusões também viajam.
- Aparelho novo: na primeira abertura o app pede o `APP_TOKEN` e já começa com seu histórico.
- Ajustes (tema, voz, velocidade) são por aparelho, copiados só na primeira instalação.
- Pensado para um aparelho de cada vez. Usando dois ao mesmo tempo, o último a sincronizar prevalece nos contadores.

## Próximos passos
- **Criptografar o backup no aparelho** (mapeado, não feito): hoje o backup fica legível no KV para quem tiver o `APP_TOKEN`. A ideia é cifrar com uma senha que só você sabe (AES-GCM, chave derivada por PBKDF2), digitada uma vez por aparelho. Se o token vazar, o perfil continua ilegível. Custo: se esquecer a senha, o backup da nuvem não pode ser recuperado.

## Limites conhecidos
- **Microfone:** reconhecimento de voz do Safari; se falhar no modo app, use a tecla de microfone do teclado.
- **Voz da tutora:** vozes do iOS. Baixe uma voz "Enhanced" em inglês em *Ajustes > Acessibilidade > Conteúdo Falado > Vozes*.
- **Notificação diária:** ainda não incluída.
