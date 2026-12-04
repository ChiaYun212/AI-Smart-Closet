import { useEffect, useState } from 'react';
import { Maximize2, Shirt, X } from 'lucide-react';

interface GarmentImageLightboxConfig {
  originalSrc?: string;
  title?: string;
  subtitle?: string;
}

interface GarmentImageProps {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  lightbox?: GarmentImageLightboxConfig | boolean;
}

export function GarmentImage({
  src,
  alt,
  className = '',
  imgClassName = '',
  lightbox = false,
}: GarmentImageProps) {
  const [hasError, setHasError] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [naturalDims, setNaturalDims] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [lightboxDims, setLightboxDims] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const lightboxConfig: GarmentImageLightboxConfig | null =
    typeof lightbox === 'object' ? lightbox : lightbox ? {} : null;
  const fullSrc = lightboxConfig?.originalSrc?.trim() || src;

  useEffect(() => {
    setHasError(false);
    setNaturalDims(null);
  }, [src]);

  useEffect(() => {
    setLightboxDims(null);
  }, [fullSrc]);

  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsLightboxOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isLightboxOpen]);

  if (!src || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F5F2EC] text-[#8B7E71] p-3 text-center ${className}`}
      >
        <Shirt className="w-6 h-6 stroke-[1.5] mb-1.5 opacity-70" />
        <span className="text-[11px] leading-relaxed line-clamp-2">{alt}</span>
      </div>
    );
  }

  const imageEl = (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={(e) => {
        setNaturalDims({
          width: e.currentTarget.naturalWidth,
          height: e.currentTarget.naturalHeight,
        });
      }}
      onError={() => setHasError(true)}
      className={`max-w-full max-h-full w-auto h-auto object-contain block ${imgClassName}`}
    />
  );

  return (
    <>
      {lightboxConfig ? (
        <button
          type="button"
          onClick={() => setIsLightboxOpen(true)}
          aria-label={`查看 ${alt} 完整原始照片`}
          className={`group relative flex items-center justify-center bg-[#F5F2EC] overflow-hidden cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23201D] ${className}`}
        >
          {imageEl}
          <span
            aria-hidden="true"
            className="absolute bottom-1.5 right-1.5 p-1 rounded-md bg-[#23201D]/65 text-[#FAF8F5] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity"
          >
            <Maximize2 className="w-3 h-3" />
          </span>
        </button>
      ) : (
        <div
          className={`flex items-center justify-center bg-[#F5F2EC] overflow-hidden ${className}`}
        >
          {imageEl}
        </div>
      )}

      {isLightboxOpen && lightboxConfig && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxConfig.title || alt}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsLightboxOpen(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#23201D]/75 backdrop-blur-xs p-4 sm:p-6"
        >
          <div className="bg-[#FAF8F5] border border-[#E7E2DA] rounded-2xl max-w-4xl max-h-[92vh] w-full flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-[#E7E2DA] flex items-center justify-between gap-4 bg-[#FAF8F5]">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#23201D] truncate">
                  {lightboxConfig.title || alt}
                </h2>
                <p className="text-[11px] text-[#7A7269] truncate mt-0.5">
                  {lightboxConfig.subtitle ? `${lightboxConfig.subtitle} · ` : ''}
                  完整保留原始照片
                  {(lightboxDims || naturalDims)
                    ? `（${(lightboxDims || naturalDims)!.width} × ${(lightboxDims || naturalDims)!.height}）`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label="關閉原始照片檢視"
                className="p-1.5 text-[#6E675F] hover:text-[#23201D] hover:bg-[#EFEAE2] rounded-lg transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 bg-[#F3EFEA] p-4 sm:p-6 flex items-center justify-center overflow-auto">
              <img
                src={fullSrc}
                alt={`${alt} 完整原始照片`}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  setLightboxDims({
                    width: e.currentTarget.naturalWidth,
                    height: e.currentTarget.naturalHeight,
                  });
                }}
                className="max-w-full max-h-[76vh] w-auto h-auto object-contain block"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
