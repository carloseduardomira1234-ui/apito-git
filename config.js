// Configuração do Supabase.
//
// 1. Abra o Supabase → Settings → API Keys.
// 2. Copie a chave "anon" (ou "publishable", nas contas novas).
// 3. Cole abaixo, substituindo COLE_SUA_CHAVE_ANON_AQUI.
//
// Essa chave é pública por design: ela só permite leitura das tabelas
// matches e standings, porque o RLS está ativado com policy de select
// para o papel anon. NUNCA coloque aqui a chave secret/service_role.
window.APITO_CONFIG = {
  SUPABASE_URL: "https://lvxoabjlrcfvvzrfgcbb.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_BKdxdFEy_tSwmYcJ8sTJog_NstbPbwg",
};
