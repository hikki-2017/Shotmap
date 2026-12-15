import { LinkButton } from '../shared/ui/Button';
import { Card, PageTitle } from '../shared/ui/Field';
import { ErrorBox, Loading } from '../shared/ui/states';
import { useSiteData } from '../shared/ui/useSiteData';

/** ホーム：一本の流れ（図面を登録 → 写真を追加 → 地点と向き → 探す → 報告書PDF）の入口 */
export function HomePage({ siteId, siteName }: { siteId: string; siteName: string }) {
  const data = useSiteData(siteId);

  if (data.status === 'loading') return <Loading />;
  if (data.status === 'error') return <ErrorBox error={data.error} onRetry={data.reload} />;

  const { plans, points, photos } = data.data;
  const unsorted = photos.filter((p) => p.shot_point_id === null).length;
  const planned = points.filter((p) => p.planned);
  const shotIds = new Set(photos.map((p) => p.shot_point_id));
  const notYet = planned.filter((p) => !shotIds.has(p.id)).length;

  const steps = [
    { no: 1, title: '図面を登録', text: `${plans.length}枚`, href: plans.length ? '#/plans' : '#/plans/new', done: plans.length > 0 },
    { no: 2, title: '写真を追加して、地点と向きを決める', text: `${photos.length - unsorted}枚（未分類 ${unsorted}枚）`, href: '#/capture', done: photos.length > 0 },
    { no: 3, title: '探す', text: notYet > 0 ? `まだ撮っていない予定地点：${notYet}か所` : '図面のピンや検索で探す', href: '#/browse', done: false },
    { no: 4, title: '報告書をPDFで出す', text: '並べ替え・メモの修正・PDF', href: '#/reports', done: false },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="写真を、図面上の撮影地点と向きにひもづけ、報告書（PDF）まで作ります。">{siteName}</PageTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        <LinkButton href="#/capture" variant="accent" className="min-h-16 text-base">
          写真を撮る
        </LinkButton>
        {unsorted > 0 ? (
          <LinkButton href="#/unsorted" className="min-h-16 text-base">
            未分類を振り分ける（{unsorted}枚）
          </LinkButton>
        ) : (
          <LinkButton href="#/browse" className="min-h-16 text-base">
            写真を探す
          </LinkButton>
        )}
      </div>
      <Card title="流れ">
        <ol className="flex flex-col gap-2">
          {steps.map((s) => (
            <li key={s.no}>
              <a href={s.href} className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 hover:border-ink">
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.done ? 'bg-green-700 text-white' : 'bg-paper text-ink'}`}>{s.no}</span>
                <span className="min-w-0">
                  <span className="block font-bold">{s.title}</span>
                  <span className="block text-xs text-muted">{s.text}</span>
                </span>
              </a>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
