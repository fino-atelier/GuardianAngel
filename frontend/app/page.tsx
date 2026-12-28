import Link from "next/link";

function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <Link className={`brand${light ? " brand-light" : ""}`} href="/" aria-label="GuardianAngel 홈">
      <span className="brand-icon" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path
            d="M16 3.5 27 8v7.4c0 6.4-4.5 11.3-11 13.1-6.5-1.8-11-6.7-11-13.1V8l11-4.5Z"
            fill="currentColor"
          />
          <path d="m10.5 15.8 3.5 3.5 7.7-8" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>Guardian<span className="brand-accent">Angel</span></span>
    </Link>
  );
}

function DocumentPreview() {
  return (
    <div className="preview-stage" aria-label="GuardianAngel PDF 뷰어 미리보기">
      <div className="preview-orbit orbit-one" />
      <div className="preview-orbit orbit-two" />
      <div className="floating-badge badge-top">
        <span className="badge-check">✓</span>
        <span><strong>안전하게 보호 중</strong><small>권한이 있는 사용자만 열람</small></span>
      </div>
      <div className="document-card">
        <div className="doc-toolbar">
          <span className="doc-file-icon">PDF</span>
          <span className="doc-filename">프로젝트_제안서.pdf</span>
          <span className="doc-menu">•••</span>
        </div>
        <div className="doc-page">
          <div className="doc-kicker">CONFIDENTIAL DOCUMENT</div>
          <div className="doc-title-line wide" />
          <div className="doc-title-line mid" />
          <div className="doc-copy-line" />
          <div className="doc-copy-line short" />
          <div className="doc-chart">
            <span style={{ height: "38%" }} />
            <span style={{ height: "58%" }} />
            <span style={{ height: "48%" }} />
            <span style={{ height: "78%" }} />
            <span style={{ height: "66%" }} />
            <span style={{ height: "92%" }} />
          </div>
          <div className="doc-copy-line" />
          <div className="doc-copy-line short" />
          <span className="doc-watermark">GUARDIAN ANGEL</span>
        </div>
      </div>
      <div className="floating-badge badge-bottom">
        <span className="viewer-avatar">S</span>
        <span><strong>열람 기록 저장</strong><small>소중한 문서의 흐름을 추적해요</small></span>
      </div>
      <div className="preview-glow" />
    </div>
  );
}

const features = [
  {
    number: "01",
    title: "권한으로 지키는 문서",
    description: "누가, 언제, 어떤 문서를 볼 수 있는지 세밀하게 관리하세요.",
    icon: "◈",
  },
  {
    number: "02",
    title: "안전한 열람 경험",
    description: "저장소 주소를 감추고, 로그인과 문서 권한을 확인한 뒤 열람합니다.",
    icon: "⌑",
  },
  {
    number: "03",
    title: "한눈에 보는 활동",
    description: "문서 열람과 권한 변경 이력을 한곳에서 확인할 수 있습니다.",
    icon: "⌁",
  },
];

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <div className="header-inner">
          <BrandMark />
          <nav className="desktop-nav" aria-label="주요 메뉴">
            <a href="#features">주요 기능</a>
            <a href="#how-it-works">이용 방법</a>
          </nav>
          <div className="header-actions">
            <Link className="login-link" href="/auth">로그인</Link>
            <Link className="button button-small" href="/auth?mode=signup">무료로 시작하기 <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </header>

      <section className="hero">
        <div className="hero-inner">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" /> 중요한 문서를 위한 안전한 공간</div>
            <h1>문서는 자유롭게.<br /><span>보안은 단단하게.</span></h1>
            <p className="hero-description">
              PDF를 공유하는 순간부터 열람하는 순간까지.<br className="desktop-break" />
              GuardianAngel이 소중한 문서를 안전하게 지켜드립니다.
            </p>
            <div className="hero-actions">
              <Link className="button button-primary" href="/auth?mode=signup">무료로 시작하기 <span aria-hidden="true">→</span></Link>
              <a className="text-action" href="#how-it-works"><span className="play-icon">▶</span> 어떻게 작동하나요?</a>
            </div>
            <div className="hero-trust">
              <span className="trust-check">✓</span>
              <span>저장소 주소 노출 없이</span>
              <span className="trust-divider">·</span>
              <span>권한 기반 열람 제어</span>
            </div>
          </div>
          <DocumentPreview />
        </div>
        <div className="hero-bottom-line" />
      </section>

      <section className="feature-section section-wrap" id="features">
        <div className="section-heading">
          <p className="section-eyebrow">YOUR DOCUMENTS, PROTECTED</p>
          <h2>공유는 간편하게,<br className="mobile-break" /> 보호는 꼼꼼하게.</h2>
          <p>문서를 안전하게 관리하는 데 필요한 기능을 한곳에 담았습니다.</p>
        </div>
        <div className="feature-grid">
          {features.map((feature) => (
            <article className="feature-card" key={feature.number}>
              <div className="feature-card-top">
                <span className="feature-icon">{feature.icon}</span>
                <span className="feature-number">{feature.number}</span>
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="process-section" id="how-it-works">
        <div className="section-wrap process-inner">
          <div className="process-copy">
            <p className="section-eyebrow">SIMPLE BY DESIGN</p>
            <h2>안전한 문서 공유,<br />세 단계면 충분해요.</h2>
            <p>복잡한 설정 없이 문서를 보호하고, 필요한 사람에게만 안전하게 공유하세요.</p>
            <Link className="button button-primary" href="/auth?mode=signup">지금 시작하기 <span aria-hidden="true">→</span></Link>
          </div>
          <div className="steps">
            <div className="step">
              <span className="step-index">01</span>
              <div><h3>PDF 업로드</h3><p>중요한 문서를 안전한 공간에 보관하세요.</p></div>
            </div>
            <div className="step">
              <span className="step-index">02</span>
              <div><h3>권한 설정</h3><p>문서를 열람할 사람과 범위를 정하세요.</p></div>
            </div>
            <div className="step">
              <span className="step-index">03</span>
              <div><h3>안전하게 열람</h3><p>인증된 사용자만 전용 뷰어에서 확인합니다.</p></div>
            </div>
          </div>
        </div>
      </section>

      <section className="closing-section section-wrap">
        <div>
          <p className="section-eyebrow">READY WHEN YOU ARE</p>
          <h2>문서 보안을 한 단계 높여보세요.</h2>
          <p>GuardianAngel과 함께 더 안심할 수 있는 문서 공유를 시작하세요.</p>
        </div>
        <Link className="button button-white" href="/auth?mode=signup">무료로 시작하기 <span aria-hidden="true">→</span></Link>
      </section>

      <footer className="site-footer">
        <div className="footer-inner">
          <BrandMark />
          <span>중요한 문서를 위한 안전한 공간</span>
          <span className="copyright">© GuardianAngel</span>
        </div>
      </footer>
    </main>
  );
}
