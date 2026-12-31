# Sincronizar futebol

Sincroniza jogos e classificações da Primeira Liga (PPL) e da Champions League (CL),
da football-data.org para o Supabase (tabelas `matches` e `standings`),
de hora em hora via GitHub Actions.

## Como usar

1. Crie um repositório no GitHub (pode ser privado) e envie estes arquivos
   mantendo a estrutura de pastas:
   - `scripts/sync.mjs`
   - `.github/workflows/sync.yml`
2. No repositório, vá em **Settings → Secrets and variables → Actions** e crie
   estes três secrets:
   - `FOOTBALL_DATA_TOKEN` — seu token da football-data.org
   - `SUPABASE_URL` — `https://lvxoabjlrcfvvzrfgcbb.supabase.co`
   - `SUPABASE_SECRET_KEY` — a chave secret/service_role do Supabase
     (Settings → API Keys). Nunca coloque essa chave no código.
3. Vá na aba **Actions**, clique em **Sincronizar futebol** e depois em
   **Run workflow** para testar na hora.
4. No log da execução devem aparecer linhas como
   `PPL: 18 equipas na classificação` e `CL: 36 equipas na classificação`.
5. Depois disso, o agendamento roda sozinho de hora em hora (cron `0 * * * *`, em UTC).
   Desative o agendamento equivalente no n8n para não duplicar chamadas à API.
