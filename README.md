# 引き継ぎメモ（HHorner47/Shotmap の #12・#13）

このブランチは、チームのリポジトリ HHorner47/Shotmap に出すPRの材料です。チームのリポジトリには入れません。

| ブランチ（hikki-2017/Shotmap） | チームのリポジトリでのブランチ | Issue | PRの本文 |
|---|---|---|---|
| `handoff/12-foundation` | `feature/12-foundation` | #12 土台 | `PR_12.md` |
| `handoff/13-db-rls` | `feature/13-db-rls` | #13 DB・Storage・RLS | `PR_13.md` |

- どちらも HHorner47/Shotmap の `main`（912ba99）から作ってある。2つは別々にマージできる
- 着手コメントは #12・#13 に投稿済み
- `main` には書かない。PRを出すところまで。マージはレビューした人がする

## RLSの確認（rls-test/）

Docker なしで、Postgres に Supabase のまねを用意して確かめるSQL。

```sh
createdb shotmap_test
grep -v '^create role' rls-test/00_supabase_stub.sql | psql -d shotmap_test   # ロールがまだなければ grep なしで
psql -d shotmap_test -v ON_ERROR_STOP=1 -f supabase/migrations/20261216101500_init.sql
psql -d shotmap_test -f rls-test/10_rls_test.sql   # 最後に OK / NG の一覧が出る
```
