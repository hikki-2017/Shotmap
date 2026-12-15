import { calibrationFromColumns } from '../../shared/geometry';
import { LinkButton } from '../../shared/ui/Button';
import { PageTitle } from '../../shared/ui/Field';
import { Empty, ErrorBox, Loading } from '../../shared/ui/states';
import { StoredImage } from '../../shared/ui/StoredImage';
import { countByPoint } from '../../shared/ui/planHelpers';
import { useSiteData } from '../../shared/ui/useSiteData';

export function PlansPage({ siteId }: { siteId: string }) {
  const data = useSiteData(siteId);

  return (
    <div>
      <PageTitle sub="紙の図面をスマホで撮って登録します。地点の名前とピンが主役で、座標は目安です。">図面</PageTitle>
      <div className="mb-4">
        <LinkButton variant="primary" href="#/plans/new">
          ＋ 図面を登録
        </LinkButton>
      </div>
      {data.status === 'loading' && <Loading />}
      {data.status === 'error' && <ErrorBox error={data.error} onRetry={data.reload} />}
      {data.status === 'ready' &&
        (data.data.plans.length === 0 ? (
          <Empty title="図面がまだありません">「図面を登録」から、紙の図面の写真を登録してください。</Empty>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {data.data.plans.map((plan) => {
              const points = data.data.points.filter((p) => p.plan_id === plan.id);
              const ids = new Set(points.map((p) => p.id));
              const counts = countByPoint(data.data.photos.filter((ph) => ph.shot_point_id !== null && ids.has(ph.shot_point_id)));
              const photoCount = [...counts.values()].reduce((a, b) => a + b, 0);
              let calibrated = false;
              try {
                calibrated = calibrationFromColumns(plan) !== null;
              } catch {
                calibrated = false;
              }
              return (
                <li key={plan.id}>
                  <a href={`#/plans/${plan.id}`} className="flex gap-3 rounded-2xl border border-line bg-white p-3 hover:border-ink">
                    <StoredImage bucket="plans" path={plan.image_path} alt="" className="h-24 w-24 shrink-0 rounded-lg border border-line object-cover" />
                    <div className="min-w-0">
                      <p className="truncate font-bold">{plan.name}</p>
                      <p className="text-sm text-muted">{plan.floor}</p>
                      <p className="mt-1 text-xs text-muted">
                        予定地点 {points.filter((p) => p.planned).length} ・ 写真 {photoCount}枚
                      </p>
                      <p className="text-xs text-muted">{calibrated ? '基準点：設定済み' : '基準点：未設定（なくても使えます）'}</p>
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        ))}
    </div>
  );
}
