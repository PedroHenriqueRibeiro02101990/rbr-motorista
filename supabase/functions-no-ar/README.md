# Edge Functions no ar sem código na `main` (cópia de segurança)

Cópia exata, baixada do Supabase (projeto `kwscmegsfbtvlnyxougt`) em 09/12/2026, das funções que estão publicadas mas não tinham código na `main`. Cada pasta tem os arquivos como estão no ar, incluindo a versão de `_shared/` que foi publicada junto, e um `VERSAO-NO-AR.txt`.

| Função | Situação |
|---|---|
| `baixar-documento-fiscal` | Só existia no Supabase |
| `consultar-protesto` | Só existia no Supabase |
| `calcular-cotacao-rota` | Código também nos branches `feat/repom-qa-2026-11-24` e `menu-lote-1` (não mergeados) |
| `repom-saldo` | Código também no branch `menu-lote-1` (não mergeado) |

`repom-sonda-temp` (temporária) não foi copiada: candidata a apagar.

**Esta pasta não é publicada.** Ela não fica em `supabase/functions/`, então nenhum deploy usa estes arquivos. O `_shared/` daqui é diferente do `_shared/` da `main` em vários arquivos (Repom): ao trazer uma destas funções para `supabase/functions/`, conferir as diferenças antes de publicar.
