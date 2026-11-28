'use client';

import { useState, useEffect, useRef } from 'react';

interface VisorComprobanteModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string | null;
  titulo?: string;
  loading?: boolean;
  error?: string | null;
}

export default function VisorComprobanteModal({
  isOpen,
  onClose,
  imageUrl,
  titulo = 'Comprobante',
  loading = false,
  error = null,
}: VisorComprobanteModalProps) {
  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Reset al abrir una nueva imagen
  useEffect(() => {
    if (isOpen) {
      setZoom(1);
      setRotation(0);
    }
  }, [isOpen, imageUrl]);

  // Cerrar con tecla Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.5, 4));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.5, 0.5));
  const handleZoomReset = () => setZoom(1);
  const handleRotate = () => setRotation((prev) => (prev + 90) % 360);

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (e.deltaY < 0) {
        handleZoomIn();
      } else {
        handleZoomOut();
      }
    }
  };

  const isPdf = imageUrl?.toLowerCase().includes('.pdf');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-2 sm:p-4 print:hidden animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative max-w-5xl w-full h-[92vh] bg-slate-900 rounded-3xl overflow-hidden shadow-2xl border border-slate-700 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra Superior de Control */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/80 text-white flex-wrap gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-2 w-2 rounded-full bg-sky-400"></span>
            <h3 className="text-sm font-bold truncate max-w-xs sm:max-w-md text-slate-100">
              {titulo}
            </h3>
          </div>

          {/* Controles de Zoom, Rotación y Pestaña */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {!isPdf && (
              <>
                {/* Botones de Nivel de Zoom Rápido */}
                <div className="flex items-center bg-slate-800/80 rounded-xl p-0.5 border border-slate-700 text-xs">
                  {[1, 1.5, 2, 3].map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setZoom(level)}
                      className={`px-2 py-1 rounded-lg font-bold transition-colors ${
                        zoom === level
                          ? 'bg-sky-500 text-white shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-slate-700'
                      }`}
                    >
                      {level}x
                    </button>
                  ))}
                </div>

                {/* Zoom In / Out / Reset */}
                <div className="flex items-center bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
                  <button
                    type="button"
                    onClick={handleZoomOut}
                    disabled={zoom <= 0.5}
                    title="Alejar (-)"
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg disabled:opacity-40 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomReset}
                    title="Restablecer (1x)"
                    className="px-2 py-1 text-xs font-mono font-bold text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
                  >
                    {Math.round(zoom * 100)}%
                  </button>
                  <button
                    type="button"
                    onClick={handleZoomIn}
                    disabled={zoom >= 4}
                    title="Acercar (+)"
                    className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg disabled:opacity-40 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                  </button>
                </div>

                {/* Rotar */}
                <button
                  type="button"
                  onClick={handleRotate}
                  title="Girar 90°"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition-colors"
                >
                  <svg className="w-4 h-4 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                  </svg>
                  <span className="hidden sm:inline">Girar</span>
                </button>
              </>
            )}

            {/* Abrir en Pestaña Nueva */}
            {imageUrl && (
              <a
                href={imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir imagen original en nueva pestaña"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition-colors"
              >
                <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
                <span className="hidden sm:inline">Original</span>
              </a>
            )}

            {/* Cerrar */}
            <button
              type="button"
              onClick={onClose}
              className="text-white hover:text-red-400 bg-white/10 hover:bg-white/20 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ml-1"
            >
              ✕ Cerrar
            </button>
          </div>
        </div>

        {/* Área de Visualización */}
        <div
          ref={containerRef}
          onWheel={handleWheel}
          className="flex-1 overflow-auto bg-black flex items-center justify-center p-4 select-none relative"
        >
          {loading && (
            <div className="flex flex-col items-center gap-2 text-slate-400 text-xs font-medium animate-pulse">
              <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin"></div>
              <span>Cargando comprobante en alta resolución...</span>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-red-950/80 border border-red-800 text-red-200 text-xs font-bold text-center max-w-md">
              ✕ {error}
            </div>
          )}

          {!loading && !error && imageUrl && (
            isPdf ? (
              <iframe
                src={imageUrl}
                title={titulo}
                className="w-full h-full rounded-xl border border-slate-700 bg-white"
              />
            ) : (
              <div
                className="transition-transform duration-150 ease-out flex items-center justify-center min-w-full min-h-full"
                style={{
                  transform: `scale(${zoom}) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                }}
              >
                <img
                  src={imageUrl}
                  alt={titulo}
                  draggable={false}
                  className="max-h-[80vh] max-w-full object-contain rounded-lg shadow-2xl transition-all"
                />
              </div>
            )
          )}
        </div>

        {/* Barra Inferior informativa */}
        {!isPdf && (
          <div className="px-4 py-2 bg-slate-950/60 border-t border-slate-800 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Usa <strong>Ctrl + Rueda</strong> o los botones para hacer zoom • Puedes arrastrar para desplazarte</span>
            <span className="font-mono text-slate-300">Zoom: {Math.round(zoom * 100)}% • Rotación: {rotation}°</span>
          </div>
        )}
      </div>
    </div>
  );
}
