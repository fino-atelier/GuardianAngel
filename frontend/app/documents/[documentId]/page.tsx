"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

type DocumentInfo = {
  title: string;
  originalFilename: string;
  ownerEmail: string;
};
type ViewerDetails = {
  email: string;
  ipAddress: string;
  serverTime: string;
};

type ViewerState =
  | { kind: "loading" }
  | { kind: "ready"; document: DocumentInfo; viewer: ViewerDetails; data: Uint8Array }
  | { kind: "denied" }
  | { kind: "login" }
  | { kind: "error"; message: string };

function drawCanvasWatermark(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  watermark: string,
  outputScale: number,
) {
  if (!watermark.trim()) return;

  const lines = watermark.split("\n");
  const fontSize = 12 * outputScale;
  const rows = 8;
  const columns = 4;
  const maxWidth = width / columns * 0.88;
  const phase = Date.now() / 1000;
  context.save();
  context.font = `700 ${fontSize}px Arial, sans-serif`;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.globalAlpha = 0.62;
  context.fillStyle = "#d96f7c";

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const offset = phase + row * 0.8 + column * 1.4;
      context.save();
      context.translate(
        (column + 0.5) * width / columns + Math.sin(offset) * 9 * outputScale,
        (row + 0.5) * height / rows + Math.cos(offset) * 6 * outputScale,
      );
      context.rotate(-Math.PI / 6);
      lines.forEach((line, index) => {
        const y = index * fontSize * 1.4;
        context.fillText(line, 0, y, maxWidth);
      });
      context.restore();
    }
  }
  context.restore();
}

function PdfPageCanvas({
  pdfDocument,
  pageNumber,
  zoom,
  viewer,
}: {
  pdfDocument: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
  viewer: ViewerDetails;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const outputScaleRef = useRef(1);
  const [frameWidth, setFrameWidth] = useState(0);
  const [nearViewport, setNearViewport] = useState(false);
  const [error, setError] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const [renderVersion, setRenderVersion] = useState(0);
  const [watermark, setWatermark] = useState("");

  useEffect(() => {
    if (!nearViewport) {
      setWatermark("");
      return;
    }

    const serverTime = Date.parse(viewer.serverTime);
    const clientTime = Date.now();
    const format = new Intl.DateTimeFormat("ko-KR", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });

    function refreshWatermark() {
      const currentTime = new Date(serverTime + Date.now() - clientTime);
      setWatermark(`${viewer.email}\n${format.format(currentTime)}\nIP ${viewer.ipAddress}`);
    }

    refreshWatermark();
    const intervalId = window.setInterval(refreshWatermark, 1000);
    return () => window.clearInterval(intervalId);
  }, [nearViewport, viewer.email, viewer.ipAddress, viewer.serverTime]);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const resizeObserver = new ResizeObserver(([entry]) => {
      setFrameWidth(entry.contentRect.width);
    });
    resizeObserver.observe(frame);
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;

    const observer = new IntersectionObserver(
      ([entry]) => setNearViewport(entry.isIntersecting),
      { rootMargin: "1000px 0px" },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const frame = frameRef.current;
    const canvas = canvasRef.current;
    const sheet = sheetRef.current;
    if (!frame || !canvas || !sheet) return;
    if (!nearViewport || !frameWidth) {
      if (!nearViewport) {
        const sourceCanvas = sourceCanvasRef.current;
        if (sourceCanvas) {
          sourceCanvas.width = 0;
          sourceCanvas.height = 0;
        }
        canvas.width = 0;
        canvas.height = 0;
        canvas.style.width = "";
        canvas.style.height = "";
        sheet.style.width = "";
        sheet.style.height = "";
        frame.style.height = "";
        setIsRendered(false);
      }
      return;
    }
    const targetFrame = frame;
    const targetCanvas = canvas;
    const targetSheet = sheet;
    const sourceCanvas = sourceCanvasRef.current ?? window.document.createElement("canvas");
    sourceCanvasRef.current = sourceCanvas;

    let active = true;
    let renderTask: RenderTask | undefined;
    setIsRendered(false);
    setError(false);

    async function renderPage() {
      try {
        const page = await pdfDocument.getPage(pageNumber);
        const baseViewport = page.getViewport({ scale: 1 });
        const fitScale = Math.min(1.25, Math.max(0.1, (frameWidth - 32) / baseViewport.width));
        const viewport = page.getViewport({ scale: fitScale * zoom });
        if (!active) return;

        targetFrame.style.height = `${Math.floor(baseViewport.height * fitScale)}px`;
        const outputScale = Math.min(window.devicePixelRatio || 1, 2);
        outputScaleRef.current = outputScale;
        sourceCanvas.width = Math.floor(viewport.width * outputScale);
        sourceCanvas.height = Math.floor(viewport.height * outputScale);
        targetCanvas.style.width = `${Math.floor(viewport.width)}px`;
        targetCanvas.style.height = `${Math.floor(viewport.height)}px`;
        targetSheet.style.width = `${Math.floor(viewport.width)}px`;
        targetSheet.style.height = `${Math.floor(viewport.height)}px`;
        renderTask = page.render({
          canvas: sourceCanvas,
          viewport,
          transform: outputScale === 1 ? undefined : [outputScale, 0, 0, outputScale, 0, 0],
        });
        await renderTask.promise;
        if (active) {
          setIsRendered(true);
          setRenderVersion((current) => current + 1);
        }
      } catch (renderError) {
        if (
          active
          && !(renderError instanceof Error && renderError.name === "RenderingCancelledException")
        ) {
          setError(true);
        }
      }
    }

    void renderPage();
    return () => {
      active = false;
      renderTask?.cancel();
    };
  }, [frameWidth, nearViewport, pageNumber, pdfDocument, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const sourceCanvas = sourceCanvasRef.current;
    if (!canvas || !sourceCanvas || !nearViewport || !isRendered) return;

    const context = canvas.getContext("2d");
    if (!context) {
      setError(true);
      return;
    }
    if (canvas.width !== sourceCanvas.width || canvas.height !== sourceCanvas.height) {
      canvas.width = sourceCanvas.width;
      canvas.height = sourceCanvas.height;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(sourceCanvas, 0, 0);
    drawCanvasWatermark(
      context,
      canvas.width,
      canvas.height,
      watermark,
      outputScaleRef.current,
    );
  }, [isRendered, nearViewport, renderVersion, watermark]);

  return (
    <div
      className={`pdf-page-frame${zoom > 1 ? " pdf-page-frame-zoomed" : ""}`}
      ref={frameRef}
      aria-label={`PDF ${pageNumber}페이지`}
    >
      <div className="pdf-page-sheet" ref={sheetRef}>
        <canvas
          ref={canvasRef}
          className="pdf-page-canvas"
          aria-hidden="true"
          onContextMenu={(event) => event.preventDefault()}
        />
      </div>
      {error && <p className="pdf-page-error" role="alert">이 페이지를 표시하지 못했습니다.</p>}
    </div>
  );
}

function PdfCanvasViewer({ data, viewer }: { data: Uint8Array; viewer: ViewerDetails }) {
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let loadingTask: import("pdfjs-dist").PDFDocumentLoadingTask | undefined;

    async function loadPdf() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) });
        const loadedDocument = await loadingTask.promise;
        if (!active) {
          await loadingTask.destroy();
          return;
        }
        setPdfDocument(loadedDocument);
        setError("");
      } catch {
        if (active) setError("PDF를 표시할 수 없습니다. 파일이 손상되었거나 지원되지 않는 형식일 수 있습니다.");
      } finally {
        if (active) setLoading(false);
      }
    }

    setLoading(true);
    setPdfDocument(null);
    void loadPdf();

    return () => {
      active = false;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [data]);

  if (error) {
    return <p className="pdf-viewer-error" role="alert">{error}</p>;
  }

  return (
    <section className="pdf-viewer">
      <div className="pdf-viewer-toolbar" role="toolbar" aria-label="문서 보기 도구">
        <span aria-live="polite">
          {loading ? "문서를 불러오는 중..." : `전체 ${pdfDocument?.numPages ?? 0}페이지 · 아래로 스크롤해 열람`}
        </span>
        <div className="pdf-zoom-controls" aria-label="확대 및 축소">
          <button
            type="button"
            onClick={() => setZoom((current) => Math.max(0.5, Math.round((current - 0.25) * 100) / 100))}
            disabled={loading || zoom <= 0.5}
            aria-label="축소"
          >
            −
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((current) => Math.min(2.5, Math.round((current + 0.25) * 100) / 100))}
            disabled={loading || zoom >= 2.5}
            aria-label="확대"
          >
            +
          </button>
        </div>
        <span className="pdf-view-only-label">열람 전용</span>
      </div>
      {pdfDocument && (
        <div className="pdf-document-pages">
          {Array.from({ length: pdfDocument.numPages }, (_, index) => (
            <PdfPageCanvas
              key={index + 1}
              pdfDocument={pdfDocument}
              pageNumber={index + 1}
              zoom={zoom}
              viewer={viewer}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default function DocumentPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const [state, setState] = useState<ViewerState>({ kind: "loading" });

  useEffect(() => {
    let active = true;

    async function openDocument() {
      try {
        const metadataResponse = await fetch(`/api/documents/${documentId}/`, {
          credentials: "include",
          cache: "no-store",
        });
        if (metadataResponse.status === 401) {
          if (active) setState({ kind: "login" });
          return;
        }
        if (metadataResponse.status === 403 || metadataResponse.status === 404) {
          if (active) setState({ kind: "denied" });
          return;
        }
        if (!metadataResponse.ok) throw new Error("문서 정보를 불러오지 못했습니다.");
        const metadata = (await metadataResponse.json()) as DocumentInfo & { viewer: ViewerDetails };

        const contentResponse = await fetch(`/api/documents/${documentId}/content/`, {
          credentials: "include",
          cache: "no-store",
        });
        if (contentResponse.status === 401) {
          if (active) setState({ kind: "login" });
          return;
        }
        if (contentResponse.status === 403 || contentResponse.status === 404) {
          if (active) setState({ kind: "denied" });
          return;
        }
        if (!contentResponse.ok) throw new Error("문서를 안전하게 열지 못했습니다.");
        const data = new Uint8Array(await contentResponse.arrayBuffer());
        if (active) {
          setState({
            kind: "ready",
            document: metadata,
            viewer: metadata.viewer,
            data,
          });
        }
      } catch (requestError) {
        if (active) {
          setState({
            kind: "error",
            message: requestError instanceof Error ? requestError.message : "문서를 열지 못했습니다.",
          });
        }
      }
    }

    void openDocument();
    return () => {
      active = false;
    };
  }, [documentId]);

  return (
    <main className="viewer-page">
      <header className="viewer-header">
        <Link className="brand" href="/dashboard" aria-label="대시보드로 이동">
          <span className="brand-icon" aria-hidden="true">◆</span>
          <span>Guardian<span className="brand-accent">Angel</span></span>
        </Link>
        {state.kind === "ready" && (
          <div className="viewer-document-title">
            <strong>{state.document.title}</strong>
            <span>권한이 확인된 문서</span>
          </div>
        )}
        <Link className="viewer-back-link" href="/dashboard">내 문서</Link>
      </header>
      {state.kind === "loading" && (
        <section className="viewer-message">
          <span className="viewer-message-icon">◌</span>
          <h1>문서 권한을 확인하고 있어요</h1>
          <p>열람 권한을 확인한 뒤 문서를 불러옵니다.</p>
        </section>
      )}
      {state.kind === "denied" && (
        <section className="viewer-message viewer-denied" role="alert">
          <span className="viewer-message-icon">!</span>
          <p className="section-eyebrow">ACCESS DENIED</p>
          <h1>문서를 열 수 없습니다</h1>
          <p>이 문서에 접근할 권한이 없습니다. 소유자에게 접근 권한을 요청해 주세요.</p>
          <Link className="document-primary-button" href="/dashboard">대시보드로 돌아가기</Link>
        </section>
      )}
      {state.kind === "login" && (
        <section className="viewer-message">
          <span className="viewer-message-icon">⌑</span>
          <h1>로그인이 필요합니다</h1>
          <p>공유받은 계정으로 로그인한 뒤 링크를 다시 열어 주세요.</p>
          <Link className="document-primary-button" href="/auth">로그인하기</Link>
        </section>
      )}
      {state.kind === "error" && (
        <section className="viewer-message viewer-denied" role="alert">
          <span className="viewer-message-icon">!</span>
          <h1>문서를 불러오지 못했습니다</h1>
          <p>{state.message}</p>
          <Link className="document-primary-button" href="/dashboard">대시보드로 돌아가기</Link>
        </section>
      )}
      {state.kind === "ready" && (
        <section aria-label={state.document.title}>
          <PdfCanvasViewer data={state.data} viewer={state.viewer} />
        </section>
      )}
    </main>
  );
}
