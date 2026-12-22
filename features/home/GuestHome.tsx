import { ChefHat } from "lucide-react";
import { InternalLink } from "@/components/Link";
import { ScreenHeader } from "@/components/ScreenHeader";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { authHref } from "@/services/auth";

/** Placeholder home for guests until the redesigned home (UI-003) lands. */
export function GuestHome() {
  return (
    <>
      <ScreenHeader title="레시피" />
      <div className="page-x flex flex-col items-center pt-20 text-center">
        <div className="mb-5 flex size-24 items-center justify-center rounded-full bg-primary-soft" aria-hidden>
          <ChefHat className="size-10 text-secondary" strokeWidth={1.75} />
        </div>
        <h2 className="text-heading-md text-ink">링크 하나로 만드는 나만의 레시피북</h2>
        <p className="mt-3 mb-7 text-body-md text-body">공개 레시피를 둘러보고, 로그인하면 내 레시피와 오늘의 식단을 관리할 수 있어요.</p>
        <div className="flex w-full flex-col gap-2.5">
          <InternalLink href={AUTH_ROUTES.explore} variant="primary" size="lg">
            레시피 둘러보기
          </InternalLink>
          <InternalLink href={authHref(AUTH_ROUTES.login, AUTH_ROUTES.home)} variant="secondary" size="lg">
            로그인
          </InternalLink>
        </div>
      </div>
    </>
  );
}
