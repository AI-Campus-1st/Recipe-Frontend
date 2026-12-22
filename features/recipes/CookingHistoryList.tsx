"use client";

import { Button } from "@/components/Button";
import { InternalLink } from "@/components/Link";
import { EmptyState, ErrorState, LoadingState } from "@/components/States";
import { errorMessage } from "@/lib/api/client";
import { CookingLogItem } from "@/features/recipe-view/CookingLogItem";
import { useMyCookingLogs } from "./hooks";

/** 요리 기록 segment of 내 레시피: the viewer's own logs, newest first, loaded page by page. */
export function CookingHistoryList() {
  const logs = useMyCookingLogs();
  if (logs.isPending) return <LoadingState label="요리 기록을 불러오는 중" />;
  if (logs.isError) return <ErrorState message={errorMessage(logs.error)} onRetry={() => logs.refetch()} retrying={logs.isFetching} />;
  if (logs.data.length === 0) {
    return (
      <EmptyState
        title="아직 요리 기록이 없어요"
        description="레시피를 보고 요리했다면 '요리 완료'로 기록을 남겨 보세요."
        action={
          <InternalLink href="/explore" variant="primary">
            첫 요리 기록 남기기
          </InternalLink>
        }
      />
    );
  }
  return (
    <>
      <ul aria-label="요리 기록" className="flex flex-col gap-3">
        {logs.data.map((log) => (
          <CookingLogItem key={log.id} log={log} recipe={log.recipe} />
        ))}
      </ul>
      {logs.hasNextPage && (
        <div className="mt-4 flex">
          <Button variant="secondary" className="flex-1" onClick={() => logs.fetchNextPage()} loading={logs.isFetchingNextPage}>
            더 보기
          </Button>
        </div>
      )}
    </>
  );
}
