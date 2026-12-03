import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Presentation,
  Upload,
  Play,
  Maximize2,
  Minimize2,
  Trash2,
  Edit2,
  Search,
  FileCode2,
  Download,
  X,
  Plus,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { HtmlSlide } from '../types/portal';

interface HtmlSlidesViewProps {
  slides: HtmlSlide[];
  onSaveSlide: (slide: HtmlSlide) => Promise<void>;
  onDeleteSlide: (slideId: string) => Promise<void>;
  onLoadSlideContent: (slide: HtmlSlide) => Promise<string>;
}

const SLIDE_CATEGORIES = [
  'ประชุมวิชาการ',
  'รายงานผลการดำเนินงาน',
  'อบรม / ให้ความรู้',
  'บริบาลเภสัชกรรม',
  'ทั่วไป',
];

const MAX_HTML_SIZE = 15 * 1024 * 1024; // 15 MB max (auto-chunked in Firestore when > 650 KB)

function getUtf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function extractTitleFromHtml(html: string): string {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1]?.trim().slice(0, 200) || '';
}

function buildSampleHtmlDeck(): string {
  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ตัวอย่างสไลด์นำเสนอ กลุ่มงานเภสัชกรรมฯ</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Sarabun', 'Prompt', -apple-system, BlinkMacSystemFont, sans-serif;
      background: #1E223D;
      color: #F9F5EE;
      height: 100vh;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .deck { flex: 1; position: relative; }
    .slide {
      position: absolute;
      inset: 0;
      padding: 64px 80px;
      display: none;
      flex-direction: column;
      justify-content: center;
      gap: 24px;
      background: radial-gradient(circle at top right, rgba(245,79,27,0.18), transparent 45%), #1E223D;
    }
    .slide.active { display: flex; }
    .kicker { font-size: 16px; color: #E6D5B7; font-weight: 600; letter-spacing: 0.02em; }
    h1 { font-size: clamp(32px, 4.5vw, 56px); line-height: 1.18; color: #FFFFFF; max-width: 18ch; }
    h2 { font-size: clamp(26px, 3.2vw, 42px); color: #E6D5B7; }
    p, li { font-size: clamp(18px, 1.8vw, 24px); line-height: 1.6; color: #E2E8F0; max-width: 60ch; }
    ul { padding-left: 28px; display: grid; gap: 14px; }
    .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 12px; }
    .box { background: rgba(255,255,255,0.06); border: 1px solid rgba(230,213,183,0.2); border-radius: 16px; padding: 24px; }
    .box strong { display: block; font-size: 32px; color: #F54F1B; margin-bottom: 6px; font-variant-numeric: tabular-nums; }
    .controls {
      height: 60px;
      padding: 0 32px;
      background: rgba(15, 18, 35, 0.85);
      border-top: 1px solid rgba(255,255,255,0.1);
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 14px;
      color: #CBD5E1;
    }
    .btns { display: flex; gap: 10px; }
    button {
      background: rgba(255,255,255,0.12);
      color: #fff;
      border: 1px solid rgba(255,255,255,0.18);
      border-radius: 10px;
      padding: 8px 18px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button.primary { background: #F54F1B; border-color: #F54F1B; }
    button:disabled { opacity: 0.4; cursor: not-allowed; }
  </style>
</head>
<body>
  <div class="deck">
    <section class="slide active">
      <div class="kicker">ตัวอย่างสไลด์นำเสนอแบบ HTML</div>
      <h1>ระบบนำเสนอผลงาน กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค</h1>
      <p>คุณสามารถอัปโหลดไฟล์ .html หรือวางโค้ดสไลด์ที่ให้ AI สร้างขึ้น มาเก็บและกดนำเสนอแบบเต็มหน้าจอได้ทันทีโดยไม่ต้องติดตั้งโปรแกรมเพิ่ม</p>
    </section>

    <section class="slide">
      <div class="kicker">จุดเด่นของการนำเสนอผ่าน HTML</div>
      <h2>คล่องตัว เปิดได้จากทุกเครื่องในโรงพยาบาล</h2>
      <ul>
        <li>รองรับสไลด์แบบ Interactive, กราฟข้อมูล, Animation และปุ่มลูกศรเลื่อนหน้า (← / →)</li>
        <li>บันทึกเก็บไว้บนฐานข้อมูลกลาง เปิดนำเสนอได้ทันทีในห้องประชุม</li>
        <li>สามารถดาวน์โหลดไฟล์ต้นฉบับ .html กลับมาแก้ไขหรือแชร์ต่อได้</li>
      </ul>
    </section>

    <section class="slide">
      <div class="kicker">โครงสร้างแนะนำเมื่อสั่ง AI สร้างสไลด์</div>
      <h2>เคล็ดลับการสั่ง AI สร้างไฟล์ HTML</h2>
      <div class="grid">
        <div class="box"><strong>1 ไฟล์จบ</strong>รวม HTML + CSS + JS ไว้ในไฟล์เดียว</div>
        <div class="box"><strong>ถึง 15 MB</strong>รองรับทั้งไฟล์ขนาดเล็กและไฟล์ที่มีรูปภาพประกอบ</div>
        <div class="box"><strong>16:9</strong>ออกแบบขนาดสไลด์ให้พอดีจอภาพและโปรเจกเตอร์</div>
      </div>
    </section>
  </div>

  <footer class="controls">
    <span id="counter">สไลด์ 1 / 3 · ใช้ปุ่มลูกศร ← → หรือคลิกปุ่ม</span>
    <div class="btns">
      <button id="prevBtn" onclick="go(-1)">← ก่อนหน้า</button>
      <button id="nextBtn" class="primary" onclick="go(1)">ถัดไป →</button>
    </div>
  </footer>

  <script>
    let idx = 0;
    const slides = Array.from(document.querySelectorAll('.slide'));
    function render() {
      slides.forEach((el, i) => el.classList.toggle('active', i === idx));
      document.getElementById('counter').textContent = 'สไลด์ ' + (idx + 1) + ' / ' + slides.length + ' · ใช้ปุ่มลูกศร ← →';
      document.getElementById('prevBtn').disabled = idx === 0;
      document.getElementById('nextBtn').disabled = idx === slides.length - 1;
    }
    function go(delta) {
      idx = Math.max(0, Math.min(slides.length - 1, idx + delta));
      render();
    }
    window.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') go(1);
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(-1);
    });
    render();
  </script>
</body>
</html>`;
}

export const HtmlSlidesView: React.FC<HtmlSlidesViewProps> = ({
  slides,
  onSaveSlide,
  onDeleteSlide,
  onLoadSlideContent,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Upload / Edit Modal state
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<'file' | 'code'>('file');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(SLIDE_CATEGORIES[0]);
  const [presenter, setPresenter] = useState('');
  const [fileName, setFileName] = useState('');
  const [htmlContent, setHtmlContent] = useState('');
  const [createdAt, setCreatedAt] = useState('');
  const [showEditorPreview, setShowEditorPreview] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [hubError, setHubError] = useState('');
  const [loadingSlideId, setLoadingSlideId] = useState<string | null>(null);
  const [loadingAction, setLoadingAction] = useState<'present' | 'edit' | 'download' | null>(null);

  // Presentation Stage Modal state
  const [presentingSlide, setPresentingSlide] = useState<HtmlSlide | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hideStageBar, setHideStageBar] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    if (!presentingSlide) return;
    setHideStageBar(false);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        setPresentingSlide(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [presentingSlide]);

  const categoriesAvailable = useMemo(() => {
    const set = new Set<string>(SLIDE_CATEGORIES);
    slides.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set);
  }, [slides]);

  const filteredSlides = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return slides.filter((slide) => {
      if (selectedCategory !== 'all' && slide.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        slide.title.toLowerCase().includes(q) ||
        (slide.description || '').toLowerCase().includes(q) ||
        (slide.presenter || '').toLowerCase().includes(q) ||
        slide.category.toLowerCase().includes(q) ||
        (slide.fileName || '').toLowerCase().includes(q)
      );
    });
  }, [slides, searchQuery, selectedCategory]);

  const currentByteSize = useMemo(() => getUtf8ByteLength(htmlContent), [htmlContent]);
  const isOverSizeLimit = currentByteSize > MAX_HTML_SIZE;

  const resolveSlideHtml = async (slide: HtmlSlide): Promise<string> => {
    if (slide.storageMode !== 'chunked' && slide.htmlContent) {
      return slide.htmlContent;
    }
    return onLoadSlideContent(slide);
  };

  const openCreateModal = () => {
    setEditingSlideId(null);
    setInputMode('file');
    setTitle('');
    setDescription('');
    setCategory(SLIDE_CATEGORIES[0]);
    setPresenter('');
    setFileName('');
    setHtmlContent('');
    setCreatedAt('');
    setShowEditorPreview(false);
    setFormError('');
    setIsEditorOpen(true);
  };

  const openEditModal = async (slide: HtmlSlide) => {
    setHubError('');
    setLoadingSlideId(slide.id);
    setLoadingAction('edit');
    try {
      const fullHtml = await resolveSlideHtml(slide);
      setEditingSlideId(slide.id);
      setInputMode(fullHtml.length > 500000 ? 'file' : 'code');
      setTitle(slide.title);
      setDescription(slide.description || '');
      setCategory(slide.category || SLIDE_CATEGORIES[0]);
      setPresenter(slide.presenter || '');
      setFileName(slide.fileName || '');
      setHtmlContent(fullHtml);
      setCreatedAt(slide.createdAt);
      setShowEditorPreview(false);
      setFormError('');
      setIsEditorOpen(true);
    } catch {
      setHubError('ไม่สามารถโหลดเนื้อหาสไลด์สำหรับแก้ไขได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoadingSlideId(null);
      setLoadingAction(null);
    }
  };

  const handlePresentSlide = async (slide: HtmlSlide) => {
    setHubError('');
    setLoadingSlideId(slide.id);
    setLoadingAction('present');
    try {
      const fullHtml = await resolveSlideHtml(slide);
      setPresentingSlide({ ...slide, htmlContent: fullHtml });
    } catch {
      setHubError('ไม่สามารถโหลดสไลด์สำหรับนำเสนอได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoadingSlideId(null);
      setLoadingAction(null);
    }
  };

  const processHtmlFile = async (file: File) => {
    setFormError('');
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.html') && !lowerName.endsWith('.htm') && file.type !== 'text/html') {
      setFormError('กรุณาเลือกไฟล์นามสกุล .html หรือ .htm เท่านั้น');
      return;
    }

    const text = await file.text();
    const byteLen = getUtf8ByteLength(text);
    if (byteLen > MAX_HTML_SIZE) {
      setFormError(
        `ไฟล์มีขนาด ${formatBytes(byteLen)} เกินขีดจำกัดสูงสุด (${formatBytes(MAX_HTML_SIZE)}) กรุณาลดขนาดรูปภาพใน HTML ก่อนอัปโหลด`
      );
      return;
    }

    setHtmlContent(text);
    setFileName(file.name.slice(0, 200));

    if (!title.trim()) {
      const detectedTitle = extractTitleFromHtml(text);
      const fallbackName = file.name.replace(/\.(html?|HTML?)$/, '');
      setTitle((detectedTitle || fallbackName).slice(0, 200));
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!title.trim()) {
      setFormError('กรุณาระบุชื่อเรื่องสไลด์');
      return;
    }
    if (!htmlContent.trim()) {
      setFormError('กรุณาอัปโหลดไฟล์ .html หรือวางโค้ด HTML ของสไลด์');
      return;
    }
    if (isOverSizeLimit) {
      setFormError(
        `เนื้อหา HTML มีขนาดใหญ่เกินขีดจำกัด (${formatBytes(MAX_HTML_SIZE)}) กรุณาย่อขนาดไฟล์ก่อนบันทึก`
      );
      return;
    }

    setIsSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const slidePayload: HtmlSlide = {
        id: editingSlideId || `slide-${Date.now()}`,
        title: title.trim().slice(0, 200),
        description: description.trim().slice(0, 500),
        category: category.trim().slice(0, 80) || 'ทั่วไป',
        presenter: presenter.trim().slice(0, 150),
        fileName: fileName.trim().slice(0, 200) || `${title.trim().slice(0, 60)}.html`,
        htmlContent,
        byteSize: currentByteSize,
        createdAt: createdAt || nowIso,
        updatedAt: nowIso,
      };
      await onSaveSlide(slidePayload);
      setIsEditorOpen(false);
      showToast(
        editingSlideId
          ? 'บันทึกการแก้ไขสไลด์เรียบร้อยแล้ว'
          : 'บันทึกสไลด์ HTML ลงฐานข้อมูลกลางแล้ว'
      );
    } catch {
      setFormError('เกิดข้อผิดพลาดระหว่างบันทึกข้อมูล กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateSampleSlide = async () => {
    setIsSaving(true);
    try {
      const sampleHtml = buildSampleHtmlDeck();
      const nowIso = new Date().toISOString();
      const sampleSlide: HtmlSlide = {
        id: `slide-sample-${Date.now()}`,
        title: 'ตัวอย่างสไลด์นำเสนอ กลุ่มงานเภสัชกรรมฯ',
        description: 'สไลด์ตัวอย่างสำหรับทดสอบการเปิดนำเสนอแบบเต็มหน้าจอและเลื่อนสไลด์ด้วยปุ่มลูกศร',
        category: 'ทั่วไป',
        presenter: 'กลุ่มงานเภสัชกรรมและคุ้มครองผู้บริโภค',
        fileName: 'sample-pharmacy-slides.html',
        htmlContent: sampleHtml,
        byteSize: getUtf8ByteLength(sampleHtml),
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await onSaveSlide(sampleSlide);
      showToast('สร้างสไลด์ตัวอย่างเรียบร้อยแล้ว กด "เริ่มนำเสนอ" ได้เลย');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDownloadSlideHtml = async (slide: HtmlSlide) => {
    setHubError('');
    setLoadingSlideId(slide.id);
    setLoadingAction('download');
    try {
      const fullHtml = await resolveSlideHtml(slide);
      const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const rawName = (slide.fileName || slide.title || 'slides').replace(/[\\/:*?"<>|]/g, '_');
      link.download = rawName.toLowerCase().endsWith('.html') || rawName.toLowerCase().endsWith('.htm')
        ? rawName
        : `${rawName}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setHubError('ไม่สามารถดาวน์โหลดไฟล์สไลด์ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setLoadingSlideId(null);
      setLoadingAction(null);
    }
  };

  const handleToggleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await stageRef.current.requestFullscreen();
        iframeRef.current?.focus();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be restricted by parent iframe policy; ignore silently
    }
  };

  const handleCloseStage = async () => {
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
    setPresentingSlide(null);
  };

  return (
    <div className="space-y-6">
      {/* Feedback Toast */}
      {toastMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-xs animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {hubError && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{hubError}</span>
          </div>
          <button
            onClick={() => setHubError('')}
            className="p-1 rounded-lg hover:bg-rose-100 text-rose-700"
            aria-label="ปิดข้อความแจ้งเตือน"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Workspace Control Toolbar (Open to everyone, No PIN lock) */}
      <div className="p-4 sm:p-5 rounded-3xl bg-white/85 backdrop-blur-md border border-[#1E223D]/10 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#1E223D] text-[#E6D5B7] flex items-center justify-center shrink-0 shadow-sm">
            <Presentation className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#1E223D]">
              คลังสไลด์นำเสนอ HTML (เปิดใช้งานทุกคน)
            </h3>
            <p className="text-xs text-[#4B5277]">
              อัปโหลดไฟล์ .html หรือวางโค้ดสไลด์จาก AI แล้วกดเริ่มนำเสนอได้ทันทีโดยไม่ต้องใช้รหัส PIN
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 sm:flex-initial min-w-[210px]">
            <Search className="w-4 h-4 text-[#4B5277] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาชื่อสไลด์ / ผู้นำเสนอ..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/12 text-xs sm:text-sm text-[#1E223D] placeholder:text-[#4B5277]/70 outline-none focus:border-[#F54F1B]"
            />
          </div>

          {/* Category Select */}
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/12 text-xs sm:text-sm font-medium text-[#1E223D] outline-none cursor-pointer"
            aria-label="กรองตามหมวดหมู่สไลด์"
          >
            <option value="all">ทุกหมวดหมู่ ({slides.length})</option>
            {categoriesAvailable.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {/* Primary Upload CTA */}
          <button
            onClick={openCreateModal}
            className="px-4 py-2.5 rounded-xl bg-[#F54F1B] hover:bg-[#e04514] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md shadow-[#F54F1B]/20 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>เพิ่ม / อัปโหลดสไลด์ HTML</span>
          </button>
        </div>
      </div>

      {/* Empty State vs Slides Grid */}
      {slides.length === 0 ? (
        <div className="py-16 px-6 text-center rounded-3xl bg-white/85 border border-[#1E223D]/10 space-y-4 shadow-xs">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#1E223D] text-[#E6D5B7] flex items-center justify-center shadow-sm">
            <FileCode2 className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h4 className="text-base sm:text-lg font-bold text-[#1E223D]">
              ยังไม่มีสไลด์ HTML ในคลังนำเสนอ
            </h4>
            <p className="text-xs sm:text-sm text-[#4B5277] max-w-lg mx-auto leading-relaxed">
              เริ่มต้นโดยอัปโหลดไฟล์ <span className="font-mono font-semibold">.html</span> หรือวางโค้ดสไลด์ที่ให้ AI สร้างไว้ หรือลองสร้างสไลด์ตัวอย่างเพื่อทดสอบโหมดนำเสนอเต็มหน้าจอ
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={openCreateModal}
              className="px-5 py-2.5 rounded-xl bg-[#F54F1B] hover:bg-[#e04514] text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              <span>อัปโหลดสไลด์ HTML</span>
            </button>
            <button
              onClick={handleCreateSampleSlide}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-[#1E223D] hover:bg-[#2A3159] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4 text-[#E6D5B7]" />
              <span>สร้างสไลด์ตัวอย่างเพื่อทดสอบ</span>
            </button>
          </div>
        </div>
      ) : filteredSlides.length === 0 ? (
        <div className="py-14 px-6 text-center rounded-3xl bg-white/85 border border-[#1E223D]/10 space-y-3 shadow-xs">
          <h4 className="text-base font-bold text-[#1E223D]">ไม่พบสไลด์ที่ตรงกับคำค้นหา</h4>
          <p className="text-xs text-[#4B5277]">ลองเปลี่ยนคำค้นหาหรือเลือกดูทุกหมวดหมู่</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
            }}
            className="px-4 py-2 rounded-xl bg-[#1E223D] text-white text-xs font-semibold hover:bg-[#2A3159] transition-colors"
          >
            แสดงสไลด์ทั้งหมด
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {filteredSlides.map((slide) => {
            const updatedLabel = new Date(slide.updatedAt).toLocaleDateString('th-TH', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            });

            return (
              <article
                key={slide.id}
                className="rounded-2xl bg-white/92 border border-[#1E223D]/10 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
              >
                {/* Card Body */}
                <div className="p-5 space-y-3">
                  {/* Quiet Metadata Row (No pill clutter, clean typographic separators) */}
                  <div className="flex items-center justify-between gap-2 text-xs text-[#4B5277]">
                    <span className="font-semibold text-[#F54F1B] truncate">{slide.category}</span>
                    <span className="tabular-nums shrink-0">{formatBytes(slide.byteSize)}</span>
                  </div>

                  {/* Title & Description */}
                  <div className="space-y-1.5">
                    <h4 className="text-base font-bold text-[#1E223D] leading-snug line-clamp-2">
                      {slide.title}
                    </h4>
                    <p className="text-xs text-[#4B5277] leading-relaxed line-clamp-2 min-h-[2.25rem]">
                      {slide.description || 'ไฟล์สไลด์นำเสนอ HTML พร้อมใช้งานสำหรับโหมดเต็มหน้าจอ'}
                    </p>
                  </div>

                  {/* Footer Info Line */}
                  <div className="pt-2 border-t border-[#1E223D]/8 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#4B5277]">
                    <span>{slide.presenter || 'กลุ่มงานเภสัชกรรมฯ'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{updatedLabel}</span>
                    {slide.fileName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono truncate max-w-[140px]">{slide.fileName}</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Card Actions Footer */}
                <div className="px-5 py-3.5 bg-[#F9F5EE] border-t border-[#1E223D]/8 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handlePresentSlide(slide)}
                    disabled={loadingSlideId === slide.id}
                    className="px-4 py-2 rounded-xl bg-[#F54F1B] hover:bg-[#e04514] disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {loadingSlideId === slide.id && loadingAction === 'present'
                        ? 'กำลังโหลด...'
                        : 'เริ่มนำเสนอ'}
                    </span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleDownloadSlideHtml(slide)}
                      disabled={loadingSlideId === slide.id}
                      className="p-2 rounded-lg text-[#4B5277] hover:text-[#1E223D] hover:bg-white disabled:opacity-50 transition-colors"
                      title="ดาวน์โหลดไฟล์ .html"
                      aria-label={`ดาวน์โหลด ${slide.title}`}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openEditModal(slide)}
                      disabled={loadingSlideId === slide.id}
                      className="p-2 rounded-lg text-[#4B5277] hover:text-[#1E223D] hover:bg-white disabled:opacity-50 transition-colors"
                      title="แก้ไขข้อมูลหรือโค้ดสไลด์"
                      aria-label={`แก้ไข ${slide.title}`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={async () => {
                        if (confirm(`ต้องการลบสไลด์ "${slide.title}" ออกจากคลังหรือไม่?`)) {
                          await onDeleteSlide(slide.id);
                          showToast('ลบสไลด์เรียบร้อยแล้ว');
                        }
                      }}
                      className="p-2 rounded-lg text-[#4B5277] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      title="ลบสไลด์"
                      aria-label={`ลบ ${slide.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Upload / Paste / Edit HTML Slide Modal */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#1E223D]/60 backdrop-blur-md">
          <div className="w-full max-w-3xl max-h-[92vh] rounded-3xl bg-white border border-[#1E223D]/15 shadow-2xl flex flex-col overflow-hidden text-[#1E223D]">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#1E223D] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#F54F1B] flex items-center justify-center text-white shrink-0">
                  <FileCode2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    {editingSlideId ? 'แก้ไขสไลด์ HTML' : 'เพิ่มสไลด์นำเสนอ HTML'}
                  </h3>
                  <p className="text-xs text-[#E6D5B7]">
                    รองรับไฟล์ .html / .htm หรือโค้ด HTML จาก AI (ขนาดไม่เกิน 15 MB)
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsEditorOpen(false)}
                className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
              {formError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Source Mode Toggle: Upload File vs Paste Code */}
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="inline-flex p-1 rounded-xl bg-[#F4EFE6] border border-[#1E223D]/10">
                  <button
                    type="button"
                    onClick={() => setInputMode('file')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      inputMode === 'file'
                        ? 'bg-[#1E223D] text-white shadow-2xs'
                        : 'text-[#4B5277] hover:text-[#1E223D]'
                    }`}
                  >
                    อัปโหลดไฟล์ .html
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode('code')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      inputMode === 'code'
                        ? 'bg-[#1E223D] text-white shadow-2xs'
                        : 'text-[#4B5277] hover:text-[#1E223D]'
                    }`}
                  >
                    วาง / แก้ไขโค้ด HTML
                  </button>
                </div>

                {htmlContent.trim() && (
                  <button
                    type="button"
                    onClick={() => setShowEditorPreview((prev) => !prev)}
                    className="px-3 py-1.5 rounded-xl bg-[#F4EFE6] hover:bg-[#E6D5B7] text-[#1E223D] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#F54F1B]" />
                    <span>{showEditorPreview ? 'ซ่อนตัวอย่างสไลด์' : 'ดูตัวอย่างก่อนบันทึก'}</span>
                  </button>
                )}
              </div>

              {/* File Upload Dropzone */}
              {inputMode === 'file' ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) processHtmlFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`p-6 rounded-2xl border-2 border-dashed text-center cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-[#F54F1B] bg-[#FFF5F2]'
                      : 'border-[#1E223D]/20 bg-[#F9F5EE] hover:border-[#F54F1B]/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".html,.htm,text/html"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) processHtmlFile(file);
                    }}
                  />
                  <Upload className="w-8 h-8 mx-auto text-[#F54F1B] mb-2" />
                  <p className="text-sm font-bold text-[#1E223D]">
                    {fileName ? `ไฟล์ที่เลือก: ${fileName}` : 'คลิกเพื่อเลือกไฟล์ .html หรือลากไฟล์มาวางที่นี่'}
                  </p>
                  <p className="text-xs text-[#4B5277] mt-1 tabular-nums">
                    {htmlContent
                      ? `พร้อมบันทึก · ขนาด ${formatBytes(currentByteSize)} / ${formatBytes(MAX_HTML_SIZE)}`
                      : 'รองรับไฟล์ HTML สไลด์จาก AI (สูงสุด 15 MB ต่อเรื่อง)'}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-semibold text-[#1E223D]">โค้ด HTML ของสไลด์ *</label>
                    <span
                      className={`tabular-nums font-medium ${
                        isOverSizeLimit ? 'text-rose-600' : 'text-[#4B5277]'
                      }`}
                    >
                      {formatBytes(currentByteSize)} / {formatBytes(MAX_HTML_SIZE)}
                    </span>
                  </div>
                  <textarea
                    rows={7}
                    value={htmlContent}
                    onChange={(e) => {
                      const next = e.target.value;
                      setHtmlContent(next);
                      if (!title.trim()) {
                        const detected = extractTitleFromHtml(next);
                        if (detected) setTitle(detected);
                      }
                    }}
                    placeholder="<!doctype html><html>... วางโค้ด HTML ที่ AI สร้างให้ที่นี่ ...</html>"
                    className="w-full p-3 rounded-xl bg-[#F9F5EE] border border-[#1E223D]/15 font-mono text-xs text-[#1E223D] outline-none focus:border-[#F54F1B]"
                  />
                </div>
              )}

              {/* Live Sandboxed Preview Inside Modal */}
              {showEditorPreview && htmlContent.trim() && (
                <div className="rounded-2xl overflow-hidden border border-[#1E223D]/15 bg-[#1E223D] aspect-video">
                  <iframe
                    srcDoc={htmlContent}
                    sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
                    title="ตัวอย่างสไลด์ HTML"
                    className="w-full h-full border-0 bg-white"
                  />
                </div>
              )}

              {/* Metadata Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">
                    ชื่อเรื่องสไลด์ *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="เช่น รายงานตัวชี้วัดงานเภสัชกรรมคลินิก Q1"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">หมวดหมู่</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  >
                    {SLIDE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">
                    ผู้นำเสนอ / ผู้จัดทำ
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={presenter}
                    onChange={(e) => setPresenter(e.target.value)}
                    placeholder="เช่น ภก. ... หรือ กลุ่มงานเภสัชกรรมฯ"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#1E223D]">
                    คำอธิบายสั้น (ไม่บังคับ)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="สรุปหัวข้อหรือรายละเอียดเพิ่มเติมสำหรับทีมงาน"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#1E223D]/15 text-xs sm:text-sm outline-none focus:border-[#F54F1B]"
                  />
                </div>
              </div>

              {/* Form Footer Actions */}
              <div className="pt-3 border-t border-[#1E223D]/10 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEditorOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-[#F4EFE6] hover:bg-[#E6D5B7] text-[#1E223D] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSaving || isOverSizeLimit || !htmlContent.trim()}
                  className="px-5 py-2.5 rounded-xl bg-[#F54F1B] hover:bg-[#e04514] disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-2 shadow-md transition-colors whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSaving ? 'กำลังบันทึก...' : 'บันทึกสไลด์ลงคลัง'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Presentation Stage Modal (Fullscreen-Ready Isolated Sandbox) */}
      {presentingSlide && (
        <div
          ref={stageRef}
          className="fixed inset-0 z-50 bg-[#0F1223] flex flex-col overflow-hidden"
        >
          {/* Presenter Control Bar */}
          {!hideStageBar ? (
            <div className="px-4 py-2.5 bg-[#1E223D] border-b border-white/10 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#F54F1B] flex items-center justify-center shrink-0">
                  <Presentation className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold truncate">
                    {presentingSlide.title}
                  </h3>
                  <p className="text-[11px] text-[#E6D5B7]/85 truncate">
                    {presentingSlide.presenter || 'กลุ่มงานเภสัชกรรมฯ'} · คลิกบนสไลด์เพื่อใช้ปุ่มลูกศรเลื่อนหน้า
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => handleDownloadSlideHtml(presentingSlide)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  title="ดาวน์โหลดไฟล์ .html"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ดาวน์โหลด .html</span>
                </button>

                <button
                  onClick={() => setHideStageBar(true)}
                  className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  title="ซ่อนแถบด้านบนระหว่างนำเสนอ"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">ซ่อนแถบ</span>
                </button>

                <button
                  onClick={handleToggleFullscreen}
                  className="px-3.5 py-1.5 rounded-lg bg-[#F54F1B] hover:bg-[#e04514] text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>ออกจากเต็มหน้าจอ</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>เต็มหน้าจอ</span>
                    </>
                  )}
                </button>

                <button
                  onClick={handleCloseStage}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-rose-600 text-white text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <X className="w-4 h-4" />
                  <span>ปิด</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setHideStageBar(false)}
              className="fixed top-3 right-3 z-50 px-3 py-1.5 rounded-lg bg-[#1E223D]/80 hover:bg-[#1E223D] text-white/90 border border-white/15 text-xs font-medium backdrop-blur-md transition-colors"
            >
              แสดงแถบควบคุม
            </button>
          )}

          {/* Isolated HTML Slide Viewport */}
          <div className="flex-1 bg-black relative">
            <iframe
              ref={iframeRef}
              srcDoc={presentingSlide.htmlContent}
              sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"
              allowFullScreen
              title={presentingSlide.title}
              className="w-full h-full border-0 bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
