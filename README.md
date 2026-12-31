# Apito – Futebol

Site estático (sem build, sem frameworks) com o painel de jogos e
classificações da Primeira Liga e da Champions League. Lê os dados direto
do Supabase no navegador, das tabelas `matches` e `standings`, que são
sincronizadas de hora em hora pelo GitHub Actions (repositório `apito-git`).

## 1. Colar a chave do Supabase

1. Abra o [Supabase](https://supabase.com/dashboard) → projeto
   `lvxoabjlrcfvvzrfgcbb` → **Settings → API Keys**.
2. Copie a chave **anon** (ou **publishable**, nas contas novas).
3. Abra o ficheiro `config.js` deste site e substitua
   `COLE_SUA_CHAVE_ANON_AQUI` pela chave copiada.

Essa chave é pública por design: com o RLS ativado e a policy de leitura
para o papel `anon`, ela só permite **ler** as tabelas `matches` e
`standings`. Nunca coloque no site a chave **secret/service_role** — essa
fica só nos secrets do GitHub Actions.

## 2. Subir para um repositório GitHub

Crie um repositório novo (ex.: `apito-site`) e envie estes ficheiros para a
raiz dele:

- `index.html`
- `styles.css`
- `app.js`
- `config.js` (já com a chave colada)
- `README.md`

Pelo site do GitHub: **Add file → Upload files**, arraste os ficheiros e
clique em **Commit changes**.

## 3. Publicar na Vercel substituindo o site atual (mantendo o domínio)

O site atual (https://apito-five.vercel.app) está ligado a outro
repositório. Há três caminhos; o primeiro é o mais simples e mantém o
projeto, o domínio e o histórico de deploys:

### Opção A — Trocar o repositório do projeto existente (recomendado)

1. Na [Vercel](https://vercel.com/dashboard), abra o projeto atual do Apito.
2. Vá em **Settings → Git**.
3. Em **Connected Git Repository**, clique em **Disconnect** e confirme.
4. Clique em **Connect Git Repository** e escolha o repositório novo
   (`apito-site`).
5. Ainda em **Settings → Build and Deployment** (ou **General**), confirme:
   - **Framework Preset:** Other
   - **Build Command:** vazio (desative o override se estiver preenchido)
   - **Output Directory:** vazio / raiz do repositório
   - **Root Directory:** `./`
6. Vá em **Deployments**, abra o menu **…** do último deploy (ou faça um
   commit qualquer no repositório novo) e clique em **Redeploy** para
   publicar a versão nova.

O domínio continua o mesmo, porque o projeto da Vercel não muda — só passa
a ler o código do repositório novo.

### Opção B — Substituir os ficheiros no repositório atual

Se preferir manter o repositório que já está ligado à Vercel, apague o
conteúdo antigo dele e coloque estes ficheiros na raiz. O próximo commit
dispara o deploy automaticamente e o domínio não muda. (Atenção às
configurações de build do projeto: se ele estava configurado para um
framework, ajuste para **Other**, sem build command, como na Opção A.)

### Opção C — Projeto novo e mover o domínio

1. Na Vercel, **Add New → Project** e importe o repositório `apito-site`.
2. Framework Preset **Other**, sem build command, output na raiz. **Deploy**.
3. Confira se o site novo abre no endereço `*.vercel.app` gerado.
4. No projeto antigo, **Settings → Domains**, remova o domínio.
5. No projeto novo, **Settings → Domains**, adicione o mesmo domínio.

## 4. Testar localmente (opcional)

Na pasta do site:

```bash
python3 -m http.server 8000
```

Abra http://localhost:8000 — com a chave colada no `config.js`, os jogos e
a classificação carregam direto do Supabase.

## Notas

- Horários mostrados no fuso de Lisboa (Europe/Lisbon).
- A página relê os dados a cada 5 minutos e tem botão **Atualizar**.
- Jogos com data mas sem hora definida aparecem como "hora por definir".
- A forma recente (V/E/D) da classificação é calculada dos últimos jogos
  terminados registados na tabela `matches`.
