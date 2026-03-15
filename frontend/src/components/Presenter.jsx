import { useRef, useEffect, useState, useCallback } from 'react'
import { 
    Zap, Hand, MousePointer2, LogOut, ChevronLeft, ChevronRight, 
    Square, Circle, Triangle, Minus, PenLine, Eraser, Trash2, Mouse
} from 'lucide-react'
import { Hands } from '@mediapipe/hands'
import { Camera } from '@mediapipe/camera_utils'

export default function Presenter({ slides, onBack }) {
    const videoRef = useRef(null)
    const canvasRef = useRef(null)
    const sidebarRef = useRef(null)
    const topbarRef = useRef(null)
    const [status, setStatus] = useState("AI Initializing...")

    // UI React State
    const [currentTool, setCurrentTool] = useState('pen')
    const [currentColor, setCurrentColor] = useState('#ef4444')
    const [currentThickness, setCurrentThickness] = useState(8)
    const [inputMode, setInputMode] = useState('pinch')
    const [hoveredId, setHoveredId] = useState(null)
    
    // API/Presentation State
    const [slideIndex, setSlideIndex] = useState(0)
    const [slideUrl, setSlideUrl] = useState(slides[0] || null)
    const [gesture, setGesture] = useState(null)

    // Game Loop State
    const gameState = useRef({
        annotations: [], 
        currentObject: null,
        isDrawing: false,
        lastGestureTime: 0,
        slideIndex: 0,
        cursorX: 0.5,
        cursorY: 0.5,
        pointerVisible: false,
        mode: 'pen',
        wasPinching: false,
        selectedId: null,
        dragStart: null,
        startPos: null,
        tool: 'pen',
        color: '#ef4444',
        thickness: 8,
        isResizing: false,
        inputMode: 'pinch',
        uiElements: {}, // id -> {x1, y1, x2, y2, onClick} 
        lastClickTime: 0,
        isOverUI: false
    })

    // SYNC UI -> AI LOOP
    useEffect(() => { gameState.current.tool = currentTool }, [currentTool])
    useEffect(() => { gameState.current.color = currentColor }, [currentColor])
    useEffect(() => { gameState.current.thickness = currentThickness }, [currentThickness])
    useEffect(() => { gameState.current.inputMode = inputMode }, [inputMode])

    useEffect(() => {
        gameState.current.slideIndex = slideIndex
        if (slides.length > 0) setSlideUrl(slides[slideIndex])
    }, [slideIndex, slides])

    // UI REGISTRATION
    const registerUI = useCallback((id, el, onClick) => {
        if (el) {
            const rect = el.getBoundingClientRect()
            gameState.current.uiElements[id] = {
                x1: rect.left / window.innerWidth,
                y1: rect.top / window.innerHeight,
                x2: rect.right / window.innerWidth,
                y2: rect.bottom / window.innerHeight,
                onClick
            }
        } else {
            delete gameState.current.uiElements[id]
        }
    }, [])

    useEffect(() => {
        const hands = new Hands({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        })
        hands.setOptions({
            maxNumHands: 1,
            modelComplexity: 1,
            minDetectionConfidence: 0.6,
            minTrackingConfidence: 0.6
        })
        hands.onResults(onResults)
        if (videoRef.current) {
            const camera = new Camera(videoRef.current, {
                onFrame: async () => {
                    if (videoRef.current) await hands.send({ image: videoRef.current })
                },
                width: 640,
                height: 480
            })
            camera.start()
            setStatus("Studio Hands Active")
        }
        return () => { try { hands.close() } catch (e) { } }
    }, [])

    // Unified Interaction Logic (Shared by Mouse & Hand)
    const handleInteraction = (cx, cy, isActive, isStart) => {
        const tool = gameState.current.tool
        if (isActive) {
            if (isStart || !gameState.current.isDrawing) {
                gameState.current.isDrawing = true; gameState.current.startPos = { x: cx, y: cy }
                if (tool === 'pen') gameState.current.currentObject = { type: 'pen', points: [{ x: cx, y: cy }], color: gameState.current.color, thickness: gameState.current.thickness }
                else if (['rect', 'circle', 'triangle', 'line'].includes(tool)) gameState.current.currentObject = { type: tool, start: { x: cx, y: cy }, end: { x: cx, y: cy }, color: gameState.current.color, thickness: gameState.current.thickness }
                else if (tool === 'select') beginSelectOrResize(cx, cy)
                else if (tool === 'eraser') eraseAt(cx, cy)
            } else {
                if (tool === 'pen' && gameState.current.currentObject) gameState.current.currentObject.points.push({ x: cx, y: cy })
                else if (['rect', 'circle', 'triangle', 'line'].includes(tool) && gameState.current.currentObject) gameState.current.currentObject.end = { x: cx, y: cy }
                else if (tool === 'select') handleSelectionDrag(cx, cy)
                else if (tool === 'eraser') eraseAt(cx, cy)
            }
        } else if (gameState.current.isDrawing) {
            gameState.current.isDrawing = false; commitObject()
        }
    }

    // MOUSE LISTENERS
    const handleMouseDown = (e) => {
        if (gameState.current.inputMode !== 'mouse') return
        const rect = canvasRef.current.getBoundingClientRect()
        const cx = (1 - (e.clientX - rect.left) / rect.width) // Mirror match
        const cy = (e.clientY - rect.top) / rect.height
        handleInteraction(cx, cy, true, true)
    }

    const handleMouseMove = (e) => {
        if (gameState.current.inputMode !== 'mouse' || !gameState.current.isDrawing) return
        const rect = canvasRef.current.getBoundingClientRect()
        const cx = (1 - (e.clientX - rect.left) / rect.width)
        const cy = (e.clientY - rect.top) / rect.height
        handleInteraction(cx, cy, true, false)
    }

    const handleMouseUp = () => {
        if (gameState.current.inputMode !== 'mouse') return
        handleInteraction(0, 0, false, false)
    }

    const onResults = (results) => {
        const canvas = canvasRef.current
        if (!canvas) return
        const ctx = canvas.getContext('2d'); const w = canvas.width; const h = canvas.height
        ctx.clearRect(0, 0, w, h)
        gameState.current.annotations.forEach((obj, idx) => {
            drawObject(ctx, obj, w, h, idx === gameState.current.selectedId)
        })
        if (gameState.current.currentObject) drawObject(ctx, gameState.current.currentObject, w, h, false)
        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            gameState.current.pointerVisible = true
            processHand(results.multiHandLandmarks[0], ctx, w, h)
        } else {
            gameState.current.pointerVisible = false; gameState.current.isDrawing = false; commitObject()
        }
    }

    const cursorRef = useRef(null)

    const processHand = (lm, ctx, w, h) => {
        const timeNow = Date.now()
        const wrist = lm[0]; const indexBase = lm[5]; const indexTip = lm[8]; const indexDip = lm[7]
        const thumbTip = lm[4]; const middleTip = lm[12]; const ringTip = lm[16]; const pinkyTip = lm[20]
        const handScale = Math.sqrt(Math.pow(wrist.x - indexBase.x, 2) + Math.pow(wrist.y - indexBase.y, 2))
        const getDist = (a, b) => Math.sqrt(Math.pow(a.x - b.x, 2) + Math.pow(a.y - b.y, 2))
        const pinchDist = getDist(indexTip, thumbTip) / handScale

        // Advanced UP checks
        const indexUp = indexTip.y < indexDip.y - 0.02
        const middleUp = middleTip.y < lm[11].y
        const thumbUp = thumbTip.y < lm[3].y
        const ringUp = ringTip.y < lm[15].y
        const pinkyUp = pinkyTip.y < lm[19].y

        let isActive = false
        if (gameState.current.inputMode === 'pinch') {
            // Refined Pinch - 0.4 start, 0.6 hold
            const threshold = gameState.current.wasPinching ? 0.6 : 0.4
            isActive = pinchDist < threshold
        } else {
            // Refined Point: Index must be UP, Middle/Ring must be DOWN (prevents noise from palm)
            isActive = indexUp && !middleUp && !ringUp
        }
        
        let rx = indexTip.x, ry = indexTip.y
        const sens = 1.3
        rx = (rx - 0.5) * sens + 0.5; ry = (ry - 0.5) * sens + 0.5
        rx = Math.max(0, Math.min(1, rx)); ry = Math.max(0, Math.min(1, ry))
        const alpha = 0.1
        gameState.current.cursorX += (rx - gameState.current.cursorX) * alpha
        gameState.current.cursorY += (ry - gameState.current.cursorY) * alpha
        const cx = gameState.current.cursorX; const cy = gameState.current.cursorY

        // HIT TESTING (Mirror handle: Landmark X is camera space, UI is screen space)
        let hitId = null
        const sx = (1 - cx) // Mirrored Screen X (0=Left, 1=Right)
        
        Object.entries(gameState.current.uiElements).forEach(([id, bounds]) => {
            if (sx >= bounds.x1 && sx <= bounds.x2 && cy >= bounds.y1 && cy <= bounds.y2) hitId = id
        })

        if (hitId !== hoveredId) setHoveredId(hitId)
        
        const cooldown = 1000; const notCool = timeNow - gameState.current.lastGestureTime < cooldown
        const clickCooldown = 400; const notClickCool = timeNow - gameState.current.lastClickTime < clickCooldown

        // GESTURE DETECTION (Universal - Works even over UI)
        if (!notCool && !isActive && !gameState.current.isDrawing) {
            const thumbY = thumbTip.y
            const wristY = wrist.y
            const indexMcpY = lm[5].y

            // THUMBS UP (Next Slide)
            if (thumbY < indexMcpY - 0.1 && thumbY < wristY - 0.12) {
                triggerGesture("NEXT")
            } 
            // THUMBS DOWN (Prev Slide)
            else if (thumbY > indexMcpY + 0.05 && (thumbY > wristY - 0.05 || thumbY > lm[17].y + 0.05)) {
                triggerGesture("PREV")
            }
        }

        // UPDATE GHOST CURSOR (DOM Layer for Z-Index)
        if (cursorRef.current) {
            const el = cursorRef.current
            el.style.left = `${(1 - cx) * 100}%`
            el.style.top = `${cy * 100}%`
            el.style.borderColor = hitId ? "white" : (isActive ? gameState.current.color : "cyan")
            el.style.backgroundColor = isActive ? (hitId ? "white" : gameState.current.color) : "transparent"
            el.style.transform = `translate(-50%, -50%) scale(${isActive ? 0.8 : 1.2})`
            el.style.boxShadow = isActive ? `0 0 20px ${hitId ? "white" : gameState.current.color}` : "none"
            el.style.opacity = gameState.current.pointerVisible ? "1" : "0"
        }

        if (hitId) {
            gameState.current.isOverUI = true
            if (isActive && !gameState.current.wasPinching && !notClickCool) {
                gameState.current.uiElements[hitId].onClick()
                gameState.current.lastClickTime = timeNow
                triggerSimpleFeedback(`SELECTED: ${hitId.split('_')[1]?.toUpperCase() || 'UI'}`)
            }
            gameState.current.wasPinching = isActive
            return // Skip drawing logic
        }

        // UNIFIED INTERACTION (HAND)
        handleInteraction(cx, cy, isActive, false)
    }

    const drawObject = (ctx, obj, w, h, isSelected) => {
        ctx.strokeStyle = obj.color; ctx.lineWidth = obj.thickness; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
        if (isSelected) {
            ctx.shadowBlur = 25; ctx.shadowColor = "#2563eb"
            ctx.setLineDash([8, 8]); ctx.strokeStyle = "#1d4ed8"; ctx.lineWidth = 3
        }
        const tx = (x) => (1 - x) * w; const ty = (y) => y * h
        if (obj.type === 'pen') {
            if (obj.points.length < 2) return
            ctx.beginPath(); ctx.moveTo(tx(obj.points[0].x), ty(obj.points[0].y))
            for (let i = 1; i < obj.points.length; i++) ctx.lineTo(tx(obj.points[i].x), ty(obj.points[i].y))
            ctx.stroke()
        } else if (obj.type === 'rect') {
            const x = tx(obj.start.x), y = ty(obj.start.y), rw = tx(obj.end.x) - x, rh = ty(obj.end.y) - y
            ctx.strokeRect(x, y, rw, rh); if (isSelected) drawResizeHandle(ctx, tx(obj.end.x), ty(obj.end.y))
        } else if (obj.type === 'circle') {
            const x1 = tx(obj.start.x), y1 = ty(obj.start.y), x2 = tx(obj.end.x), y2 = ty(obj.end.y)
            const r = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2))
            ctx.beginPath(); ctx.arc(x1, y1, r, 0, 2 * Math.PI); ctx.stroke(); if (isSelected) drawResizeHandle(ctx, x2, y2)
        } else if (obj.type === 'line') {
            ctx.beginPath(); ctx.moveTo(tx(obj.start.x), ty(obj.start.y)); ctx.lineTo(tx(obj.end.x), ty(obj.end.y)); ctx.stroke(); if (isSelected) drawResizeHandle(ctx, tx(obj.end.x), ty(obj.end.y))
        } else if (obj.type === 'triangle') {
            const x1 = tx(obj.start.x), y1 = ty(obj.start.y), x2 = tx(obj.end.x), y2 = ty(obj.end.y)
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x1 - (x2 - x1), y2); ctx.closePath(); ctx.stroke(); if (isSelected) drawResizeHandle(ctx, x2, y2)
        }
        ctx.setLineDash([]); ctx.shadowBlur = 0
    }

    const drawResizeHandle = (ctx, x, y) => {
        ctx.fillStyle = "white"; ctx.shadowBlur = 5; ctx.shadowColor = "black"; ctx.beginPath(); ctx.arc(x, y, 10, 0, 2 * Math.PI); ctx.fill(); ctx.shadowBlur = 0
    }

    const commitObject = () => {
        if (gameState.current.currentObject) { gameState.current.annotations.push(gameState.current.currentObject); gameState.current.currentObject = null }
        gameState.current.dragStart = null; gameState.current.isResizing = false
    }

    const eraseAt = (x, y) => {
        const rad = 0.05
        gameState.current.annotations = gameState.current.annotations.filter(obj => {
            if (obj.type === 'pen') return !obj.points.some(p => Math.sqrt(Math.pow(p.x-x,2)+Math.pow(p.y-y,2)) < rad)
            return Math.sqrt(Math.pow(obj.start.x-x,2)+Math.pow(obj.start.y-y,2)) > rad && Math.sqrt(Math.pow(obj.end.x-x,2)+Math.pow(obj.end.y-y,2)) > rad
        })
    }

    const beginSelectOrResize = (x, y) => {
        let found = null; let isRes = false
        gameState.current.annotations.forEach((obj, idx) => {
            const dEnd = Math.sqrt(Math.pow(obj.end?.x - x, 2) + Math.pow(obj.end?.y - y, 2)) || 999
            if (idx === gameState.current.selectedId && dEnd < 0.08) { found = idx; isRes = true } 
            else {
                const dStart = Math.sqrt(Math.pow(obj.start?.x - x, 2) + Math.pow(obj.start?.y - y, 2)) || 999
                if (dStart < 0.08 || (obj.type === 'pen' && obj.points.some(p => Math.sqrt(Math.pow(p.x-x,2)+Math.pow(p.y-y,2)) < 0.05))) found = idx
            }
        })
        gameState.current.selectedId = found; gameState.current.isResizing = isRes; gameState.current.dragStart = { x, y }
        if (found !== null) triggerSimpleFeedback(isRes ? "RESIZING" : "GRABBED")
    }

    const handleSelectionDrag = (x, y) => {
        const id = gameState.current.selectedId; if (id === null || !gameState.current.dragStart) return
        const dx = x - gameState.current.dragStart.x, dy = y - gameState.current.dragStart.y; const obj = gameState.current.annotations[id]
        if (gameState.current.isResizing) { if (obj.end) { obj.end.x += dx; obj.end.y += dy } } 
        else {
            if (obj.type === 'pen') obj.points = obj.points.map(p => ({ x: p.x + dx, y: p.y + dy }))
            else { obj.start.x += dx; obj.start.y += dy; if (obj.end) { obj.end.x += dx; obj.end.y += dy } }
        }
        gameState.current.dragStart = { x, y }
    }


    const triggerGesture = (type) => {
        gameState.current.lastGestureTime = Date.now(); setGesture(type)
        if (type === "NEXT") setSlideIndex(p => Math.min(p + 1, slides.length - 1))
        if (type === "PREV") setSlideIndex(p => Math.max(p - 1, 0))
        setTimeout(() => setGesture(null), 1000)
    }

    const triggerSimpleFeedback = (text) => { setGesture(text); setTimeout(() => setGesture(null), 1000) }

    return (
        <div className="relative w-full h-full flex flex-col overflow-hidden bg-slate-950 select-none font-sans">
            {/* SIDEBAR - VERTICAL GLASSY */}
            <div className="absolute left-6 top-1/2 -translate-y-1/2 w-24 bg-black/60 backdrop-blur-3xl border border-white/10 rounded-[2.5rem] flex flex-col items-center py-6 gap-5 z-50 shadow-2xl">
                <div className="flex flex-col gap-2 p-1.5 bg-white/5 rounded-2xl border border-white/5">
                    <button ref={(el) => registerUI('mode_pinch', el, () => setInputMode('pinch'))} onClick={() => setInputMode('pinch')} className={`p-3.5 rounded-xl transition-all ${inputMode === 'pinch' ? 'bg-blue-600 text-white shadow-lg' : hoveredId === 'mode_pinch' ? 'bg-white/10 text-white' : 'text-white/20 hover:text-white/60'}`}>
                        <Zap className="w-6 h-6" />
                    </button>
                    <button ref={(el) => registerUI('mode_point', el, () => setInputMode('point'))} onClick={() => setInputMode('point')} className={`p-3.5 rounded-xl transition-all ${inputMode === 'point' ? 'bg-blue-600 text-white shadow-lg' : hoveredId === 'mode_point' ? 'bg-white/10 text-white' : 'text-white/20 hover:text-white/60'}`}>
                        <Hand className="w-6 h-6" />
                    </button>
                    <button ref={(el) => registerUI('mode_mouse', el, () => setInputMode('mouse'))} onClick={() => setInputMode('mouse')} className={`p-3.5 rounded-xl transition-all ${inputMode === 'mouse' ? 'bg-blue-600 text-white shadow-lg' : hoveredId === 'mode_mouse' ? 'bg-white/10 text-white' : 'text-white/20 hover:text-white/60'}`}>
                        <Mouse className="w-6 h-6" />
                    </button>
                </div>
                
                <div className="w-10 h-[1px] bg-white/10" />

                <div className="flex flex-col gap-1.5 px-3">
                    <ToolBtn id="tool_pen" icon={PenLine} active={currentTool === 'pen'} hovered={hoveredId === 'tool_pen'} onClick={() => setCurrentTool('pen')} label="Smart Pen" register={registerUI} />
                    <ToolBtn id="tool_select" icon={MousePointer2} active={currentTool === 'select'} hovered={hoveredId === 'tool_select'} onClick={() => setCurrentTool('select')} label="Select Mode" register={registerUI} />
                    <ToolBtn id="tool_eraser" icon={Eraser} active={currentTool === 'eraser'} hovered={hoveredId === 'tool_eraser'} onClick={() => setCurrentTool('eraser')} label="Eraser" register={registerUI} />
                </div>
                
                <div className="w-10 h-[1px] bg-white/10" />

                <div className="flex flex-col gap-3">
                    <ToolBtn id="shape_rect" icon={Square} active={currentTool === 'rect'} hovered={hoveredId === 'shape_rect'} onClick={() => setCurrentTool('rect')} label="Square" small register={registerUI} />
                    <ToolBtn id="shape_circle" icon={Circle} active={currentTool === 'circle'} hovered={hoveredId === 'shape_circle'} onClick={() => setCurrentTool('circle')} label="Circle" small register={registerUI} />
                    <ToolBtn id="shape_triangle" icon={Triangle} active={currentTool === 'triangle'} hovered={hoveredId === 'shape_triangle'} onClick={() => setCurrentTool('triangle')} label="Triangle" small register={registerUI} />
                    <ToolBtn id="shape_line" icon={Minus} active={currentTool === 'line'} hovered={hoveredId === 'shape_line'} onClick={() => setCurrentTool('line')} label="Line" small register={registerUI} />
                </div>
                
                <div className="w-10 h-[1px] bg-white/10" />
                
                <button ref={(el) => registerUI('btn_delete', el, () => { if (gameState.current.selectedId !== null) { gameState.current.annotations.splice(gameState.current.selectedId, 1); gameState.current.selectedId = null; triggerSimpleFeedback("DELETED") } })}
                        onClick={() => { if (gameState.current.selectedId !== null) { gameState.current.annotations.splice(gameState.current.selectedId, 1); gameState.current.selectedId = null; triggerSimpleFeedback("DELETED") } }} 
                        className={`p-4 rounded-2xl bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all ${hoveredId === 'btn_delete' ? 'bg-red-500 text-white scale-125 shadow-xl' : ''}`}>
                    <Trash2 className="w-7 h-7" />
                </button>
            </div>

            {/* TOP BAR - COMPACT GLASSY */}
            <div className="absolute top-6 left-[22%] right-[22%] h-14 bg-white/5 backdrop-blur-3xl border border-white/10 rounded-3xl flex items-center justify-between px-8 z-50 shadow-2xl">
               <div className="flex items-center gap-10">
                    <div className="flex flex-col gap-0.5">
                        <span className="text-[9px] font-black text-white/20 uppercase tracking-[0.3em]">Mode</span>
                        <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest">{inputMode} active</span>
                    </div>
                    
                    <div className="h-6 w-[1px] bg-white/10" />
                    
                    <div className="flex gap-3">
                        {['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#ffffff'].map((c, i) => (
                            <button key={c} ref={(el) => registerUI(`color_${i}`, el, () => setCurrentColor(c))} onClick={() => setCurrentColor(c)} 
                                className={`w-8 h-8 rounded-full border-4 transition-all hover:scale-125 ${currentColor === c ? 'border-white ring-8 ring-white/10' : hoveredId === `color_${i}` ? 'scale-110 shadow-lg' : 'border-transparent'}`}
                                style={{ backgroundColor: c }}
                            />
                        ))}
                    </div>
                    
                    <div className="h-6 w-[1px] bg-white/10" />
                    
                    <div className="flex items-center gap-4">
                        <span className="text-[9px] font-black text-white/20 uppercase tracking-[0.3em]">Size</span>
                        {[4, 8, 16].map((s, i) => (
                            <button key={s} ref={(el) => registerUI(`thick_${i}`, el, () => setCurrentThickness(s))} onClick={() => setCurrentThickness(s)}
                                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${currentThickness === s ? 'bg-white text-black' : hoveredId === `thick_${i}` ? 'bg-white/20 text-white' : 'bg-white/5 text-white/20 hover:bg-white/10 hover:text-white'}`}
                            >
                                <div style={{ width: s / 2.5, height: s / 2.5 }} className="bg-current rounded-full" />
                            </button>
                        ))}
                    </div>
               </div>
               <div className="flex items-center gap-6">
                    <button ref={(el) => registerUI('btn_clear', el, () => { gameState.current.annotations = []; triggerSimpleFeedback("CLEARED STAGE") })}
                            onClick={() => { gameState.current.annotations = []; triggerSimpleFeedback("CLEARED STAGE") }} className={`text-[9px] font-bold tracking-[0.1em] text-red-500/60 hover:text-red-400 bg-red-500/5 px-4 py-2 rounded-xl border border-red-500/10 transition-all uppercase ${hoveredId === 'btn_clear' ? 'bg-red-500/20 text-red-400 border-red-500' : ''}`}>
                        Clear All
                    </button>
                    <button ref={(el) => registerUI('btn_exit', el, onBack)} onClick={onBack} className={`bg-white/10 hover:bg-white/20 text-white px-5 py-2 rounded-xl text-[9px] font-black tracking-[0.1em] transition-all border border-white/10 uppercase ${hoveredId === 'btn_exit' ? 'bg-white/30 border-white' : ''}`}>
                        Exit
                    </button>
               </div>
            </div>

            {/* STAGE - MAXIMUM POSSIBLE SCALE */}
            <div className="flex-1 relative bg-slate-900 flex items-center justify-center overflow-hidden pt-20 pb-2 px-2">
                {slideUrl && (
                    <img 
                        src={slideUrl} 
                        className="w-full h-full object-contain pointer-events-none z-0 opacity-90 shadow-[0_0_80px_rgba(0,0,0,0.6)] rounded-3xl border border-white/5" 
                    />
                )}
                <canvas 
                    ref={canvasRef} 
                    width={1280} 
                    height={720} 
                    className={`absolute inset-0 w-full h-full z-10 ${inputMode === 'mouse' ? 'cursor-crosshair' : ''}`}
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                />

                {gesture && (
                    <div className="absolute top-28 left-1/2 -translate-x-1/2 z-50 bg-white text-black px-10 py-3 rounded-full text-[9px] font-black tracking-[0.4em] uppercase shadow-2xl animate-in slide-in-from-top-10 duration-700">
                        {gesture}
                    </div>
                )}

                <button ref={(el) => registerUI('nav_prev', el, () => setSlideIndex(p => Math.max(p - 1, 0)))} onClick={() => setSlideIndex(p => Math.max(p - 1, 0))} className={`absolute left-28 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-white text-white hover:text-black p-5 rounded-full backdrop-blur-3xl border border-white/10 transition-all z-40 ${hoveredId === 'nav_prev' ? 'bg-white text-black scale-110' : ''}`}>
                    <ChevronLeft className="w-7 h-7" />
                </button>
                <button ref={(el) => registerUI('nav_next', el, () => setSlideIndex(p => Math.min(p + 1, slides.length - 1)))} onClick={() => setSlideIndex(p => Math.min(p + 1, slides.length - 1))} className={`absolute right-10 top-1/2 -translate-y-1/2 bg-black/40 hover:bg-white text-white hover:text-black p-5 rounded-full backdrop-blur-3xl border border-white/10 transition-all z-40 ${hoveredId === 'nav_next' ? 'bg-white text-black scale-110' : ''}`}>
                    <ChevronRight className="w-7 h-7" />
                </button>

                <video ref={videoRef} className="absolute bottom-6 right-6 w-56 h-42 object-cover rounded-[2rem] border-2 border-white/10 shadow-2xl z-50" playsInline style={{ transform: 'scaleX(-1)' }} />
            </div>

            {/* TOP-LAYER GHOST CURSOR */}
            <div 
                ref={cursorRef}
                style={{
                    position: 'absolute',
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    border: '2px solid cyan',
                    pointerEvents: 'none',
                    zIndex: 9999,
                    transition: 'transform 0.1s ease-out, border-color 0.2s, background-color 0.2s',
                    display: 'block'
                }}
            />
        </div>
    )
}

function ToolBtn({ id, icon: Icon, active, hovered, onClick, label, small, register }) {
    return (
        <button ref={(el) => register(id, el, onClick)} onClick={onClick} className={`${small ? 'p-3' : 'p-4.5'} rounded-2xl transition-all relative group ${active ? 'bg-white text-black shadow-xl scale-110' : hovered ? 'bg-white/10 text-white' : 'text-white/20 hover:bg-white/5 hover:text-white'}`}>
            <Icon className={small ? "w-6 h-6" : "w-7 h-7"} />
            <span className="absolute left-20 bg-white text-black text-[10px] px-3 py-2 rounded-lg opacity-0 group-hover:opacity-100 transition-all pointer-events-none font-black uppercase tracking-widest whitespace-nowrap shadow-xl z-50">
                {label}
            </span>
        </button>
    )
}
