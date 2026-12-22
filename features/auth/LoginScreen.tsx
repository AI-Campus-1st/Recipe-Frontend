"use client";

import { useState } from "react";
import { Button } from "@/components/Button";
import { InternalLink } from "@/components/Link";
import { TextInput } from "@/components/TextInput";
import { ApiError, errorMessage } from "@/lib/api/client";
import { AUTH_ROUTES } from "@/lib/auth/constants";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import { authHref, validateLogin, type AuthFieldErrors } from "@/services/auth";
import { AuthFormShell } from "./AuthFormShell";
import { useLogin } from "./hooks";
import { useRedirectWhenSignedIn } from "./useRedirectWhenSignedIn";

export function LoginScreen() {
  const { next, reason } = useRedirectWhenSignedIn();
  const login = useLogin();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const submit = () => {
    const errors = validateLogin(username, password);
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;
    login.mutate(
      { username, password },
      {
        onError: (error) =>
          setFormError(error instanceof ApiError && error.code === "invalid_credentials" ? AUTH_MESSAGES.invalidCredentials : errorMessage(error)),
      },
    );
  };

  return (
    <AuthFormShell
      title="로그인"
      description="아이디와 비밀번호로 로그인하세요."
      onSubmit={submit}
      error={formError}
      footer={
        <>
          계정이 없나요? <InternalLink href={authHref(AUTH_ROUTES.signup, next, reason)}>회원가입</InternalLink>
        </>
      }
    >
      <TextInput
        label="아이디"
        required
        autoComplete="username"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        error={fieldErrors.username}
      />
      <TextInput
        label="비밀번호"
        required
        type="password"
        revealable
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={fieldErrors.password}
      />
      <Button type="submit" size="lg" loading={login.isPending}>
        로그인
      </Button>
    </AuthFormShell>
  );
}
