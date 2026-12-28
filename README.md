# GuardianAngel

An Ergonomic PDF DRM System

## Note
이 리포지토리의 소유자인 본인(@fino-atelier) 이외의 모든 사용자는 Security Ruleset의 적용을 받습니다. 협업 방법은 다음과 같습니다. 

All the users except for me, the code owner(@fino-atelier), are strictly subjective to the Security Ruleset. You can collaborate with me as follows:

 - 권한이 있는 협업자분들: 저장소에서 새 작업 브랜치를 만들어 작업하세요.
 - 권한이 없는 방문자분들: 저장소를 Fork한 뒤, 본인 계정의 저장소를 로컬 폴더에 Clone하세요. main 브랜치 외 별도 브랜치를 생성해 작업하고 커밋·푸시한 다음 PR을 생성해 주세요. 생성된 PR은 제가 검토하겠습니다.
 - 재승인 안내: PR에 새 커밋이 푸시되면 기존 승인이 초기화되어 재승인이 필요할 수 있습니다.
 - Authorized collaborators: Create a working branch in this repository and make your changes there.
 - External contributors without write access: Fork this repository, clone your forked repository to a local folder, create a branch other than main, commit and push your changes, and open a Pull Request (PR). I will review the PR once it is opened.
 - Re-approval: Pushing new commits to a PR may dismiss existing approvals and require re-approval.

## Description

**Languages:** [English](#english) | [한국어](#korean)

## English

### Applied protections

1. Upload limits and basic format checks

   Only signed-in users can upload. Files must be non-empty PDFs no larger than
   25 MB. The filename path is normalized, and both the `.pdf` extension and
   PDF header are checked. These are basic checks, not malware scanning or full
   PDF-structure validation.

   Implementation: `backend/documents/views.py`

2. Encryption of stored PDF content

   The original PDF bytes are encrypted with AES-256-GCM before storage. Each
   file gets a random nonce, and the document UUID is used as authenticated
   additional data, so tampering or swapping ciphertext between documents
   causes decryption to fail. The key is read from the
   `DOCUMENT_ENCRYPTION_KEY` environment variable; document operations fail if
   the key is missing or invalid.

   Implementation: `backend/documents/crypto.py`,
   `backend/guardianangel/settings.py`

3. Sign-in and per-document authorization

   The backend checks authentication for document lists, metadata, and content
   requests. Access is limited to the owner and explicitly shared accounts.
   Unauthorized metadata and content requests are denied. The app URL and
   document UUID may be visible in the browser; the UUID alone does not grant
   access. API requests use the frontend origin, so the backend hostname and
   storage URL are not directly exposed to the browser.

   Implementation: `backend/documents/views.py`,
   `backend/documents/models.py`

4. Share-permission management

   Only the owner can add or remove a share, and the recipient must be an
   existing active account. Removing a share blocks subsequent requests, but
   cannot recall document data that has already been delivered to the
   recipient's browser.

5. Decryption only after authorization

   The content API checks access before decrypting the stored file and returning
   it as a PDF. The response sets `Cache-Control: private, no-store` to reduce
   browser caching and `X-Content-Type-Options: nosniff` to prevent MIME-type
   sniffing.

6. Viewer watermark and UI restrictions

   The viewer renders PDF pages to canvases and overlays the viewer's email,
   time, and IP address. It blocks the default context menu, hides the viewer
   in print styles, and provides no download or print controls. The viewer
   loads pages as they approach the viewport.

   Implementation: `frontend/app/documents/[documentId]/page.tsx`,
   `frontend/app/globals.css`

7. **Important limitations**
   - The watermark is a canvas overlay, not embedded in the stored original
     PDF. It cannot prevent screenshots or photos, nor prevent access to
     document data already delivered to the browser through developer tools or
     network responses.
   - To display a PDF, the backend must send the decrypted document to the
     browser. `no-store` reduces ordinary caching; it does not technically
     prevent a user from saving or copying the document.
   - The document UUID can appear in the browser address. Hiding it is not the
     security boundary; authorization checks on every API request are.
   - The document UUID is difficult to guess, but possession of it does not
     grant access.
   - The application-level document encryption protects file content, not
     database metadata such as titles, original filenames, owners, or shares.
   - The watermark IP is not used for authentication or authorization. If
     forwarded IP headers are not set and trusted correctly by the proxy, the
     displayed value can be spoofed. The IP is not stored, and the watermark
     is not proof of identity or an audit record. Private and local addresses
     are shown as unavailable.
   - Nginx itself listens over HTTP. Confirm that HTTPS is provided by the
     tunnel or production proxy, and configure HTTPS and trusted proxy
     handling before production deployment.

   This system provides encryption of stored files, server-side account and
   sharing checks, and an on-screen watermark. It is not DRM that can
   completely prevent copying or capture by someone authorized to view a
   document.

Email verification is disabled in this local development configuration. Confirm
that a colleague controls the account before sharing; production must require
verified email addresses before granting document access.

### Local development

The Docker setup is for local development. It expects a Next.js app in `frontend/`
and a Django project in `backend/`, including `frontend/package.json`,
`backend/requirements.txt`, and `backend/manage.py`.

1. Copy `.env.example` to `.env` and set local values.
2. Start the services with `docker compose up --build`.
3. Open the app at <http://localhost:3000>. Nginx proxies requests to Next.js,
   which proxies API requests to Django on the internal Compose network.

Django reads `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`,
`DJANGO_CSRF_TRUSTED_ORIGINS`, and the `DB_*` variables from the environment.
Next.js proxies `/api/*` and `/accounts/*` to Django, so browser requests use
the same origin and do not expose the backend hostname or any object-storage URL.

For local Dev Tunnels, Nginx preserves the incoming `X-Forwarded-For` and
`X-Real-IP` headers. Only use this pass-through behind a trusted tunnel or
proxy that sets those headers; clients can otherwise spoof the displayed IP.
Without a forwarded public client address, localhost and private Docker gateway
addresses remain unavailable. TLS and production trusted-proxy configuration
must be added before public deployment. These development containers use
`next dev` and Django's `runserver`; they are not production configurations.

### Protected PDF documents

The dashboard accepts PDF files up to 25 MB. Django encrypts each file with
AES-256-GCM before storing it in the private `document_data` Docker volume.
Generate a unique 32-byte key and put its base64 value in `.env` as
`DOCUMENT_ENCRYPTION_KEY` before uploading:

```powershell
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
$rng.Dispose()
```

Changing or losing this key makes existing documents unreadable. Keep a secure
backup and do not commit it. The local Docker volume is for development only;
production needs private object storage and a managed key service with a
rotation and recovery plan.

## Social login setup

The login screen supports Google, Kakao, Naver, Apple, and GitHub. Add each
provider's credentials to the local `.env`; a provider stays disabled until its
required credentials are present. Never commit real credentials.

Register these OAuth callback URLs with the providers. The callback goes through
the frontend origin; Django is not published directly to the host:

- Google: `http://localhost:3000/accounts/google/login/callback/`
- Kakao: `http://localhost:3000/accounts/kakao/login/callback/`
- Naver: `http://localhost:3000/accounts/naver/login/callback/`
- Apple: `http://localhost:3000/accounts/apple/login/callback/`
- GitHub: `http://localhost:3000/accounts/github/login/callback/`

Apple additionally requires a Services ID, Key ID, Team ID, and the private key
encoded as base64 in `APPLE_PRIVATE_KEY_BASE64`. Apple login uses a cross-site
POST callback, so the local HTTP development profile cannot fully test it. Verify
Apple login in an HTTPS environment with `DJANGO_DEBUG=0`; secure
`SameSite=None` session cookies are enabled when Apple is configured. The current
development configuration does not enable email verification; configure an
email provider and require verification before production use.

After adding credentials, run `docker compose up --build`. The email/password
flow and configured social providers use Django's server-side session.

### Account management

Signed-in users can delete their account from the dashboard's account-management
section. The action requires typing `탈퇴`, removes the account and related
authentication records, and signs the user out.

## Korean

GuardianAngel은 PDF 문서를 보호하고 권한에 따라 공유하는 서비스입니다.

### 적용된 보호

1. 업로드 제한 및 기본 형식 검사

로그인한 사용자만 업로드할 수 있고, 파일은 비어 있지 않은 PDF이며 최대 25MB여야 합니다. 파일명 경로를 정리하고, 확장자와 PDF 헤더도 확인합니다. 다만 이것은 기본 검사라서 악성코드 검사나 PDF 전체 구조 검증은 아닙니다.
구현: views.py

2. 저장되는 PDF 본문 암호화

저장 전에 원본 PDF 바이트를 AES-256-GCM으로 암호화합니다. 파일마다 무작위 nonce를 만들고 문서 UUID도 인증 데이터로 넣어, 암호문이 변경되거나 다른 문서와 바뀌면 복호화가 실패하도록 합니다. 암호화 키는 DOCUMENT_ENCRYPTION_KEY 환경변수에서 읽으며, 올바른 키가 없으면 문서 처리를 거부합니다.
구현: crypto.py, settings.py

3. 로그인과 문서별 권한 확인

문서 목록, 상세 정보, PDF 내용 요청 모두 백엔드에서 로그인 여부를 확인합니다. 접근 가능한 사용자는 소유자 또는 공유 대상자로 등록된 계정뿐입니다. 권한 없는 사용자의 요청은 문서 상세와 본문 API 모두 거부됩니다.
구현: views.py, models.py

4. 공유 권한 관리

소유자만 공유 대상을 추가하거나 삭제할 수 있고, 공유 대상은 가입된 활성 계정이어야 합니다. 공유를 삭제하면 이후의 새 요청부터 접근이 거부됩니다. 하지만 이미 브라우저로 전달된 문서까지 회수하지는 못합니다.

5. 복호화는 권한 확인 후 수행

문서 본문 API는 권한 확인을 통과한 뒤 저장 파일을 복호화해서 PDF로 응답합니다. 응답에는 브라우저 캐시 저장을 줄이는 Cache-Control: private, no-store와 MIME 타입 혼동을 막는 X-Content-Type-Options: nosniff가 설정돼 있습니다.

6. 열람 화면의 워터마크와 UI 제한

PDF를 페이지별 캔버스로 그린 다음 이메일, 시간, IP 워터마크를 화면에 덧그립니다. 기본 브라우저 우클릭 메뉴는 막고, 인쇄 스타일에서는 뷰어를 숨기며 다운로드·인쇄 버튼도 제공하지 않습니다.
구현: page.tsx, globals.css

7. **중요한 한계**

워터마크는 저장된 원본 PDF에 박혀 있는 것이 아닙니다. 브라우저 화면을 그릴 때 캔버스에 오버레이됩니다. 그러므로 캡처·사진 촬영을 막지 못하고, 브라우저 개발자 도구나 네트워크 응답을 통해 문서 데이터에 접근할 가능성도 막을 수 없습니다.
PDF를 보려면 백엔드가 복호화된 PDF를 브라우저에 전달해야 합니다. no-store는 일반 캐싱을 줄이는 설정이지, 사용자가 파일을 저장하거나 복사하는 것을 기술적으로 차단하는 장치는 아닙니다.
브라우저 주소에는 문서 UUID가 표시될 수 있습니다. UUID를 감추는 것이 보안 경계가 아니라, 실제 보호는 매 API 요청마다 수행하는 로그인·권한 검사입니다.
현재 문서 UUID는 추측하기 어렵게 만들지만, 그것만으로 접근이 허용되지는 않습니다. 권한 검사가 핵심입니다.
문서 내용은 암호화하지만, 제목·원래 파일명·소유자·공유 정보 같은 데이터베이스 메타데이터까지 이 암호화 코드가 보호하는 것은 아닙니다.
워터마크에 표시하는 IP는 인증·권한 판단에 사용되지 않습니다. 프록시가 전달한 IP 헤더가 올바르게 신뢰·정리되지 않으면 표시값은 위조될 수 있습니다.
Nginx 설정 자체는 HTTP 수신 구성입니다. 실제 외부 접속에서 HTTPS가 제공되는지는 터널이나 운영 프록시 구성에 달려 있으므로, 운영 배포에서는 HTTPS를 확인해야 합니다.
즉, 현재 시스템은 저장된 파일 암호화 + 서버 측 계정/공유 권한 검사 + 화면 워터마크를 제공합니다. 하지만 브라우저에서 열람 가능한 사람의 캡처나 복제를 완전히 차단하는 DRM은 아닙니다.

### 로컬 개발 환경

Docker 구성은 로컬 개발용입니다. `frontend/`에는 Next.js 앱, `backend/`에는
Django 프로젝트가 있어야 하며, 각각 `frontend/package.json`,
`backend/requirements.txt`, `backend/manage.py` 파일을 사용합니다.

1. `.env.example`을 `.env`로 복사하고 로컬 환경에 맞게 값을 설정합니다.
2. `docker compose up --build`로 서비스를 시작합니다.
3. <http://localhost:3000>에서 앱을 엽니다. Nginx가 Next.js에 요청을 전달하고,
   Next.js는 Compose 내부 네트워크의 Django에 API 요청을 전달합니다.

Django는 환경 변수에서 `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`,
`DJANGO_ALLOWED_HOSTS`, `DJANGO_CSRF_TRUSTED_ORIGINS` 및 `DB_*` 값을 읽습니다.
Next.js는 `/api/*`와 `/accounts/*` 요청을 Django로 프록시하므로 브라우저 요청은
같은 출처를 사용하고, 백엔드 호스트명이나 오브젝트 스토리지 주소는 공개되지 않습니다.

로컬 Dev Tunnels를 위해 Nginx는 요청에 들어온 `X-Forwarded-For`와 `X-Real-IP`
헤더를 보존합니다. 이 설정은 해당 헤더를 올바르게 설정하는 신뢰할 수 있는 터널이나
프록시 뒤에서만 사용하세요. 그렇지 않으면 클라이언트가 표시 IP를 위조할 수 있습니다.
전달된 공인 클라이언트 주소가 없으면 localhost와 Docker 사설 게이트웨이 주소는
`확인 불가`로 표시됩니다. 공인 서비스 배포 전에는 TLS 및 운영용 신뢰 프록시 설정이
필요합니다. 개발 컨테이너는 `next dev`와 Django `runserver`를 사용하므로 운영용 구성이
아닙니다.

### PDF 문서 보호

대시보드에서 최대 25MB의 PDF를 업로드할 수 있습니다. Django는 파일을 비공개
`document_data` Docker 볼륨에 저장하기 전에 AES-256-GCM으로 암호화합니다.
업로드 전에 고유한 32바이트 키를 생성하고, 출력된 Base64 값을 `.env`의
`DOCUMENT_ENCRYPTION_KEY`에 설정합니다.

```powershell
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$bytes = New-Object byte[] 32
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
$rng.Dispose()
```

키를 변경하거나 분실하면 기존 문서를 읽을 수 없습니다. 키를 안전하게 백업하고
저장소에 커밋하지 마세요. 로컬 Docker 볼륨은 개발용입니다. 운영 환경에서는 비공개
오브젝트 스토리지와 관리형 키 서비스, 키 교체 및 복구 계획을 사용해야 합니다.

문서 소유자와 초대한 기존 가입 계정만 문서에 접근할 수 있습니다. 문서 정보와 파일을
요청할 때마다 로그인 세션과 문서별 접근 권한을 확인하며, 권한이 없는 사용자는 거부
응답을 받습니다. 브라우저에는 서비스 URL이 표시되지만 백엔드 및 저장소 URL은 공개되지
않습니다. 앱은 문서의 모든 페이지를 연속 스크롤 및 지연 렌더링 방식으로 canvas에
렌더링해 브라우저 PDF 뷰어의 다운로드·인쇄·내보내기 컨트롤을 제공하지 않습니다.
그래도 브라우저에 전달된 문서는 화면 캡처나 개발자 도구를 통한 데이터 추출을 막을 수
없습니다. 따라서 이 기능은 접근 제어가 적용된 문서 전달이며,
복사를 절대적으로 방지하는 DRM은 아닙니다.
뷰어에는 현재 사용자의 이메일, 서버 시각, 확인 가능한 경우 공인 IP가 오버레이됩니다.
사설·로컬 IP는 표시하지 않으며, IP는 저장하지 않습니다. 실제 사용자 IP를 표시하려면
신뢰할 수 있는 리버스 프록시가 전달 헤더를 올바르게 설정해야 합니다. 이 워터마크는
감사 기록이나 신원 증명으로 사용할 수 없습니다.

현재 로컬 개발 설정에서는 이메일 인증이 비활성화되어 있습니다. 공유하기 전에 동료가
해당 계정을 실제로 소유하는지 확인하세요. 운영 환경에서는 이메일 주소 인증을 필수로
설정한 뒤 문서 접근 권한을 부여해야 합니다.

### 소셜 로그인 설정

로그인 화면은 Google, Kakao, Naver, Apple, GitHub를 지원합니다. 각 제공자의 인증
정보를 로컬 `.env`에 설정하세요. 필수 인증 정보가 없는 제공자는 비활성화됩니다.
실제 인증 정보를 저장소에 커밋하지 마세요.

아래 OAuth 콜백 URL을 각 제공자에 등록합니다. 콜백은 프론트엔드 주소를 거치며,
Django 포트는 호스트에 직접 공개되지 않습니다.

- Google: `http://localhost:3000/accounts/google/login/callback/`
- Kakao: `http://localhost:3000/accounts/kakao/login/callback/`
- Naver: `http://localhost:3000/accounts/naver/login/callback/`
- Apple: `http://localhost:3000/accounts/apple/login/callback/`
- GitHub: `http://localhost:3000/accounts/github/login/callback/`

Apple 로그인에는 Services ID, Key ID, Team ID와 Base64로 인코딩한 개인 키
`APPLE_PRIVATE_KEY_BASE64`가 추가로 필요합니다. Apple 로그인은 교차 사이트 POST
콜백을 사용하므로 로컬 HTTP 개발 환경에서는 전체 흐름을 검증할 수 없습니다.
`DJANGO_DEBUG=0`인 HTTPS 환경에서 확인하세요. Apple 설정이 활성화되면 보안 쿠키에
`SameSite=None`이 적용됩니다. 운영 환경에서는 이메일 제공자를 설정하고 이메일 인증을
필수로 설정해야 합니다.

인증 정보를 추가한 뒤 `docker compose up --build`를 실행합니다. 이메일·비밀번호 로그인과
설정된 소셜 로그인은 Django 서버 세션을 사용합니다.

### 계정 관리

로그인한 사용자는 대시보드의 계정 관리 영역에서 회원 탈퇴를 할 수 있습니다. 탈퇴 확인을
위해 `탈퇴`를 입력해야 하며, 계정과 연결된 인증 정보가 삭제되고 로그아웃됩니다.
