"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Account = { email: string; name: string };
type DocumentRecord = {
  id: string;
  title: string;
  originalFilename: string;
  ownerEmail: string;
  createdAt: string;
  canShare: boolean;
  shares: string[];
};
type ApiError = { error?: string };

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error(`서버 응답을 처리하지 못했습니다. (HTTP ${response.status})`);
  }
  const data = (await response.json()) as T & ApiError;
  if (!response.ok) throw new Error(data.error ?? "요청을 처리하지 못했습니다.");
  return data;
}

async function getCsrfToken() {
  const response = await fetch("/api/auth/csrf/", {
    credentials: "include",
    cache: "no-store",
  });
  const data = await parseResponse<{ csrfToken: string }>(response);
  return data.csrfToken;
}

export default function DashboardPage() {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [shareEmails, setShareEmails] = useState<Record<string, string>>({});
  const [shareErrors, setShareErrors] = useState<Record<string, string>>({});
  const [shareBusy, setShareBusy] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const deleteConfirmationInput = useRef<HTMLInputElement>(null);

  const loadDocuments = useCallback(async () => {
    setDocumentsLoading(true);
    setDocumentsError("");
    try {
      const response = await fetch("/api/documents/", {
        credentials: "include",
        cache: "no-store",
      });
      const data = await parseResponse<{ documents: DocumentRecord[] }>(response);
      setDocuments(data.documents);
    } catch (requestError) {
      setDocumentsError(requestError instanceof Error ? requestError.message : "문서를 불러오지 못했습니다.");
    } finally {
      setDocumentsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadAccount() {
      try {
        const response = await fetch("/api/auth/me/", {
          credentials: "include",
          cache: "no-store",
        });
        if (!response.ok) {
          window.location.replace("/auth");
          return;
        }
        const data = (await response.json()) as Account;
        if (active) setAccount(data);
        await loadDocuments();
      } catch {
        if (active) setDocumentsError("계정 정보를 불러오지 못했습니다. 다시 시도해 주세요.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadAccount();
    return () => {
      active = false;
    };
  }, [loadDocuments]);

  async function signOut() {
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch("/api/auth/logout/", {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRFToken": csrfToken },
      });
      if (response.ok) window.location.assign("/");
    } catch {
      setDocumentsError("로그아웃을 완료하지 못했습니다. 다시 시도해 주세요.");
    }
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!selectedFile) {
      setUploadError("PDF 파일을 선택해 주세요.");
      return;
    }
    setUploading(true);
    setUploadError("");
    try {
      const csrfToken = await getCsrfToken();
      const formData = new FormData();
      formData.set("file", selectedFile);
      formData.set("title", title);
      const response = await fetch("/api/documents/", {
        method: "POST",
        credentials: "include",
        headers: { "X-CSRFToken": csrfToken },
        body: formData,
      });
      await parseResponse<DocumentRecord>(response);
      setSelectedFile(null);
      setTitle("");
      form.reset();
      await loadDocuments();
    } catch (requestError) {
      setUploadError(requestError instanceof Error ? requestError.message : "문서를 업로드하지 못했습니다.");
    } finally {
      setUploading(false);
    }
  }

  async function updateShare(documentId: string, email: string, grant: boolean) {
    setShareBusy(documentId);
    setShareErrors((current) => ({ ...current, [documentId]: "" }));
    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch(`/api/documents/${documentId}/shares/`, {
        method: grant ? "POST" : "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({ email }),
      });
      const data = await parseResponse<{ email: string }>(response);
      setDocuments((current) =>
        current.map((document) =>
          document.id !== documentId
            ? document
            : {
                ...document,
                shares: grant
                  ? Array.from(new Set([...document.shares, data.email]))
                  : document.shares.filter((item) => item.toLowerCase() !== data.email.toLowerCase()),
              },
        ),
      );
      if (grant) setShareEmails((current) => ({ ...current, [documentId]: "" }));
    } catch (requestError) {
      setShareErrors((current) => ({
        ...current,
        [documentId]: requestError instanceof Error ? requestError.message : "공유 권한을 변경하지 못했습니다.",
      }));
    } finally {
      setShareBusy("");
    }
  }

  async function copyDocumentLink(documentId: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/documents/${documentId}`);
      setShareErrors((current) => ({ ...current, [documentId]: "문서 링크를 복사했습니다." }));
    } catch {
      setShareErrors((current) => ({ ...current, [documentId]: "링크를 복사하지 못했습니다." }));
    }
  }

  async function deleteAccount() {
    if (deleteConfirmation !== "탈퇴") return;
    setDeleting(true);
    setDeleteError("");

    try {
      const csrfToken = await getCsrfToken();
      const response = await fetch("/api/auth/delete-account/", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({ confirmation: "탈퇴" }),
      });
      await parseResponse<{ ok: boolean }>(response);
      window.location.assign("/auth?deleted=1");
    } catch (requestError) {
      setDeleteError(requestError instanceof Error ? requestError.message : "계정을 삭제하지 못했습니다.");
      setDeleting(false);
    }
  }

  useEffect(() => {
    if (!deleteConfirmationOpen) return;
    deleteConfirmationInput.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deleting) {
        setDeleteConfirmationOpen(false);
        setDeleteConfirmation("");
        setDeleteError("");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [deleteConfirmationOpen, deleting]);

  return (
    <main className="dashboard-page">
      <header className="site-header">
        <div className="header-inner">
          <Link className="brand" href="/dashboard">
            <span className="brand-icon" aria-hidden="true">◆</span>
            <span>Guardian<span className="brand-accent">Angel</span></span>
          </Link>
          <button className="login-link" type="button" onClick={signOut}>로그아웃</button>
        </div>
      </header>
      <section className="dashboard-content">
        <p className="section-eyebrow">YOUR SECURE SPACE</p>
        <h1>{loading ? "계정을 확인하고 있어요..." : `환영합니다${account?.name ? `, ${account.name}님` : ""}`}</h1>
        <p>{account?.email ?? "로그인 정보를 확인하는 중입니다."}</p>

        <section className="document-workspace" aria-labelledby="documents-title">
          <div className="workspace-heading">
            <div>
              <p className="section-eyebrow">PRIVATE DOCUMENTS</p>
              <h2 id="documents-title">내 문서</h2>
            </div>
            <span className="upload-limit">PDF · 최대 25MB</span>
          </div>
          <form className="document-upload-form" onSubmit={uploadDocument}>
            <label>
              문서 이름 <span>(선택)</span>
              <input
                maxLength={150}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="예: 프로젝트 제안서"
              />
            </label>
            <label>
              PDF 파일
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                required
              />
            </label>
            <button type="submit" className="document-primary-button" disabled={uploading}>
              {uploading ? "암호화 및 업로드 중..." : "문서 보호하기"}
            </button>
            {uploadError && <p className="document-error" role="alert">{uploadError}</p>}
          </form>

          <div className="document-list" aria-live="polite">
            {documentsLoading ? (
              <p className="document-list-message">문서를 불러오고 있어요...</p>
            ) : documentsError ? (
              <p className="document-error" role="alert">{documentsError}</p>
            ) : documents.length === 0 ? (
              <div className="empty-documents">
                <span className="empty-doc-icon">▤</span>
                <h3>아직 문서가 없습니다</h3>
                <p>PDF를 업로드하면 서버에서 암호화해 보관합니다.</p>
              </div>
            ) : (
              documents.map((document) => (
                <article className="document-item" key={document.id}>
                  <div className="document-item-heading">
                    <span className="document-file-icon" aria-hidden="true">PDF</span>
                    <div className="document-item-title">
                      <h3>{document.title}</h3>
                      <p>{document.originalFilename} · {document.ownerEmail === account?.email ? "내 문서" : `공유받음 · ${document.ownerEmail}`}</p>
                    </div>
                    <Link className="document-open-link" href={`/documents/${document.id}`}>문서 열기</Link>
                  </div>
                  {document.canShare && (
                    <div className="document-sharing">
                      <form
                        className="share-form"
                        onSubmit={(event) => {
                          event.preventDefault();
                          const email = shareEmails[document.id]?.trim();
                          if (email) void updateShare(document.id, email, true);
                        }}
                      >
                        <label htmlFor={`share-${document.id}`}>가입된 동료 이메일</label>
                        <div>
                          <input
                            id={`share-${document.id}`}
                            type="email"
                            value={shareEmails[document.id] ?? ""}
                            onChange={(event) => setShareEmails((current) => ({ ...current, [document.id]: event.target.value }))}
                            placeholder="colleague@example.com"
                            required
                          />
                          <button type="submit" disabled={shareBusy === document.id}>
                            권한 부여
                          </button>
                        </div>
                      </form>
                      <div className="document-share-actions">
                        <button type="button" onClick={() => void copyDocumentLink(document.id)}>문서 링크 복사</button>
                        {document.shares.map((email) => (
                          <span className="share-chip" key={email}>
                            {email}
                            <button
                              type="button"
                              aria-label={`${email}의 권한 취소`}
                              onClick={() => void updateShare(document.id, email, false)}
                              disabled={shareBusy === document.id}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                      {shareErrors[document.id] && (
                        <p className="share-message" role="status">{shareErrors[document.id]}</p>
                      )}
                    </div>
                  )}
                  {!document.canShare && (
                    <p className="shared-document-note">문서 소유자만 공유 권한을 변경할 수 있습니다.</p>
                  )}
                </article>
              ))
            )}
          </div>
        </section>

        <section className="account-danger-zone" aria-labelledby="account-danger-title">
          <div>
            <h2 id="account-danger-title">계정 관리</h2>
            <p>계정을 삭제하면 공유받은 권한을 포함한 계정 정보가 제거됩니다.</p>
          </div>
          <button
            className="delete-account-button"
            type="button"
            onClick={() => {
              setDeleteConfirmation("");
              setDeleteError("");
              setDeleteConfirmationOpen(true);
            }}
          >
            회원 탈퇴
          </button>
          {deleteError && <p className="delete-account-error" role="alert">{deleteError}</p>}
        </section>
      </section>
      {deleteConfirmationOpen && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setDeleteConfirmationOpen(false);
              setDeleteConfirmation("");
              setDeleteError("");
            }
          }}
        >
          <section
            className="delete-confirmation-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-dialog-title"
            aria-describedby="delete-dialog-description"
          >
            <span className="delete-dialog-icon" aria-hidden="true">!</span>
            <h2 id="delete-dialog-title">계정을 삭제할까요?</h2>
            <p id="delete-dialog-description">계정과 소유 문서, 연결된 인증 정보가 삭제되며, 이 작업은 되돌릴 수 없습니다.</p>
            <label htmlFor="delete-confirmation-input">계속하려면 <strong>탈퇴</strong>를 입력하세요.</label>
            <input
              ref={deleteConfirmationInput}
              id="delete-confirmation-input"
              autoComplete="off"
              value={deleteConfirmation}
              onChange={(event) => setDeleteConfirmation(event.target.value)}
              disabled={deleting}
            />
            {deleteError && <p className="delete-dialog-error" role="alert">{deleteError}</p>}
            <div className="delete-dialog-actions">
              <button
                className="delete-dialog-cancel"
                type="button"
                onClick={() => {
                  setDeleteConfirmationOpen(false);
                  setDeleteConfirmation("");
                  setDeleteError("");
                }}
                disabled={deleting}
              >
                취소
              </button>
              <button
                className="delete-dialog-confirm"
                type="button"
                onClick={deleteAccount}
                disabled={deleting || deleteConfirmation !== "탈퇴"}
              >
                {deleting ? "삭제 중..." : "계정 영구 삭제"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
