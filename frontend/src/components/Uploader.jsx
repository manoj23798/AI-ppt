import { useState, useEffect } from 'react'
import { Upload, FileType, CheckCircle, FileWarning, Loader2, History, Trash2, Play } from 'lucide-react'
import * as pdfjsLib from 'pdfjs-dist'
import JSZip from 'jszip'
import { db } from '../db'

// Set worker path (required for pdf.js)
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`

export default function Uploader({ onUploadComplete }) {
    const [files, setFiles] = useState([])
    const [processing, setProcessing] = useState(false)
    const [progress, setProgress] = useState(0)
    const [history, setHistory] = useState([])

    useEffect(() => {
        loadHistory()
    }, [])

    const loadHistory = async () => {
        const presentations = await db.presentations.orderBy('createdAt').reverse().toArray()
        setHistory(presentations)
    }

    const handleFileChange = (e) => {
        setFiles(Array.from(e.target.files))
    }

    const processPDF = async (file) => {
        const reader = new FileReader()
        return new Promise((resolve) => {
            reader.onload = async (e) => {
                const data = new Uint8Array(e.target.result)
                const loadingTask = pdfjsLib.getDocument({ data })
                const pdf = await loadingTask.promise
                const numPages = pdf.numPages
                const urls = []

                for (let i = 1; i <= numPages; i++) {
                    setProgress(Math.round((i / numPages) * 100))
                    const page = await pdf.getPage(i)
                    const viewport = page.getViewport({ scale: 2.0 }) 
                    const canvas = document.createElement('canvas')
                    const context = canvas.getContext('2d')
                    canvas.height = viewport.height
                    canvas.width = viewport.width
                    await page.render({ canvasContext: context, viewport }).promise
                    urls.push(canvas.toDataURL('image/png'))
                }
                resolve(urls)
            }
            reader.readAsArrayBuffer(file)
        })
    }

    const processPPTX = async (file) => {
        const zip = await JSZip.loadAsync(file)
        const mediaFiles = []
        
        // Extract all images from media folder
        const mediaDir = zip.folder("ppt/media")
        if (mediaDir) {
            const promises = []
            mediaDir.forEach((relativePath, file) => {
                const promise = file.async("base64").then(data => {
                    return { name: relativePath, data: `data:image/${relativePath.split('.').pop()};base64,${data}` }
                })
                promises.push(promise)
            })
            const images = await Promise.all(promises)
            // Sort images by name (media1, media2, etc.)
            images.sort((a, b) => {
                const aNum = parseInt(a.name.match(/\d+/) || 0)
                const bNum = parseInt(b.name.match(/\d+/) || 0)
                return aNum - bNum
            })
            return images.map(img => img.data)
        }
        return []
    }

    const saveToDB = async (name, type, slideUrls) => {
        const presentationId = await db.presentations.add({
            name,
            type,
            createdAt: Date.now()
        })
        
        const slidePromises = slideUrls.map((url, index) => {
            return db.slides.add({
                presentationId,
                index,
                dataUrl: url
            })
        })
        
        await Promise.all(slidePromises)
        loadHistory()
        return slideUrls
    }

    const handleStart = async () => {
        if (files.length === 0) return
        setProcessing(true)
        setProgress(0)

        const file = files[0]
        const name = file.name
        let slideUrls = []

        try {
            if (name.toLowerCase().endsWith('.pdf')) {
                slideUrls = await processPDF(file)
            } else if (name.toLowerCase().endsWith('.pptx')) {
                slideUrls = await processPPTX(file)
                if (slideUrls.length === 0) {
                    alert("No images found inside PPTX. For text-based slides, please 'Save as PDF' first!")
                    setProcessing(false)
                    return
                }
            } else {
                const sortedFiles = [...files].sort((a, b) => {
                    if (a.name.length !== b.name.length) return a.name.length - b.name.length
                    return a.name.localeCompare(b.name)
                })
                slideUrls = sortedFiles.map(f => URL.createObjectURL(f))
            }

            const savedUrls = await saveToDB(name, name.split('.').pop(), slideUrls)
            onUploadComplete(savedUrls)
        } catch (err) {
            console.error(err)
            alert("Error processing file. Try a PDF instead!")
        } finally {
            setProcessing(false)
        }
    }

    const playFromHistory = async (presId) => {
        const slides = await db.slides.where('presentationId').equals(presId).sortBy('index')
        onUploadComplete(slides.map(s => s.dataUrl))
    }

    const deletePresentation = async (presId) => {
        await db.presentations.delete(presId)
        await db.slides.where('presentationId').equals(presId).delete()
        loadHistory()
    }

    return (
        <div className="flex flex-col gap-8 w-full max-w-4xl">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* UPLOAD CARD */}
                <div className="bg-white/5 backdrop-blur-3xl border border-white/10 p-10 rounded-[3rem] shadow-[0_0_100px_rgba(0,0,0,0.5)]">
                    <div className="flex flex-col items-center gap-8">
                        <div className="w-20 h-20 bg-gradient-to-tr from-blue-600 to-emerald-600 rounded-3xl flex items-center justify-center shadow-2xl">
                            <Upload className="w-10 h-10 text-white" />
                        </div>

                        <div className="text-center">
                            <h2 className="text-2xl font-black text-white italic tracking-tighter">NEW STUDIO SESSION</h2>
                            <p className="text-white/40 text-[10px] font-bold uppercase tracking-widest mt-1">
                                PPTX • PDF • Images
                            </p>
                        </div>

                        <div className="w-full">
                            <label className="group relative flex flex-col items-center justify-center w-full h-40 border-2 border-white/5 border-dashed rounded-[2rem] cursor-pointer hover:bg-white/5 hover:border-blue-500/30 transition-all">
                                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                                    <FileType className="w-8 h-8 mb-3 text-white/20 group-hover:text-blue-400 transition-colors" />
                                    <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest text-center px-4">
                                        <span className="text-blue-400">Add PPTX/PDF</span><br/>or Drop Files
                                    </p>
                                </div>
                                <input type="file" className="hidden" multiple accept="image/*,.pdf,.pptx" onChange={handleFileChange} />
                            </label>
                        </div>

                        {files.length > 0 && (
                            <div className="w-full bg-blue-500/10 p-4 rounded-2xl flex items-center gap-4 border border-blue-500/20">
                                <CheckCircle className="w-5 h-5 text-blue-400" />
                                <span className="text-[10px] font-black text-white/80 uppercase tracking-wider truncate">{files[0].name}</span>
                            </div>
                        )}

                        <button onClick={handleStart} disabled={processing || files.length === 0} className="w-full py-4 px-8 rounded-xl font-black text-xs uppercase tracking-[0.2em] bg-white text-black hover:bg-white/90 disabled:bg-white/5 disabled:text-white/10 transition-all flex items-center justify-center gap-3">
                            {processing ? <><Loader2 className="w-4 h-4 animate-spin" /> {progress}%</> : 'START STUDIO'}
                        </button>
                    </div>
                </div>

                {/* STORAGE CARD */}
                <div className="bg-white/5 backdrop-blur-3xl border border-white/10 p-10 rounded-[3rem] shadow-[0_0_100px_rgba(0,0,0,0.5)] flex flex-col gap-6">
                    <div className="flex items-center gap-4">
                        <History className="w-6 h-6 text-emerald-400" />
                        <h2 className="text-xl font-black text-white italic tracking-tighter uppercase">STudio Storage</h2>
                    </div>

                    <div className="flex-1 overflow-y-auto max-h-[400px] pr-2 custom-scrollbar flex flex-col gap-3">
                        {history.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full text-white/10 uppercase font-black text-[10px] tracking-widest gap-2">
                                <div className="w-12 h-[1px] bg-white/5" />
                                No saved sessions
                            </div>
                        ) : (
                            history.map(item => (
                                <div key={item.id} className="bg-white/5 border border-white/5 p-4 rounded-2xl flex flex-col gap-3 group hover:bg-white/10 hover:border-white/10 transition-all">
                                    <div className="flex items-center justify-between">
                                        <div className="flex flex-col">
                                            <span className="text-xs font-black text-white/90 truncate max-w-[150px] uppercase tracking-wider">{item.name}</span>
                                            <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest">
                                                {new Date(item.createdAt).toLocaleDateString()}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <button onClick={() => playFromHistory(item.id)} className="w-8 h-8 bg-emerald-600/20 text-emerald-400 rounded-lg flex items-center justify-center hover:bg-emerald-600 hover:text-white transition-all">
                                                <Play className="w-4 h-4 fill-current" />
                                            </button>
                                            <button onClick={() => deletePresentation(item.id)} className="w-8 h-8 bg-red-600/10 text-red-400 rounded-lg flex items-center justify-center hover:bg-red-600 hover:text-white transition-all">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            <div className="self-center flex items-center gap-2 text-[9px] text-white/10 font-bold uppercase tracking-[0.4em] pointer-events-none">
                <FileWarning className="w-3 h-3" />
                Offline Storage • Local Encryption • Private Studio
            </div>
        </div>
    )
}
