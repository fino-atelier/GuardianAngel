"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";

type ProviderId = "google" | "kakao" | "naver" | "apple" | "github";
type SocialProvider = { id: ProviderId; name: string; mark: string; className: string };

const socialProviders: SocialProvider[] = [
  { id: "google", name: "Google", mark: "G", className: "social-google" },
  { id: "kakao", name: "카카오", mark: "K", className: "social-kakao" },
  { id: "naver", name: "네이버", mark: "N", className: "social-naver" },
  { id: "apple", name: "Apple", mark: "A", className: "social-apple" },
  { id: "github", name: "GitHub", mark: "GH", className: "social-github" },
];

const providerNames = socialProviders.map(({ id }) => id);
const providerApi = "/api/auth/providers/";
const csrfApi = "/api/auth/csrf/";
let csrfTokenRequest: Promise<string> | null = null;

function loadCsrfToken(refresh = false): Promise<string> {
  if (!refresh && csrfTokenRequest) return csrfTokenRequest;

  const request = fetch(csrfApi, { credentials: "include", cache: "no-store" })
    .then(async (response) => {
      if (!response.ok) throw new Error("보안 토큰을 가져오지 못했습니다.");
      const data = (await response.json()) as { csrfToken?: string };
      if (!data.csrfToken) throw new Error("보안 토큰 응답이 올바르지 않습니다.");
      return data.csrfToken;
    })
    .catch((error: unknown) => {
      if (csrfTokenRequest === request) csrfTokenRequest = null;
      throw error;
    });
  csrfTokenRequest = request;
  return request;
}

export default function AuthPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [csrfToken, setCsrfToken] = useState("");
  const [availableProviders, setAvailableProviders] = useState<ProviderId[]>([]);
  const [serviceReady, setServiceReady] = useState(false);
  const [serviceError, setServiceError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get("mode") === "signup") {
      setMode("signup");
    }
    if (searchParams.get("deleted") === "1") {
      setSuccessMessage("계정이 삭제되었습니다.");
    }

    let active = true;
    Promise.all([
      loadCsrfToken(),
      fetch(providerApi, { credentials: "include", cache: "no-store" }).then(async (response) => {
        if (!response.ok) throw new Error("로그인 제공자 설정을 확인하지 못했습니다.");
        return (await response.json()) as { providers?: string[] };
      }),
    ])
      .then(([token, response]) => {
        if (!active) return;
        setCsrfToken(token);
        setAvailableProviders((response.providers ?? []).filter((id): id is ProviderId =>
          providerNames.includes(id as ProviderId),
        ));
        setServiceReady(true);
      })
      .catch(() => {
        if (!active) return;
        setServiceError("인증 서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요.");
      });

    return () => {
      active = false;
    };
  }, []);

  function changeMode(nextMode: "login" | "signup") {
    setMode(nextMode);
    setError("");
    window.history.replaceState(null, "", nextMode === "signup" ? "/auth?mode=signup" : "/auth");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const token = await loadCsrfToken(true);
      setCsrfToken(token);
      const response = await fetch(`/api/auth/${mode === "signup" ? "register" : "login"}/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": token,
        },
        body: JSON.stringify({ name, email, password }),
      });
      if (!response.headers.get("content-type")?.includes("application/json")) {
        throw new Error(`서버 응답을 처리하지 못했습니다. (HTTP ${response.status})`);
      }
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "요청을 처리하지 못했습니다.");
      window.location.assign("/dashboard");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "요청을 처리하지 못했습니다.");
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-layout">
      <aside className="auth-aside">
        <div className="auth-aside-pattern" />
        <Link className="brand brand-light" href="/">
          <span className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M16 3.5 27 8v7.4c0 6.4-4.5 11.3-11 13.1-6.5-1.8-11-6.7-11-13.1V8l11-4.5Z" fill="currentColor" />
              <path d="m10.5 15.8 3.5 3.5 7.7-8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span>Guardian<span className="brand-accent">Angel</span></span>
        </Link>
        <div className="auth-aside-copy">
          <span className="auth-aside-label">SECURE DOCUMENT ACCESS</span>
          <h1>소중한 문서,<br />안심하고 공유하세요.</h1>
          <p>GuardianAngel은 권한이 있는 사용자에게만 안전한 열람 경험을 제공합니다.</p>
          <div className="auth-aside-points">
            <span><b>✓</b> 문서별 접근 권한 관리</span>
            <span><b>✓</b> 인증된 사용자만 열람</span>
            <span><b>✓</b> 중요한 활동 기록</span>
          </div>
        </div>
        <span className="auth-aside-foot">문서 보안의 새로운 기준</span>
      </aside>

      <section className="auth-main">
        <Link className="auth-mobile-brand brand" href="/">
          <span className="brand-icon" aria-hidden="true">
            <svg viewBox="0 0 32 32" fill="none">
              <path d="M16 3.5 27 8v7.4c0 6.4-4.5 11.3-11 13.1-6.5-1.8-11-6.7-11-13.1V8l11-4.5Z" fill="currentColor" />
              <path d="m10.5 15.8 3.5 3.5 7.7-8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span>Guardian<span className="brand-accent">Angel</span></span>
        </Link>
        <div className="auth-card">
          <Link className="back-home" href="/">← 메인으로</Link>
          <div className="auth-heading">
            <p className="section-eyebrow">WELCOME TO GUARDIANANGEL</p>
            <h2>{mode === "login" ? "다시 만나 반가워요" : "계정 만들기"}</h2>
            <p>{mode === "login" ? "계정에 로그인하고 안전한 문서 공간을 이용하세요." : "몇 가지 정보만 입력하면 바로 시작할 수 있어요."}</p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="로그인 또는 회원가입">
            <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "active" : ""} onClick={() => changeMode("login")}>로그인</button>
            <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "active" : ""} onClick={() => changeMode("signup")}>회원가입</button>
          </div>
          {successMessage && <p className="success-notice" role="status">{successMessage}</p>}

          <div className="social-grid">
            {socialProviders.map((provider) => {
              const isAvailable = availableProviders.includes(provider.id);
              return (
                <form action={`/accounts/${provider.id}/login/`} method="post" key={provider.id}>
                  <input type="hidden" name="csrfmiddlewaretoken" value={csrfToken} />
                  <input type="hidden" name="process" value="login" />
                  <button
                    className={`social-button ${provider.className}`}
                    type="submit"
                    disabled={!serviceReady || !csrfToken || !isAvailable}
                    title={isAvailable ? `${provider.name} 계정으로 로그인` : `${provider.name} 로그인이 아직 설정되지 않았습니다`}
                  >
                    <span className="social-mark" aria-hidden="true">{provider.mark}</span>
                    <span>{provider.name}</span>
                  </button>
                </form>
              );
            })}
          </div>
          {serviceError && <p className="inline-notice" role="status">{serviceError}</p>}
          {serviceReady && availableProviders.length < socialProviders.length && (
            <p className="provider-config-note">OAuth 설정이 완료된 제공자만 사용할 수 있습니다.</p>
          )}

          <div className="auth-divider"><span>또는 이메일로 계속하기</span></div>

          <form className="email-form" onSubmit={handleSubmit}>
            {mode === "signup" && (
              <label>
                이름
                <input autoComplete="name" name="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="이름을 입력해 주세요" required />
              </label>
            )}
            <label>
              이메일
              <input autoComplete="email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" required />
            </label>
            <label>
              비밀번호
              <input autoComplete={mode === "login" ? "current-password" : "new-password"} name="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === "signup" ? "8자 이상 입력해 주세요" : "비밀번호를 입력해 주세요"} minLength={mode === "signup" ? 8 : undefined} required />
            </label>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={submitting}>
              {submitting ? "처리 중..." : mode === "login" ? "로그인" : "계정 만들기"}
              {!submitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="auth-terms">
            계속 진행하면 <a href="#terms">이용약관</a> 및 <a href="#privacy">개인정보 처리방침</a>에 동의한 것으로 간주됩니다.
          </p>
          <p className="auth-switch">
            {mode === "login" ? "아직 계정이 없으신가요?" : "이미 계정이 있으신가요?"}
            <button type="button" onClick={() => changeMode(mode === "login" ? "signup" : "login")}>
              {mode === "login" ? "회원가입" : "로그인"}
            </button>
          </p>
        </div>
        <p className="auth-copyright">© GuardianAngel. All rights reserved.</p>
      </section>
    </main>
  );
}
