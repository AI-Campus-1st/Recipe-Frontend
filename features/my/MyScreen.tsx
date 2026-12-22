"use client";

import { CalendarDays, ChevronRight, ClipboardList, LogOut, ShoppingBasket, User, type LucideIcon } from "lucide-react";
import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { ScreenHeader } from "@/components/ScreenHeader";
import { useToast } from "@/components/Toast";
import { useAuth, useLogout } from "@/features/auth/hooks";
import { useShoppingList } from "@/features/shopping/hooks";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { startOfWeek, todayISO } from "@/lib/date";
import { cn } from "@/lib/cn";
import { useMySummary } from "./hooks";

const rowClass = "flex min-h-14 w-full items-center gap-3 px-4 text-left text-body-lg text-ink";

function Stat({ label, value }: { label: string; value: number | undefined }) {
  return (
    <div className="flex flex-1 flex-col items-center gap-1 py-4">
      <dd className="text-heading-lg text-ink">{value ?? "–"}</dd>
      <dt className="text-body-md text-muted">{label}</dt>
    </div>
  );
}

function KitchenLink({ href, label, icon: Icon, badge }: { href: string; label: string; icon: LucideIcon; badge?: ReactNode }) {
  return (
    <li>
      <NextLink href={href} className={rowClass}>
        <Icon className="size-5 text-secondary" aria-hidden />
        <span className="flex-1">{label}</span>
        {badge}
        <ChevronRight className="size-5 text-muted" aria-hidden />
      </NextLink>
    </li>
  );
}

/** MY tab: account, summary numbers, 내 주방 entries (요리 기록·주간 식단·장보기) and logout behind a confirm sheet. */
export function MyScreen() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const summary = useMySummary();
  const shopping = useShoppingList(startOfWeek(todayISO()));
  const logout = useLogout({ onDone: () => router.replace("/") });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const needed = shopping.data?.neededCount ?? 0;
  const data = summary.data;

  const onLogout = () =>
    logout.mutate(undefined, {
      onError: () => toast.show({ type: "info", message: AUTH_MESSAGES.logoutFailed }),
    });

  return (
    <>
      <ScreenHeader title="MY" />
      <div className="page-x flex flex-col gap-6 pt-4">
        <section aria-label="프로필" className="flex items-center gap-4">
          <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-surface-soft text-secondary">
            <User className="size-8" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-heading-md text-ink">{user?.username}</p>
            {data && (
              <p className="text-body-md text-muted">
                레시피 {data.recipeCount} · 요리 {data.cookingLogCount}회
              </p>
            )}
          </div>
        </section>

        <section aria-label="내 활동 요약">
          {summary.isError ? (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline bg-surface px-4 py-3">
              <p className="text-body-md text-body">요약을 불러오지 못했어요.</p>
              <Button variant="secondary" size="sm" onClick={() => summary.refetch()} loading={summary.isFetching}>
                다시 시도
              </Button>
            </div>
          ) : (
            <dl className="flex divide-x divide-hairline rounded-lg border border-hairline bg-surface">
              <Stat label="등록" value={data?.recipeCount} />
              <Stat label="요리" value={data?.cookingLogCount} />
              <Stat label="받은 추천" value={data?.receivedLikeCount} />
            </dl>
          )}
        </section>

        <section aria-labelledby="my-kitchen">
          <h2 id="my-kitchen" className="mb-2 text-heading-sm text-ink">
            내 주방
          </h2>
          <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline bg-surface">
            <KitchenLink href="/recipes?view=logs" label="요리 기록" icon={ClipboardList} />
            <KitchenLink href="/weekly" label="주간 식단" icon={CalendarDays} />
            <KitchenLink
              href="/shopping"
              label="장보기"
              icon={ShoppingBasket}
              badge={
                needed > 0 && (
                  <span className="text-body-md font-medium text-muted">
                    <span className="sr-only">살 것 </span>
                    {needed}
                  </span>
                )
              }
            />
          </ul>
        </section>

        <section aria-labelledby="my-account">
          <h2 id="my-account" className="mb-2 text-heading-sm text-ink">
            계정
          </h2>
          <div className="rounded-lg border border-hairline bg-surface">
            <button type="button" aria-haspopup="dialog" onClick={() => setConfirmOpen(true)} className={cn(rowClass, "text-error")}>
              <LogOut className="size-5" aria-hidden />
              <span className="flex-1">로그아웃</span>
              <ChevronRight className="size-5 text-muted" aria-hidden />
            </button>
          </div>
        </section>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="로그아웃할까요?"
        description="이 기기에서 로그아웃돼요. 다시 로그인하면 기록은 그대로 볼 수 있어요."
        busy={logout.isPending}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={logout.isPending}>
              취소
            </Button>
            <Button variant="destructive" onClick={onLogout} loading={logout.isPending}>
              로그아웃
            </Button>
          </>
        }
      />
    </>
  );
}
