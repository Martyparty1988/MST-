import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Table, TableStatus } from '../types';
import { Crosshair, Hand, Paintbrush, AlertTriangle, MessageSquare, RotateCcw, X, Check } from 'lucide-react';

interface CanvasMapProps {
  tables: Table[];
  onTableClick: (tableId: string) => void;
  onTableUpdate?: (tableId: string, status: TableStatus) => void;
  onAddNote?: (tableId: string, note: string) => void;
  highContrast?: boolean;
}

type InteractionMode = 'move' | 'paint_complete' | 'paint_issue';

const CanvasMap: React.FC<CanvasMapProps> = ({ tables, onTableClick, onTableUpdate, onAddNote, highContrast = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 50, y: 50 }); 
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [lastTouchDistance, setLastTouchDistance] = useState<number | null>(null);
  
  // Context Menu State
  const [contextMenu, setContextMenu] = useState<{x: number, y: number, tableId: string} | null>(null);
  
  // Interaction Mode State
  const [mode, setMode] = useState<InteractionMode>('move');
  const touchedTablesRef = useRef<Set<string>>(new Set());

  // Constants for drawing
  const TABLE_WIDTH = 45;
  const TABLE_HEIGHT = 25;
  const GAP = 15;

  const vibrate = () => {
      if (navigator.vibrate) navigator.vibrate(10);
  };

  const drawCheckmark = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(x + size * 0.2, y + size * 0.5);
    ctx.lineTo(x + size * 0.45, y + size * 0.8);
    ctx.lineTo(x + size * 0.8, y + size * 0.2);
    ctx.strokeStyle = color; 
    ctx.lineWidth = 3; 
    ctx.stroke();
  };

  const drawExclamation = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) => {
    ctx.fillStyle = color;
    if (highContrast) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + size * 0.3, y + size * 0.3);
        ctx.lineTo(x + size * 0.7, y + size * 0.7);
        ctx.moveTo(x + size * 0.7, y + size * 0.3);
        ctx.lineTo(x + size * 0.3, y + size * 0.7);
        ctx.stroke();
    } else {
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(x + size / 2, y + size * 0.8, size * 0.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(x + size * 0.4, y + size * 0.15, size * 0.2, size * 0.5, 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
  };

  const draw = useCallback((exportMode = false) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Background Color
    if (highContrast || exportMode) {
        ctx.fillStyle = '#ffffff'; 
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    } else {
        // Dark Theme Background
        ctx.fillStyle = '#020617'; 
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Grid Style
    const gridSize = 50 * scale;
    if (highContrast) {
        ctx.strokeStyle = 'rgba(0,0,0,0.1)';
        ctx.lineWidth = 1;
    } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.05)'; // Faint white grid
        ctx.lineWidth = 1;
    }

    // Draw Grid
    ctx.beginPath();
    for (let x = (offset.x % gridSize); x < canvas.width; x += gridSize) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
    }
    for (let y = (offset.y % gridSize); y < canvas.height; y += gridSize) {
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
    }
    ctx.stroke();

    ctx.save();
    ctx.translate(offset.x, offset.y);
    ctx.scale(scale, scale);

    tables.forEach((table) => {
      const drawX = table.x * (TABLE_WIDTH + GAP);
      const drawY = table.y * (TABLE_HEIGHT + GAP);

      let fillColor = '#000000';
      let strokeColor = '#94a3b8';
      let shadowColor = 'transparent';
      let textColor = '#64748b';

      // Highlight selected table for context menu
      if (contextMenu && contextMenu.tableId === table.id) {
          strokeColor = '#3B82F6'; // Blue highlight
          shadowColor = 'rgba(59, 130, 246, 0.5)';
      }

      if (highContrast) {
          // --- SUNLIGHT MODE STYLES ---
          textColor = '#000000';
          if (table.status === TableStatus.Completed) {
              fillColor = '#000000'; 
              strokeColor = '#000000';
              textColor = '#ffffff'; 
          } else if (table.status === TableStatus.Issue) {
              fillColor = '#ffffff';
              strokeColor = '#dc2626'; 
          } else {
              fillColor = '#ffffff';
              strokeColor = contextMenu?.tableId === table.id ? '#2563EB' : '#000000';
          }
      } else {
          // --- DARK NEON THEME STYLES ---
          if (table.status === TableStatus.Completed) {
            fillColor = 'rgba(16, 185, 129, 0.2)'; // Neon Green Translucent
            strokeColor = '#10B981';
            shadowColor = 'rgba(16, 185, 129, 0.4)';
            textColor = '#10B981';
          } else if (table.status === TableStatus.Issue) {
            fillColor = 'rgba(244, 63, 94, 0.2)'; // Neon Red Translucent
            strokeColor = '#F43F5E'; 
            shadowColor = 'rgba(244, 63, 94, 0.4)';
            textColor = '#F43F5E';
          } else {
            // Pending
            fillColor = 'rgba(30, 41, 59, 0.5)'; // Dark Slate
            strokeColor = contextMenu?.tableId === table.id ? '#60A5FA' : '#475569'; // Slate border or Blue if selected
            textColor = '#64748b';
          }
      }

      // Glow effect for dark mode or selection
      if (!highContrast && (table.status !== TableStatus.Pending || contextMenu?.tableId === table.id)) {
          ctx.shadowColor = contextMenu?.tableId === table.id ? '#3B82F6' : strokeColor;
          ctx.shadowBlur = 10;
      } else {
          ctx.shadowBlur = 0;
      }

      // Main Rect
      ctx.fillStyle = fillColor;
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = highContrast ? 2 : 1.5;
      
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(drawX, drawY, TABLE_WIDTH, TABLE_HEIGHT, highContrast ? 0 : 6); 
      } else {
        ctx.rect(drawX, drawY, TABLE_WIDTH, TABLE_HEIGHT);
      }
      ctx.fill();
      ctx.stroke();

      ctx.shadowBlur = 0; // Reset shadow for text

      // Label
      ctx.fillStyle = textColor;
      ctx.font = highContrast ? 'bold 12px monospace' : '600 10px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(table.type, drawX + 4, drawY + 4);

      // Icon
      if (table.status === TableStatus.Completed) {
         drawCheckmark(ctx, drawX + TABLE_WIDTH - 16, drawY + TABLE_HEIGHT - 16, 14, highContrast ? '#ffffff' : '#10B981');
      } else if (table.status === TableStatus.Issue) {
         drawExclamation(ctx, drawX + TABLE_WIDTH - 16, drawY + TABLE_HEIGHT - 16, 14, highContrast ? '#dc2626' : '#F43F5E');
      } 
    });

    ctx.restore();
  }, [tables, scale, offset, highContrast, contextMenu]);

  useEffect(() => {
    draw();
  }, [draw]);

  // --- Logic for Paint Mode ---
  const checkCollisionAndPaint = (clientX: number, clientY: number) => {
    if (mode === 'move') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left - offset.x) / scale;
    const y = (clientY - rect.top - offset.y) / scale;

    const touchedTable = tables.find(t => {
      const tx = t.x * (TABLE_WIDTH + GAP);
      const ty = t.y * (TABLE_HEIGHT + GAP);
      return (
        x >= tx &&
        x <= tx + TABLE_WIDTH &&
        y >= ty &&
        y <= ty + TABLE_HEIGHT
      );
    });

    if (touchedTable && onTableUpdate) {
        if (touchedTablesRef.current.has(touchedTable.id)) return;
        
        const targetStatus = mode === 'paint_complete' ? TableStatus.Completed : TableStatus.Issue;
        
        if (touchedTable.status !== targetStatus) {
            touchedTablesRef.current.add(touchedTable.id);
            onTableUpdate(touchedTable.id, targetStatus);
            vibrate(); 
        }
    }
  };

  // Mouse Events
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    // Close context menu if clicking elsewhere
    if (contextMenu) setContextMenu(null);

    if (mode === 'move') {
        setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
    } else {
        touchedTablesRef.current.clear();
        checkCollisionAndPaint(e.clientX, e.clientY);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;

    if (mode === 'move') {
        setOffset({
            x: e.clientX - dragStart.x,
            y: e.clientY - dragStart.y,
        });
    } else {
        checkCollisionAndPaint(e.clientX, e.clientY);
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    touchedTablesRef.current.clear();
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const zoomSensitivity = 0.001;
    const delta = -e.deltaY * zoomSensitivity;
    const newScale = Math.min(Math.max(scale + delta, 0.2), 5);
    setScale(newScale);
    // Close menu on zoom
    setContextMenu(null);
  };

  // Touch Events (Pinch to Zoom or Paint)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (contextMenu) setContextMenu(null);
    if (e.touches.length === 1) {
        setIsDragging(true);
        if (mode === 'move') {
            setDragStart({ x: e.touches[0].clientX - offset.x, y: e.touches[0].clientY - offset.y });
        } else {
            touchedTablesRef.current.clear();
            checkCollisionAndPaint(e.touches[0].clientX, e.touches[0].clientY);
        }
    } else if (e.touches.length === 2) {
        setIsDragging(false); 
        const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
        );
        setLastTouchDistance(dist);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDragging) {
        if (mode === 'move') {
            setOffset({
                x: e.touches[0].clientX - dragStart.x,
                y: e.touches[0].clientY - dragStart.y,
            });
        } else {
            if(e.cancelable) e.preventDefault(); 
            checkCollisionAndPaint(e.touches[0].clientX, e.touches[0].clientY);
        }
    } else if (e.touches.length === 2 && lastTouchDistance) {
        const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
        );
        
        const delta = dist - lastTouchDistance;
        const zoomFactor = delta * 0.005; 
        const newScale = Math.min(Math.max(scale + zoomFactor, 0.2), 5);
        
        setScale(newScale);
        setLastTouchDistance(dist);
        setContextMenu(null);
    }
  };

  const handleTouchEnd = () => {
    setIsDragging(false);
    setLastTouchDistance(null);
    touchedTablesRef.current.clear();
  };

  const handleClick = (e: React.MouseEvent) => {
    if (isDragging) return; 
    
    // In 'move' mode, we open the context menu instead of directly toggling
    if (mode === 'move') {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const rect = canvas.getBoundingClientRect();
        const clickX = (e.clientX - rect.left - offset.x) / scale;
        const clickY = (e.clientY - rect.top - offset.y) / scale;

        const clickedTable = tables.find(t => {
          const tx = t.x * (TABLE_WIDTH + GAP);
          const ty = t.y * (TABLE_HEIGHT + GAP);
          return (
            clickX >= tx &&
            clickX <= tx + TABLE_WIDTH &&
            clickY >= ty &&
            clickY <= ty + TABLE_HEIGHT
          );
        });

        if (clickedTable) {
            // Calculate screen coordinates for the menu
            const drawX = clickedTable.x * (TABLE_WIDTH + GAP);
            const drawY = clickedTable.y * (TABLE_HEIGHT + GAP);
            
            // Position relative to the container
            const menuX = offset.x + (drawX * scale) + (TABLE_WIDTH * scale) / 2;
            const menuY = offset.y + (drawY * scale);

            setContextMenu({
                x: menuX,
                y: menuY - 10, // Just above the table
                tableId: clickedTable.id
            });
            
            // Haptic feedback
            vibrate();
        }
    }
  };

  const handleMenuAction = (action: 'pending' | 'issue' | 'note') => {
      if (!contextMenu || !onTableUpdate) return;
      
      if (action === 'pending') {
          onTableUpdate(contextMenu.tableId, TableStatus.Pending);
      } else if (action === 'issue') {
          onTableUpdate(contextMenu.tableId, TableStatus.Issue);
      } else if (action === 'note') {
          if (onAddNote) {
              const note = prompt("Zadejte poznámku ke stolu:");
              if (note) onAddNote(contextMenu.tableId, note);
          } else {
              alert("Funkce poznámek není dostupná.");
          }
      }
      setContextMenu(null);
  };

  const resetView = () => {
      setScale(1);
      setOffset({x: 50, y: 50});
      setContextMenu(null);
  };

  const handleGPSCenter = () => {
      const firstPending = tables.find(t => t.status === TableStatus.Pending);
      if (firstPending && canvasRef.current) {
         const tx = firstPending.x * (TABLE_WIDTH + GAP);
         const ty = firstPending.y * (TABLE_HEIGHT + GAP);
         setOffset({
             x: (canvasRef.current.width / 2) - (tx * scale),
             y: (canvasRef.current.height / 2) - (ty * scale)
         });
         setContextMenu(null);
      } else {
         resetView();
      }
  };

  return (
    <div className={`relative w-full h-96 select-none overflow-hidden rounded-2xl border ${highContrast ? 'bg-white border-slate-900' : 'bg-slate-900 border-slate-700 shadow-2xl shadow-blue-900/10'}`}>
      
      {/* TOOLBAR - Centered Top */}
      <div className="absolute top-4 left-1/2 transform -translate-x-1/2 flex gap-1 bg-slate-900/80 backdrop-blur-md p-1.5 rounded-full shadow-lg border border-slate-700 z-20">
          <button 
            onClick={() => { setMode('move'); setContextMenu(null); }}
            className={`p-2.5 rounded-full transition-all ${mode === 'move' ? 'bg-blue-600 text-white shadow-[0_0_10px_rgba(37,99,235,0.5)]' : 'text-slate-400 hover:text-white hover:bg-white/10'}`}
          >
              <Hand size={18} />
          </button>
          <button 
            onClick={() => { setMode('paint_complete'); setContextMenu(null); }}
            className={`p-2.5 rounded-full transition-all ${mode === 'paint_complete' ? 'bg-emerald-500 text-white shadow-[0_0_10px_rgba(16,185,129,0.5)]' : 'text-slate-400 hover:text-white hover:bg-white/10'}`}
          >
              <Paintbrush size={18} />
          </button>
          <button 
            onClick={() => { setMode('paint_issue'); setContextMenu(null); }}
            className={`p-2.5 rounded-full transition-all ${mode === 'paint_issue' ? 'bg-rose-500 text-white shadow-[0_0_10px_rgba(244,63,94,0.5)]' : 'text-slate-400 hover:text-white hover:bg-white/10'}`}
          >
              <AlertTriangle size={18} />
          </button>
      </div>

      {/* Mode Indicator Overlay if Painting */}
      {mode !== 'move' && (
          <div className={`absolute top-0 left-0 w-full h-full pointer-events-none z-10 border-[4px] transition-colors opacity-40 ${mode === 'paint_complete' ? 'border-emerald-500' : 'border-rose-500'} rounded-2xl`}></div>
      )}

      {/* CONTEXT MENU POPUP */}
      {contextMenu && (
          <div 
            className="absolute z-50 flex flex-col bg-slate-900/90 backdrop-blur-xl border border-white/20 rounded-xl shadow-[0_0_20px_rgba(0,0,0,0.5)] overflow-hidden animate-fade-in"
            style={{ 
                left: contextMenu.x, 
                top: contextMenu.y,
                transform: 'translate(-50%, -100%)' // Center above the point
            }}
          >
              <div className="flex divide-x divide-white/10">
                  <button 
                    onClick={() => handleMenuAction('pending')}
                    className="p-3 text-slate-300 hover:bg-white/10 hover:text-white transition-colors flex flex-col items-center gap-1 min-w-[60px]"
                  >
                      <RotateCcw size={18} />
                      <span className="text-[9px] font-bold uppercase">Reset</span>
                  </button>
                  <button 
                    onClick={() => handleMenuAction('issue')}
                    className="p-3 text-rose-400 hover:bg-rose-900/40 hover:text-rose-200 transition-colors flex flex-col items-center gap-1 min-w-[60px]"
                  >
                      <AlertTriangle size={18} />
                      <span className="text-[9px] font-bold uppercase">Problém</span>
                  </button>
                  <button 
                    onClick={() => handleMenuAction('note')}
                    className="p-3 text-blue-400 hover:bg-blue-900/40 hover:text-blue-200 transition-colors flex flex-col items-center gap-1 min-w-[60px]"
                  >
                      <MessageSquare size={18} />
                      <span className="text-[9px] font-bold uppercase">Info</span>
                  </button>
              </div>
              {/* Arrow Indicator */}
              <div className="w-3 h-3 bg-slate-900/90 border-r border-b border-white/20 absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 rotate-45"></div>
          </div>
      )}

      {/* Zoom Controls */}
      <div className="absolute top-4 right-4 flex flex-col gap-2 z-10">
        <button 
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition backdrop-blur-md border ${highContrast ? 'bg-white border-2 border-slate-900 text-black' : 'bg-slate-800/80 border-slate-600 text-slate-200 hover:bg-slate-700'}`}
            onClick={() => setScale(s => Math.min(s + 0.2, 5))}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
        </button>
        <button 
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition backdrop-blur-md border ${highContrast ? 'bg-white border-2 border-slate-900 text-black' : 'bg-slate-800/80 border-slate-600 text-slate-200 hover:bg-slate-700'}`}
            onClick={() => setScale(s => Math.max(s - 0.2, 0.2))}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
        </button>
        
        {/* GPS Button */}
        <button 
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition mt-2 backdrop-blur-md border ${highContrast ? 'bg-white border-2 border-slate-900 text-blue-600' : 'bg-blue-600/80 border-blue-500 text-white hover:bg-blue-600'}`}
            onClick={handleGPSCenter}
        >
           <Crosshair size={20} />
        </button>

        <button 
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition backdrop-blur-md border ${highContrast ? 'bg-white border-2 border-slate-900 text-black' : 'bg-slate-800/80 border-slate-600 text-slate-200 hover:bg-slate-700'}`}
            onClick={resetView}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 2v6h6"/><path d="M21 12A9 9 0 0 0 6 5.3L3 8"/><path d="M21 22v-6h-6"/><path d="M3 12a9 9 0 0 0 15 6.7l3-2.7"/></svg>
        </button>
      </div>

      <div className={`absolute bottom-4 left-4 px-3 py-1 rounded-lg text-xs font-mono shadow-lg pointer-events-none ${highContrast ? 'bg-white border border-slate-900 text-black' : 'bg-slate-900/80 border border-slate-700 text-slate-300'}`}>
          Scale: {Math.round(scale * 100)}%
      </div>

      <canvas
        ref={canvasRef}
        width={800}
        height={600}
        className="cursor-crosshair w-full h-full touch-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onClick={handleClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      />
    </div>
  );
};

export default CanvasMap;