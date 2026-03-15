# AI Presentation Studio (Standalone) 🖐️✨

A professional-grade, futuristic, touchless presentation tool. This application turns your hand into a high-precision laser pointer and digital pen, allowing you to present, draw, and navigate slides entirely via webcam—no backend required.

## 🏛️ Architecture: Standalone Frontend
This project is built as a **Standalone Web Application**. All processing, including AI vision, document parsing (PDF/PPTX), and data storage, happens locally within your browser.

- **Zero Latency**: Hand tracking runs on your GPU/CPU locally via MediaPipe.
- **Privacy First**: Your presentation files and webcam feed never leave your machine.
- **Studio Storage**: Uses `IndexedDB` (via Dexie) to save your sessions offline.

---

## 🚀 Key Features

### 🎮 Hybrid Interaction Modes
*   **Zap (Pinch Mode)**: Use your index and thumb to pinch and draw/drag.
*   **Hand (Point Mode)**: Use your index finger to point, and raise/lower for actions.
*   **Mouse Mode**: Switch to physical mouse control for pixel-perfect precision.

### ✍️ Intelligent Drawing Studio
*   **Smart Pen**: Hand-drawn annotations with real-time smoothing.
*   **Geometric Shapes**: Create Squares, Circles, Triangles, and Lines with hand gestures.
*   **Object Manipulation**: Select, drag, and resize your annotations.

### 🖐️ Gesture Navigation
*   👍 **Thumbs Up**: Move to the **Next** slide.
*   👎 **Thumbs Down**: Move to the **Previous** slide.
*   🖐️ **Undo**: Simply show **Four Fingers** to remove the last action.

---

## ⚙️ Tech Stack
- **AI Core**: MediaPipe (Hands) & Google Camera Utils.
- **Frontend**: React.js, Vite, TailwindCSS.
- **Document Engine**: PDF.js (PDF parsing), JSZip (PPTX extraction).
- **Storage**: Dexie.js (IndexedDB).
- **Iconography**: Lucide React.

## 🛠️ Getting Started
1. **Install Dependencies**:
   ```bash
   cd frontend
   npm install
   ```
2. **Launch Studio**:
   ```bash
   npm run dev
   ```
3. **Open Browser**: Navigate to `http://localhost:5173`.
