import React, { useState, useEffect, useMemo } from 'react';
import {
  Megaphone,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Info,
  CheckCircle2,
  X,
  Plus,
  Pin,
  Trash2,
  Edit2,
  Maximize2,
  Download,
  Image as ImageIcon,
} from 'lucide-react';
import { Announcement } from '../types/portal';
import { isSafeImageUrl } from '../utils/imageCompression';

interface AnnouncementsBannerProps {
  announcements: Announcement[];
  isAdminUnlocked: boolean;
  onAddAnnouncement: () => void;
  onEditAnnouncement?: (announcement: Announcement) => void;
  onDeleteAnnouncement: (id: string) => void;
}

interface LightboxState {
  title: string;
  images: string[];
  index: number;
}

export const AnnouncementsBanner: React.FC<AnnouncementsBannerProps> = ({
  announcements,
  isAdminUnlocked,
  onAddAnnouncement,
  onEditAnnouncement,
  onDeleteAnnouncement,
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);

  const visibleAnnouncements = useMemo(() => {
    return announcements
      .filter((a) => !dismissedIds.includes(a.id))
      .sort((a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)));
  }, [announcements, dismissedIds]);

  useEffect(() => {
    if (!lightbox) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null);
      } else if (e.key === 'ArrowRight' && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null
        );
      } else if (e.key === 'ArrowLeft' && lightbox.images.length > 1) {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index - 1 + prev.images.length) % prev.images.length }
            : null
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightbox]);

  if (visibleAnnouncements.length === 0 && !isAdminUnlocked) {
    return null;
  }

  const handleDismiss = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setDismissedIds((prev) => [...prev, id]);
  };

  const handleDownloadImage = (url: string, title: string, index: number) => {
    const link = document.createElement('a');
    link.href = url;
    const safeName = (title || 'announcement').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
    const extMatch = url.match(/^data:image\/(webp|jpeg|jpg|png|gif);/i);
    const ext = extMatch
      ? extMatch[1].toLowerCase() === 'jpeg'
        ? 'jpg'
        : extMatch[1].toLowerCase()
      : 'png';
    link.download = `${safeName}_${index + 1}.${ext}`;
    if (!url.startsWith('data:')) {
      link.rel = 'noopener noreferrer';
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getBadgeStyle = (type: Announcement['type']) => {
    switch (type) {
      case 'urgent':
        return {
          icon: <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />,
          borderColor: 'border-rose-200',
          bg: 'bg-rose-50/90',
          text: 'text-rose-700',
          label: 'ด่วน / แจ้งเตือน',
        };
      case 'update':
        return {
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
          borderColor: 'border-emerald-200',
          bg: 'bg-emerald-50/90',
          text: 'text-emerald-700',
          label: 'อัปเดตระบบ',
        };
      case 'info':
      default:
        return {
          icon: <Info className="w-4 h-4 text-[#F54F1B] shrink-0" />,
          borderColor: 'border-[#D4BE9B]/50',
          bg: 'bg-[#F9F5EE]',
          text: 'text-[#1E223D]',
          label: 'ประกาศทั่วไป',
        };
    }
  };

  return (
    <>
      <div className="w-full rounded-2xl bg-white/75 backdrop-blur-xl border border-[#1E223D]/10 overflow-hidden shadow-xs transition-all duration-300">
        {/* Top Banner Header Bar */}
        <div
          onClick={() => setIsExpanded(!isExpanded)}
          className="px-4 py-3 sm:px-6 flex items-center justify-between cursor-pointer hover:bg-white/40 transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#F54F1B]/15 border border-[#F54F1B]/25 flex items-center justify-center text-[#F54F1B] shrink-0">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-[#1E223D] tracking-wide truncate">
                ประกาศ & ข้อความด่วน (Announcements)
              </span>
              <span className="text-xs text-[#4B5277] tabular-nums shrink-0">
                · {visibleAnnouncements.length} รายการ
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdminUnlocked && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onAddAnnouncement();
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1E223D] text-white hover:bg-[#2A3159] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เขียนประกาศ / ใส่รูป</span>
              </button>
            )}

            <button
              className="p-1.5 rounded-lg text-[#4B5277] hover:text-[#1E223D] transition-colors"
              aria-label="ย่อ/ขยายประกาศ"
            >
              {isExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Expanded List */}
        {isExpanded && (
          <div className="px-4 pb-4 sm:px-6 pt-2 space-y-3 border-t border-[#1E223D]/10">
            {visibleAnnouncements.length === 0 ? (
              <p className="text-xs text-[#4B5277] py-2 text-center">
                ยังไม่มีข้อความประกาศในขณะนี้
              </p>
            ) : (
              visibleAnnouncements.map((item) => {
                const style = getBadgeStyle(item.type);
                const validImages = (item.imageUrls || []).filter((url) => isSafeImageUrl(url));

                return (
                  <div
                    key={item.id}
                    className={`relative p-3.5 sm:p-4 rounded-xl ${style.bg} border ${style.borderColor} transition-all flex flex-col gap-3 shadow-2xs`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <div className="mt-0.5">{style.icon}</div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap mb-1 text-[11px] text-[#4B5277]">
                            <span className={`font-bold ${style.text}`}>{style.label}</span>
                            {item.isPinned && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-[#F54F1B] font-semibold">
                                  <Pin className="w-3 h-3" />
                                  <span>ปักหมุด</span>
                                </span>
                              </>
                            )}
                            {item.date && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{item.date}</span>
                              </>
                            )}
                            {validImages.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-medium text-[#1E223D]">
                                  <ImageIcon className="w-3 h-3 text-[#F54F1B]" />
                                  <span>{validImages.length} รูปภาพ</span>
                                </span>
                              </>
                            )}
                          </div>

                          <h4 className="text-sm sm:text-base font-bold text-[#1E223D]">
                            {item.title}
                          </h4>

                          {item.content && (
                            <p className="text-xs sm:text-sm text-[#4B5277] mt-1 leading-relaxed whitespace-pre-line">
                              {item.content}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 self-end sm:self-start shrink-0">
                        {isAdminUnlocked && onEditAnnouncement && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditAnnouncement(item);
                            }}
                            className="p-1.5 rounded-lg text-[#4B5277] hover:text-[#1E223D] hover:bg-white/80 transition-colors"
                            title="แก้ไขประกาศ / รูปภาพ"
                            aria-label={`แก้ไขประกาศ ${item.title}`}
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isAdminUnlocked && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`ต้องการลบประกาศ "${item.title}" หรือไม่?`)) {
                                onDeleteAnnouncement(item.id);
                              }
                            }}
                            className="p-1.5 rounded-lg text-[#4B5277] hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            title="ลบประกาศนี้"
                            aria-label={`ลบประกาศ ${item.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={(e) => handleDismiss(item.id, e)}
                          className="p-1.5 rounded-lg text-[#4B5277] hover:text-[#1E223D] hover:bg-[#1E223D]/5 transition-colors"
                          title="ซ่อนข้อความนี้"
                          aria-label={`ซ่อนประกาศ ${item.title}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Attached Poster / Notice Images */}
                    {validImages.length > 0 && (
                      <div
                        className={`pl-0 sm:pl-7 grid gap-3 ${
                          validImages.length === 1
                            ? 'grid-cols-1 max-w-md'
                            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                        }`}
                      >
                        {validImages.map((imgUrl, idx) => {
                          const imgKey = `${item.id}_${idx}`;
                          const isBroken = Boolean(failedImages[imgKey]);

                          return (
                            <button
                              key={imgKey}
                              type="button"
                              onClick={() =>
                                setLightbox({
                                  title: item.title,
                                  images: validImages,
                                  index: idx,
                                })
                              }
                              className="group relative rounded-xl overflow-hidden border border-[#1E223D]/12 bg-white/95 hover:border-[#F54F1B]/60 hover:shadow-md transition-all text-left"
                            >
                              {isBroken ? (
                                <div className="h-44 flex flex-col items-center justify-center gap-2 p-4 text-center bg-[#F4EFE6] text-[#4B5277]">
                                  <ImageIcon className="w-6 h-6 text-[#1E223D]/40" />
                                  <span className="text-xs font-medium">
                                    ไม่สามารถโหลดรูปภาพได้
                                  </span>
                                </div>
                              ) : (
                                <>
                                  <img
                                    src={imgUrl}
                                    alt={`${item.title} - รูปที่ ${idx + 1}`}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedImages((prev) => ({ ...prev, [imgKey]: true }))
                                    }
                                    className="w-full max-h-80 object-contain mx-auto bg-white p-1.5 transition-transform duration-200 group-hover:scale-[1.01]"
                                  />
                                  <div className="px-3 py-1.5 border-t border-[#1E223D]/8 bg-[#F9F5EE]/90 flex items-center justify-between text-[11px] text-[#4B5277]">
                                    <span className="font-medium text-[#1E223D]">
                                      {validImages.length > 1
                                        ? `ภาพที่ ${idx + 1} / ${validImages.length}`
                                        : 'ภาพประกาศ'}
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-semibold text-[#F54F1B]">
                                      <Maximize2 className="w-3 h-3" />
                                      <span>คลิกดูภาพใหญ่</span>
                                    </span>
                                  </div>
                                </>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Fullscreen Image Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-[#0F1223]/92 backdrop-blur-md flex flex-col p-3 sm:p-6"
        >
          {/* Top Lightbox Controls */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-4 pb-3 text-white shrink-0"
          >
            <div className="min-w-0">
              <h4 className="text-sm sm:text-base font-bold truncate">{lightbox.title}</h4>
              {lightbox.images.length > 1 && (
                <p className="text-xs text-[#E6D5B7] tabular-nums">
                  รูปที่ {lightbox.index + 1} จาก {lightbox.images.length}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  handleDownloadImage(
                    lightbox.images[lightbox.index],
                    lightbox.title,
                    lightbox.index
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-white/12 hover:bg-white/22 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>บันทึกรูป</span>
              </button>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-rose-600 text-white transition-colors"
                aria-label="ปิดรูปภาพ"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Lightbox Image Viewport */}
          <div className="flex-1 min-h-0 relative flex items-center justify-center">
            {lightbox.images.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightbox((prev) =>
                    prev
                      ? {
                          ...prev,
                          index: (prev.index - 1 + prev.images.length) % prev.images.length,
                        }
                      : null
                  );
                }}
                className="absolute left-1 sm:left-3 z-10 p-2.5 rounded-full bg-[#1E223D]/80 hover:bg-[#F54F1B] text-white border border-white/15 transition-colors"
                aria-label="รูปก่อนหน้า"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <img
              onClick={(e) => e.stopPropagation()}
              src={lightbox.images[lightbox.index]}
              alt={`${lightbox.title} - รูปที่ ${lightbox.index + 1}`}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-full object-contain rounded-xl shadow-2xl bg-white"
            />

            {lightbox.images.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightbox((prev) =>
                    prev ? { ...prev, index: (prev.index + 1) % prev.images.length } : null
                  );
                }}
                className="absolute right-1 sm:right-3 z-10 p-2.5 rounded-full bg-[#1E223D]/80 hover:bg-[#F54F1B] text-white border border-white/15 transition-colors"
                aria-label="รูปถัดไป"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
