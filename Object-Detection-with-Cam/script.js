import { GoogleGenerativeAI } from "https://esm.run/@google/generative-ai";
import { HandLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/vision_bundle.mjs";

// DOM Elements
const video = document.getElementById("webcam");
const canvas = document.getElementById("output_canvas");
const ctx = canvas.getContext("2d");
const statusIndicator = document.getElementById("statusIndicator");
const statusText = document.getElementById("statusText");
const statusDot = statusIndicator.querySelector(".dot");
const infoBox = document.getElementById("infoBox");
const objectNameEl = document.getElementById("objectName");
const objectDescEl = document.getElementById("objectDesc");
const loader = document.getElementById("loader");

// Settings Elements
const settingsBtn = document.getElementById("settingsBtn");
const settingsModal = document.getElementById("settingsModal");
const closeBtn = document.getElementById("closeBtn");
const saveBtn = document.getElementById("saveBtn");
const apiKeyInput = document.getElementById("apiKeyInput");

// App State
let handLandmarker = null;
let webcamRunning = false;
let lastVideoTime = -1;
let GEMINI_API_KEY = localStorage.getItem("gemini_api_key") || "";
let isAnalyzing = false;
let lastAnalysisTime = 0;
const ANALYSIS_COOLDOWN = 15000; // 15 seconds cooldown between API calls
let framesWithHand = 0;
const FRAMES_TO_STABILIZE = 15; // Require hand to be present for X frames before capturing

// Initialize App
async function init() {
    setupSettings();

    if (!GEMINI_API_KEY) {
        settingsModal.classList.remove("hidden");
    }

    updateStatus("Loading Models...", "yellow");
    await initializeHandLandmarker();
    startWebcam();
}

function setupSettings() {
    apiKeyInput.value = GEMINI_API_KEY;

    settingsBtn.addEventListener("click", () => {
        settingsModal.classList.remove("hidden");
    });

    closeBtn.addEventListener("click", () => {
        settingsModal.classList.add("hidden");
    });

    saveBtn.addEventListener("click", () => {
        const key = apiKeyInput.value.trim();
        if (key) {
            localStorage.setItem("gemini_api_key", key);
            GEMINI_API_KEY = key;
            settingsModal.classList.add("hidden");
            if (webcamRunning) {
                updateStatus("Ready. Show an object in your hand.", "green");
            }
        } else {
            alert("Please enter a valid API Key.");
        }
    });
}

function updateStatus(text, colorClass) {
    statusText.textContent = text;
    statusDot.className = `dot ${colorClass}`;
}

async function initializeHandLandmarker() {
    try {
        const vision = await FilesetResolver.forVisionTasks(
            "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
                delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 2
        });
        console.log("HandLandmarker initialized.");
    } catch (error) {
        console.error("Error loading MediaPipe:", error);
        updateStatus("Failed to load Vision Model", "red");
    }
}

function startWebcam() {
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } })
        .then((stream) => {
            video.srcObject = stream;
            video.addEventListener("loadeddata", predictWebcam);
            webcamRunning = true;
            updateStatus("Ready. Show an object in your hand.", "green");
        })
        .catch((err) => {
            console.error("Webcam error:", err);
            updateStatus("Webcam access denied", "red");
        });
}

async function predictWebcam() {
    canvas.style.width = video.videoWidth;
    canvas.style.height = video.videoHeight;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    if (handLandmarker && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;

        // Detect hands
        const results = handLandmarker.detectForVideo(video, performance.now());

        // Draw results
        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // We draw the raw video frame on canvas if needed for capturing, but for display it's handled by <video>
        // Draw hand landmarks for visual feedback
        if (results.landmarks && results.landmarks.length > 0) {
            drawHandLandmarks(results.landmarks);
            framesWithHand++;

            if (framesWithHand >= FRAMES_TO_STABILIZE && !isAnalyzing && (Date.now() - lastAnalysisTime > ANALYSIS_COOLDOWN) && GEMINI_API_KEY) {
                analyzeObject();
            } else if (!isAnalyzing && Date.now() - lastAnalysisTime > ANALYSIS_COOLDOWN) {
                updateStatus(`Hand detected. Hold steady...`, "yellow");
            }
        } else {
            framesWithHand = 0; // Reset counter if hand is lost
            if (!isAnalyzing && Date.now() - lastAnalysisTime > ANALYSIS_COOLDOWN) {
                updateStatus("Ready. Show an object in your hand.", "green");
                infoBox.classList.add("hidden");
            }
        }
        ctx.restore();
    }

    if (webcamRunning) {
        window.requestAnimationFrame(predictWebcam);
    }
}

function drawHandLandmarks(landmarksArray) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#3b82f6"; // Accent color
    ctx.fillStyle = "#ffffff";

    for (const landmarks of landmarksArray) {
        // Simple visualization: draw dots on joints
        for (const mark of landmarks) {
            ctx.beginPath();
            // Need to handle mirror effect properly on canvas
            const x = canvas.width - (mark.x * canvas.width);
            const y = mark.y * canvas.height;
            ctx.arc(x, y, 4, 0, 2 * Math.PI);
            ctx.fill();
            ctx.stroke();
        }
    }
}

async function analyzeObject() {
    isAnalyzing = true;
    updateStatus("Analyzing Object...", "yellow");
    loader.classList.remove("hidden");
    infoBox.classList.add("hidden");

    try {
        // Capture frame from video
        const frameCanvas = document.createElement("canvas");
        frameCanvas.width = video.videoWidth;
        frameCanvas.height = video.videoHeight;
        const frameCtx = frameCanvas.getContext("2d");
        frameCtx.drawImage(video, 0, 0, frameCanvas.width, frameCanvas.height);

        // Convert canvas to base64
        const base64Image = frameCanvas.toDataURL("image/jpeg").split(',')[1];

        // Call Gemini
        const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
        // Using gemini-2.5-flash as it is fast and multimodal
        const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

        const prompt = `
            You are an AI assistant analyzing a webcam feed. 
            The user is holding an object in their hand. 
            Please identify the object they are holding.
            
            Return the response in exactly this JSON format:
            {
                "name": "Short Name of Object",
                "description": "A brief 2-3 sentence description of what the object is and its typical use."
            }
            Do not include markdown blocks or any other text outside the JSON.
        `;

        const imagePart = {
            inlineData: {
                data: base64Image,
                mimeType: "image/jpeg"
            }
        };

        const result = await model.generateContent([prompt, imagePart]);
        const responseText = result.response.text();

        // Parse JSON response safely
        let parsed = { name: "Unknown Object", description: "Could not identify the object clearly." };
        try {
            // Strip potential markdown code blocks
            const cleanText = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
            parsed = JSON.parse(cleanText);
        } catch (e) {
            console.error("Failed to parse Gemini response:", responseText);
        }

        // Show result
        objectNameEl.textContent = parsed.name;
        objectDescEl.textContent = parsed.description;
        infoBox.classList.remove("hidden");
        updateStatus("Analysis Complete", "green");
        lastAnalysisTime = Date.now();

    } catch (error) {
        console.error("Analysis error:", error);
        updateStatus("Analysis Failed", "red");
        if (error.message && error.message.includes("API key")) {
            alert("Invalid API Key. Please check your settings.");
            settingsModal.classList.remove("hidden");
        }
    } finally {
        isAnalyzing = false;
        loader.classList.add("hidden");
    }
}

// Start app
init();
