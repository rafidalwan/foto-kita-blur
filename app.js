// UI Element References
const startCameraBtn = document.getElementById('start-camera-btn');
const webcamVideo = document.getElementById('webcam-video');
const outputCanvas = document.getElementById('output-canvas');
const ctx = outputCanvas.getContext('2d');

const cameraPromptOverlay = document.getElementById('camera-prompt-overlay');
const loadingOverlay = document.getElementById('loading-overlay');
const blurStatusBadge = document.getElementById('blur-status-badge');

const captureBtn = document.getElementById('capture-btn');
const flipBtn = document.getElementById('flip-btn');
const toggleSkeletonBtn = document.getElementById('toggle-skeleton-btn');

const bgMusic = document.getElementById('bg-music');
const vinylDisc = document.getElementById('vinyl-disc');
const musicPlayBtn = document.getElementById('music-play-btn');
const volumeSlider = document.getElementById('volume-slider');

const blurSlider = document.getElementById('blur-slider');
const blurVal = document.getElementById('blur-val');
const detectionSlider = document.getElementById('detection-slider');
const detectionVal = document.getElementById('detection-val');

const galleryPlaceholder = document.getElementById('gallery-placeholder');
const galleryGrid = document.getElementById('gallery-grid');

// State Variables
let isCameraActive = false;
let isMirrored = true;
let showSkeleton = true;
let isVideoPlaying = false;
let handsDetector = null;
let cameraHelper = null;
let peaceDetected = false;

// Interpolated Blur (LERP) for smooth transition
let currentBlur = 0;
let targetBlur = 0;
const blurLerpFactor = 0.15; // Speed of transition

// Load gallery from localStorage if exists
let savedPhotos = JSON.parse(localStorage.getItem('foto_kita_blur_gallery') || '[]');

// Initialize Gallery UI
updateGalleryUI();

// ----------------------------------------------------
// Hand Gesture Logic (Peace Sign detection)
// ----------------------------------------------------
function isFingerUp(tipIdx, pipIdx, landmarks) {
    // Y coordinate in MediaPipe goes from 0 (top) to 1 (bottom)
    return landmarks[tipIdx].y < landmarks[pipIdx].y;
}

function checkPeaceSign(landmarks) {
    const indexUp = isFingerUp(8, 6, landmarks);
    const middleUp = isFingerUp(12, 10, landmarks);
    const ringUp = isFingerUp(16, 14, landmarks);
    const pinkyUp = isFingerUp(20, 18, landmarks);
    
    // Peace sign: index and middle are UP, ring and pinky are DOWN
    return indexUp && middleUp && !ringUp && !pinkyUp;
}

// ----------------------------------------------------
// Canvas Render Loop
// ----------------------------------------------------
function drawSkeleton(landmarks) {
    const width = outputCanvas.width;
    const height = outputCanvas.height;
    
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    
    // Connective joints lists
    const connections = [
        [0, 1, 2, 3, 4],       // Thumb
        [0, 5, 6, 7, 8],       // Index
        [9, 10, 11, 12],       // Middle
        [13, 14, 15, 16],      // Ring
        [17, 18, 19, 20],      // Pinky
        [0, 5, 9, 13, 17, 0]   // Palm Base
    ];
    
    // Draw connections (skeleton lines)
    ctx.strokeStyle = '#4cc9f0'; // Neon Cyan
    connections.forEach(path => {
        ctx.beginPath();
        for (let i = 0; i < path.length; i++) {
            const pt = landmarks[path[i]];
            if (i === 0) {
                ctx.moveTo(pt.x * width, pt.y * height);
            } else {
                ctx.lineTo(pt.x * width, pt.y * height);
            }
        }
        ctx.stroke();
    });
    
    // Draw joint keypoints (dots)
    for (let i = 0; i < landmarks.length; i++) {
        const pt = landmarks[i];
        ctx.beginPath();
        ctx.arc(pt.x * width, pt.y * height, 5, 0, 2 * Math.PI);
        // Highlight tip of index and middle in pink
        if (i === 8 || i === 12) {
            ctx.fillStyle = '#f72585'; // Hot pink
            ctx.arc(pt.x * width, pt.y * height, 2, 0, 2 * Math.PI);
        } else {
            ctx.fillStyle = '#ffffff';
        }
        ctx.fill();
    }
}

function processFrame(results) {
    if (!isCameraActive) return;
    
    const width = outputCanvas.width;
    const height = outputCanvas.height;
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    // Handle LERP (linear interpolation) for smooth blur
    const maxBlurLimit = parseInt(blurSlider.value);
    targetBlur = peaceDetected ? maxBlurLimit : 0;
    currentBlur += (targetBlur - currentBlur) * blurLerpFactor;
    
    // Threshold blur values near zero to improve performance
    if (currentBlur < 0.2) currentBlur = 0;
    
    // 1. Draw webcam feed
    ctx.save();
    
    // Handle Camera Flip
    if (isMirrored) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
    }
    
    // Apply soft blur to context filter
    if (currentBlur > 0) {
        ctx.filter = `blur(${currentBlur}px)`;
    } else {
        ctx.filter = 'none';
    }
    
    // Draw the source video element frame
    ctx.drawImage(results.image, 0, 0, width, height);
    ctx.restore();
    
    // 2. Draw Skeleton overlay if enabled and hand detected
    // Since drawing skeleton is on mirrored canvas, we draw it using original coordinate system
    if (showSkeleton && results.multiHandLandmarks) {
        ctx.save();
        // Since we mirrored the image draw, we must mirror landmarks skeleton as well to align
        if (isMirrored) {
            ctx.translate(width, 0);
            ctx.scale(-1, 1);
        }
        
        results.multiHandLandmarks.forEach(landmarks => {
            drawSkeleton(landmarks);
        });
        ctx.restore();
    }
}

// MediaPipe Results handler
function onHandsResults(results) {
    peaceDetected = false;
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
        for (let landmarks of results.multiHandLandmarks) {
            if (checkPeaceSign(landmarks)) {
                peaceDetected = true;
                break;
            }
        }
    }
    
    // Update badge display
    if (peaceDetected) {
        blurStatusBadge.classList.remove('hidden');
    } else {
        blurStatusBadge.classList.add('hidden');
    }
    
    // Render to canvas
    processFrame(results);
}

// ----------------------------------------------------
// MediaPipe Initialization
// ----------------------------------------------------
async function initializeHandsDetection() {
    loadingOverlay.classList.remove('hidden');
    
    handsDetector = new Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
    });
    
    handsDetector.setOptions({
        maxNumHands: 2,
        modelComplexity: 1,
        minDetectionConfidence: parseFloat(detectionSlider.value),
        minTrackingConfidence: 0.5
    });
    
    handsDetector.onResults(onHandsResults);
    
    // Setup camera helper
    cameraHelper = new Camera(webcamVideo, {
        onFrame: async () => {
            // Match canvas size to video size once active
            if (outputCanvas.width !== webcamVideo.videoWidth) {
                outputCanvas.width = webcamVideo.videoWidth || 640;
                outputCanvas.height = webcamVideo.videoHeight || 480;
            }
            if (isCameraActive) {
                await handsDetector.send({ image: webcamVideo });
            }
        },
        width: 640,
        height: 480
    });
    
    try {
        await cameraHelper.start();
        isCameraActive = true;
        isVideoPlaying = true;
        
        // Hide overlays
        loadingOverlay.classList.add('hidden');
        cameraPromptOverlay.classList.add('hidden');
        
        // Enable buttons
        captureBtn.disabled = false;
        musicPlayBtn.disabled = false;
        
        // Play music
        playMusic();
        
    } catch (err) {
        console.error("Camera failed to start:", err);
        alert("Gagal mengakses kamera. Silakan periksa izin kamera di browser Anda.");
        loadingOverlay.classList.add('hidden');
    }
}

// ----------------------------------------------------
// Audio Player Operations
// ----------------------------------------------------
function playMusic() {
    bgMusic.play().then(() => {
        vinylDisc.classList.add('playing');
        musicPlayBtn.innerHTML = '<i class="fa-solid fa-pause"></i>';
    }).catch(err => {
        console.log("Music play blocked by browser. User interaction needed.");
    });
}

function pauseMusic() {
    bgMusic.pause();
    vinylDisc.classList.remove('playing');
    musicPlayBtn.innerHTML = '<i class="fa-solid fa-play"></i>';
}

function toggleMusic() {
    if (bgMusic.paused) {
        playMusic();
    } else {
        pauseMusic();
    }
}

// ----------------------------------------------------
// Capture and Snapshot Gallery Operations
// ----------------------------------------------------
function capturePhoto() {
    if (!isCameraActive) return;
    
    // Play shutter sound effect
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.connect(gain);
    gain.connect(audioContext.destination);
    osc.frequency.setValueAtTime(800, audioContext.currentTime);
    osc.frequency.exponentialRampToValueAtTime(100, audioContext.currentTime + 0.15);
    gain.gain.setValueAtTime(0.3, audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(0.01, audioContext.currentTime + 0.15);
    osc.start();
    osc.stop(audioContext.currentTime + 0.15);
    
    // Capture from output canvas
    // We create a temporary canvas to draw the raw image (either blurred or clear)
    // without the skeleton tracking nodes showing in the saved photo
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = outputCanvas.width;
    tempCanvas.height = outputCanvas.height;
    const tempCtx = tempCanvas.getContext('2d');
    
    tempCtx.save();
    if (isMirrored) {
        tempCtx.translate(tempCanvas.width, 0);
        tempCtx.scale(-1, 1);
    }
    
    if (currentBlur > 0) {
        tempCtx.filter = `blur(${currentBlur}px)`;
    }
    tempCtx.drawImage(webcamVideo, 0, 0, tempCanvas.width, tempCanvas.height);
    tempCtx.restore();
    
    const photoDataUrl = tempCanvas.toDataURL('image/png');
    const timestamp = new Date().toLocaleString('id-ID');
    
    // Save to array
    savedPhotos.unshift({
        id: Date.now(),
        dataUrl: photoDataUrl,
        time: timestamp
    });
    
    // Save to localStorage
    localStorage.setItem('foto_kita_blur_gallery', JSON.stringify(savedPhotos));
    
    updateGalleryUI();
    
    // Pulse animation on canvas
    outputCanvas.style.transform = 'scale(0.98)';
    setTimeout(() => {
        outputCanvas.style.transform = 'scale(1)';
    }, 150);
}

function deletePhoto(id) {
    savedPhotos = savedPhotos.filter(photo => photo.id !== id);
    localStorage.setItem('foto_kita_blur_gallery', JSON.stringify(savedPhotos));
    updateGalleryUI();
}

function downloadPhoto(dataUrl, index) {
    const link = document.createElement('a');
    link.download = `foto-kita-blur-${index + 1}.png`;
    link.href = dataUrl;
    link.click();
}

function updateGalleryUI() {
    if (savedPhotos.length === 0) {
        galleryPlaceholder.classList.remove('hidden');
        galleryGrid.classList.add('hidden');
        return;
    }
    
    galleryPlaceholder.classList.add('hidden');
    galleryGrid.classList.remove('hidden');
    galleryGrid.innerHTML = '';
    
    savedPhotos.forEach((photo, idx) => {
        const item = document.createElement('div');
        item.className = 'gallery-item';
        
        item.innerHTML = `
            <img src="${photo.dataUrl}" alt="Capture ${idx + 1}">
            <div class="gallery-item-overlay">
                <button class="gallery-btn" onclick="downloadPhoto('${photo.dataUrl}', ${idx})" title="Unduh Foto">
                    <i class="fa-solid fa-download"></i>
                </button>
                <button class="gallery-btn gallery-btn-delete" onclick="deletePhoto(${photo.id})" title="Hapus Foto">
                    <i class="fa-solid fa-trash-can"></i>
                </button>
            </div>
        `;
        galleryGrid.appendChild(item);
    });
}

// Attach download/delete globally for onclick attributes
window.downloadPhoto = downloadPhoto;
window.deletePhoto = deletePhoto;

// ----------------------------------------------------
// Event Listeners
// ----------------------------------------------------
startCameraBtn.addEventListener('click', initializeHandsDetection);

captureBtn.addEventListener('click', capturePhoto);

flipBtn.addEventListener('click', () => {
    isMirrored = !isMirrored;
    flipBtn.classList.toggle('active', !isMirrored);
});

toggleSkeletonBtn.addEventListener('click', () => {
    showSkeleton = !showSkeleton;
    toggleSkeletonBtn.classList.toggle('active', showSkeleton);
});

musicPlayBtn.addEventListener('click', toggleMusic);

volumeSlider.addEventListener('input', (e) => {
    bgMusic.volume = e.target.value;
});

blurSlider.addEventListener('input', (e) => {
    blurVal.textContent = `${e.target.value}px`;
});

detectionSlider.addEventListener('input', (e) => {
    detectionVal.textContent = e.target.value;
    if (handsDetector) {
        handsDetector.setOptions({
            minDetectionConfidence: parseFloat(e.target.value)
        });
    }
});

// Spacebar to capture
document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && isCameraActive) {
        // Prevent default page scroll down
        e.preventDefault();
        capturePhoto();
    }
});
