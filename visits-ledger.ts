/**
 * 방문 장부(상세 로그) 영구 보관 도우미
 *
 * 왜 필요한가
 * - Render 무료 플랜은 재배포·재시작 때 서버 파일이 저장소의 초기본으로 돌아갑니다.
 * - 그래서 최근 방문 상세 300건을 Firestore 문서(configs/visits_ojust_v1)에 이어 두고,
 *   서버가 시작할 때 로컬 파일(초기본)보다 외부 저장소 기록이 더 최신이면 합쳐서 복원합니다.
 * - 통계 집계(analytics_ojust_v1)와 달리 이 장부는 '건별 상세 로그'용이며, 합칠 때는
 *   같은 기록(id)을 중복 없이 하나만 남기고 최신순으로 정렬합니다.
 */

export const VISITS_LEDGER_REMOTE_LIMIT = 300;
export const VISITS_LEDGER_LOCAL_LIMIT = 5000;

export type VisitRecord = Record<string, any>;

export function visitTimeMs(visit: any): number {
  const t = Date.parse(String(visit?.timestamp || ""));
  return Number.isFinite(t) ? t : 0;
}

export function visitLedgerKey(visit: any): string {
  if (!visit || typeof visit !== "object") return "";
  if (visit.id) return `id:${String(visit.id)}`;
  return `raw:${String(visit.timestamp || "")}|${String(visit.ip || "")}|${String(visit.featureAccess || "")}`;
}

/** 위치 정보가 얼마나 채워졌는지 — 같은 기록이 양쪽에 있을 때 더 나은 쪽을 고르는 데 씁니다. */
export function visitGeoCompleteness(visit: any): number {
  let score = 0;
  const country = String(visit?.country || "").trim();
  if (country && country !== "Unknown" && country !== "API Node") score += 2;
  const region = String(visit?.regionName || "").trim();
  if (region && region !== "Unknown") score += 1;
  const city = String(visit?.city || "").trim();
  if (city && city !== "Unknown") score += 1;
  return score;
}

export function sortVisitsNewestFirst(visits: any[]): VisitRecord[] {
  return (Array.isArray(visits) ? visits : [])
    .filter((visit) => visit && typeof visit === "object")
    .slice()
    .sort((a, b) => visitTimeMs(b) - visitTimeMs(a));
}

/** 로컬(저장소 초기본 등)과 외부 저장소 기록을 id 기준으로 합칩니다. */
export function mergeVisitLedgers(
  localVisits: any[],
  remoteVisits: any[],
  limit = VISITS_LEDGER_LOCAL_LIMIT
): VisitRecord[] {
  const byKey = new Map<string, VisitRecord>();
  const put = (visit: any) => {
    const key = visitLedgerKey(visit);
    if (!key) return;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, visit);
      return;
    }
    const nextScore = visitGeoCompleteness(visit);
    const prevScore = visitGeoCompleteness(prev);
    if (nextScore > prevScore) {
      byKey.set(key, visit);
    } else if (nextScore === prevScore && visit.isInternal === true && prev.isInternal !== true) {
      byKey.set(key, { ...prev, isInternal: true });
    }
  };
  for (const visit of localVisits || []) put(visit);
  for (const visit of remoteVisits || []) put(visit);
  return sortVisitsNewestFirst(Array.from(byKey.values())).slice(0, limit);
}

/** 외부 저장소에 보낼 스냅샷(최근 300건, 최신순). */
export function buildVisitsLedgerSnapshot(visits: any[], savedAt?: string) {
  const recent = sortVisitsNewestFirst(visits).slice(0, VISITS_LEDGER_REMOTE_LIMIT);
  return {
    version: 1,
    savedAt: savedAt || new Date().toISOString(),
    count: recent.length,
    visits: recent
  };
}

/** 외부 저장소에서 읽은 스냅샷에서 방문 배열만 꺼냅니다(구버전 형식도 허용). */
export function extractRemoteVisits(payload: any): VisitRecord[] {
  if (Array.isArray(payload)) return payload.filter((v) => v && typeof v === "object");
  if (payload && Array.isArray(payload.visits)) {
    return payload.visits.filter((v: any) => v && typeof v === "object");
  }
  return [];
}
