import { useState, useRef, useEffect, useCallback } from 'react';
import { Camera, X, RefreshCw, Zap, Upload, Sparkles, Check, AlertCircle, Loader2, ArrowRight } from 'lucide-react';
import { matchScannedText } from '../utils/smartMatcher';

const SmartCameraModal = ({
  isOpen,
  onClose,
  onSelectMatch,
  inventory = [],
  items = []
}) => {
  const [isStreamReady, setIsStreamReady] = useState(false);
  const [isCameraLoading, setIsCameraLoading] = useState(false);
  const [devices, setDevices] = useState([]);
  const [currentDeviceId, setCurrentDeviceId] = useState(null);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [processStatus, setProcessStatus] = useState('');
  const [matches, setMatches] = useState([]);
  const [cameraError, setCameraError] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const tesseractWorkerRef = useRef(null);
  const sessionIdRef = useRef(0);

  // Release camera hardware tracks and DOM srcObject without calling React setState
  const releaseCameraMedia = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => {
        try { t.stop(); } catch { /* ignore already stopped track */ }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    releaseCameraMedia();
    setIsStreamReady(false);
    setTorchOn(false);
    setHasTorch(false);
  }, [releaseCameraMedia]);

  const startCamera = useCallback(async (targetDeviceId = null) => {
    const mySession = ++sessionIdRef.current;
    stopCamera();
    setCameraError('');
    setIsCameraLoading(true);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('UNSUPPORTED_BROWSER');
      }

      const primaryConstraints = {
        video: targetDeviceId
          ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      };

      let mediaStream;
      try {
        mediaStream = await navigator.mediaDevices.getUserMedia(primaryConstraints);
      } catch (firstErr) {
        // Fallback to minimal constraints if ideal resolution or exact deviceId fails on mobile
        if (firstErr.name === 'NotAllowedError' || firstErr.name === 'PermissionDeniedError') {
          throw firstErr;
        }
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: targetDeviceId ? { deviceId: targetDeviceId } : { facingMode: 'environment' },
          audio: false
        }).catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
      }

      // If modal closed or another startCamera() superseded this call, stop tracks immediately
      if (mySession !== sessionIdRef.current) {
        mediaStream.getTracks().forEach(t => {
          try { t.stop(); } catch { /* ignore */ }
        });
        return;
      }

      streamRef.current = mediaStream;

      // Enumerate available video input devices AFTER permission is granted
      if (navigator.mediaDevices.enumerateDevices) {
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        if (mySession !== sessionIdRef.current) {
          releaseCameraMedia();
          return;
        }
        const videoInputs = allDevices.filter(d => d.kind === 'videoinput');
        setDevices(videoInputs);
      }

      if (videoRef.current) {
        const videoEl = videoRef.current;
        videoEl.srcObject = mediaStream;
        // Wait for video metadata & start playback cleanly
        await new Promise((resolve) => {
          const onReady = () => {
            videoEl.removeEventListener('loadedmetadata', onReady);
            resolve();
          };
          if (videoEl.readyState >= 1) {
            resolve();
          } else {
            videoEl.addEventListener('loadedmetadata', onReady, { once: true });
            setTimeout(resolve, 1500);
          }
        });
        if (mySession !== sessionIdRef.current) {
          releaseCameraMedia();
          return;
        }
        await videoEl.play().catch(() => {});
      }

      if (mySession !== sessionIdRef.current) {
        releaseCameraMedia();
        return;
      }

      setIsStreamReady(true);

      // Check for torch capability
      const track = mediaStream.getVideoTracks()[0];
      if (track && track.getCapabilities) {
        try {
          const caps = track.getCapabilities();
          if (caps && caps.torch) {
            setHasTorch(true);
          }
        } catch { /* device does not support getCapabilities */ }
      }
    } catch (err) {
      if (mySession !== sessionIdRef.current) return;
      console.warn("Camera init warning:", err);
      stopCamera();
      if (err.message === 'UNSUPPORTED_BROWSER') {
        setCameraError('เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องสด (หรือไม่ได้เปิดผ่าน HTTPS) กรุณาใช้ปุ่มถ่ายรูป/เลือกรูปด้านล่างแทน');
      } else if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setCameraError('เบราว์เซอร์ยังไม่ได้รับอนุญาตให้เข้าถึงกล้อง กรุณากด "อนุญาต (Allow)" ในการตั้งค่าเบราว์เซอร์ หรือใช้ปุ่มถ่ายภาพด้านล่างแทน');
      } else {
        setCameraError('ไม่สามารถเปิดกล้องสดได้ กรุณาลองกดเปิดกล้องใหม่ หรือใช้ปุ่มถ่ายรูป/เลือกรูปด้านล่างแทน');
      }
    } finally {
      if (mySession === sessionIdRef.current) {
        setIsCameraLoading(false);
      }
    }
  }, [stopCamera, releaseCameraMedia]);

  // Initialize camera stream only when modal opens or user switches camera
  useEffect(() => {
    if (!isOpen) {
      sessionIdRef.current += 1;
      releaseCameraMedia();
      return;
    }

    const timerId = setTimeout(() => {
      setMatches([]);
      setProcessStatus('');
      setCameraError('');
      startCamera(currentDeviceId);
    }, 0);

    return () => {
      clearTimeout(timerId);
      sessionIdRef.current += 1;
      releaseCameraMedia();
    };
  }, [isOpen, currentDeviceId, startCamera, releaseCameraMedia]);

  // Clean up worker on unmount
  useEffect(() => {
    return () => {
      if (tesseractWorkerRef.current) {
        tesseractWorkerRef.current.terminate().catch(() => {});
        tesseractWorkerRef.current = null;
      }
    };
  }, []);

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    if (track && hasTorch) {
      try {
        const nextState = !torchOn;
        await track.applyConstraints({
          advanced: [{ torch: nextState }]
        });
        setTorchOn(nextState);
      } catch (e) {
        console.warn("Torch error:", e);
      }
    }
  };

  const switchCamera = () => {
    if (devices.length > 1) {
      const currentTrackDeviceId = streamRef.current?.getVideoTracks?.()[0]?.getSettings?.()?.deviceId || currentDeviceId;
      const currentIndex = devices.findIndex(d => d.deviceId === currentTrackDeviceId);
      const nextIndex = (currentIndex + 1) % devices.length;
      setCurrentDeviceId(devices[nextIndex].deviceId);
    }
  };

  // Preprocess image on canvas: smart resize + auto-levels grayscale contrast stretch (preserves anti-aliasing for Tesseract Otsu)
  const preprocessImage = (imageSource, isFileInput = false) => {
    const canvas = canvasRef.current || document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    let srcW = imageSource.videoWidth || imageSource.width;
    let srcH = imageSource.videoHeight || imageSource.height;

    if (!srcW || !srcH) return null;

    // Viewfinder region for live video: focus on middle 78% width and 60% height
    let cropX = 0;
    let cropY = 0;
    let cropW = srcW;
    let cropH = srcH;

    if (!isFileInput) {
      cropX = Math.floor(srcW * 0.11);
      cropY = Math.floor(srcH * 0.20);
      cropW = Math.floor(srcW * 0.78);
      cropH = Math.floor(srcH * 0.60);
    }

    // Smart resize: cap longest dimension at 1280px for fast, clean OCR without 12MP noise
    const MAX_DIM = 1280;
    let outW = cropW;
    let outH = cropH;
    if (outW > MAX_DIM || outH > MAX_DIM) {
      const scale = MAX_DIM / Math.max(outW, outH);
      outW = Math.round(outW * scale);
      outH = Math.round(outH * scale);
    }

    canvas.width = outW;
    canvas.height = outH;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Draw cropped & scaled region
    ctx.drawImage(imageSource, cropX, cropY, cropW, cropH, 0, 0, outW, outH);

    // Compute luminance histogram for adaptive percentile contrast stretching (2%..98%)
    const imgData = ctx.getImageData(0, 0, outW, outH);
    const d = imgData.data;
    const hist = new Uint32Array(256);
    const totalPixels = outW * outH;
    const gray = new Uint8Array(totalPixels);

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
      gray[p] = lum;
      hist[lum]++;
    }

    let low = 0;
    let high = 255;
    let acc = 0;
    const lowCut = totalPixels * 0.02;
    const highCut = totalPixels * 0.98;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc <= lowCut) low = v;
      if (acc <= highCut) high = v;
    }

    const range = Math.max(1, high - low);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      // Stretch contrast smoothly into full 0..255 grayscale range (let Tesseract handle adaptive binarization)
      let val = Math.round(((gray[p] - low) * 255) / range);
      if (val < 0) val = 0;
      if (val > 255) val = 255;
      d[i] = val;
      d[i + 1] = val;
      d[i + 2] = val;
    }
    ctx.putImageData(imgData, 0, 0);

    return canvas;
  };

  // Perform OCR and Fuzzy Match
  const processImageForOCR = async (imageSource, isFileInput = false) => {
    setIsProcessing(true);
    setProcessStatus('กำลังเตรียมภาพ...');

    try {
      const processedCanvas = preprocessImage(imageSource, isFileInput);
      if (!processedCanvas) {
        throw new Error('ไม่สามารถประมวลผลรูปภาพได้');
      }

      setProcessStatus('กำลังอ่านตัวหนังสือ (AI OCR)...');

      // Lazy load Tesseract worker only when needed (keeps main app lightweight!)
      const { createWorker } = await import('tesseract.js');
      
      if (!tesseractWorkerRef.current) {
        setProcessStatus('กำลังเตรียม AI Engine...');
        const worker = await createWorker('eng');
        tesseractWorkerRef.current = worker;
      }

      const worker = tesseractWorkerRef.current;
      setProcessStatus('กำลังวิเคราะห์รายละเอียด...');
      const { data } = await worker.recognize(processedCanvas);
      const text = data && data.text ? data.text.trim() : '';

      if (!text) {
        setProcessStatus('ไม่พบตัวหนังสือในบริเวณกรอบ กรุณาลองจัดมุมกล้องอีกครั้ง');
        setMatches([]);
        setIsProcessing(false);
        return;
      }

      setProcessStatus('กำลังคำนวณความน่าจะเป็น...');
      const matchedResults = matchScannedText(text, inventory, items);
      setMatches(matchedResults);

      if (matchedResults.length === 0) {
        setProcessStatus('อ่านข้อความได้แล้ว แต่ไม่พบรายการพัสดุหรือ Lot ที่ตรงกันในคลัง');
      } else {
        setProcessStatus(`ประมวลผลสำเร็จ พบ ${matchedResults.length} รายการที่น่าจะเป็นไปได้`);
      }
    } catch (err) {
      console.error("OCR process error:", err);
      setProcessStatus('เกิดข้อผิดพลาดในการอ่านข้อความ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCapture = () => {
    if (!videoRef.current) return;
    processImageForOCR(videoRef.current, false);
  };

  const handleFileUpload = (e) => {
    const inputEl = e.target;
    const file = inputEl.files && inputEl.files[0];
    if (!file) return;

    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      inputEl.value = '';
      processImageForOCR(img, true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      inputEl.value = '';
      setProcessStatus('ไม่สามารถเปิดไฟล์รูปภาพได้ กรุณาเลือกไฟล์ภาพที่ถูกต้อง');
    };
    img.src = url;
  };

  const handleSelect = (candidate) => {
    if (onSelectMatch && candidate) {
      onSelectMatch(candidate.searchKeyword || candidate.itemName);
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.88)',
      backdropFilter: 'blur(8px)',
      WebkitBackdropFilter: 'blur(8px)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 99999,
      padding: '1rem'
    }}>
      <div className="glass card" style={{
        maxWidth: '680px',
        width: '100%',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        borderRadius: '16px',
        border: '1px solid var(--accent-color, #0ea5e9)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
        overflow: 'hidden'
      }}>
        {/* Modal Header */}
        <div style={{
          padding: '1rem 1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          borderBottom: '1px solid var(--glass-border)',
          background: 'rgba(255, 255, 255, 0.03)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, #0ea5e9, #6366f1)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff'
            }}>
              <Camera size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                กล้องสแกนพัสดุอัจฉริยะ <Sparkles size={16} color="#f59e0b" />
              </h3>
              <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                ส่องข้อความหรือรหัส Lot ข้างกล่อง เพื่อค้นหาพัสดุในคลังอัตโนมัติ (On-Device 100%)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid var(--glass-border)',
              borderRadius: '8px',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '0.4rem',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ overflowY: 'auto', padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Camera Viewport Container */}
          <div style={{
            position: 'relative',
            width: '100%',
            height: '280px',
            backgroundColor: '#000',
            borderRadius: '12px',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'inset 0 0 20px rgba(0,0,0,0.8)'
          }}>
            {/* Live Video */}
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: cameraError ? 'none' : 'block'
              }}
            />

            {/* Loading indicator while camera is starting */}
            {isCameraLoading && !cameraError && (
              <div style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.72)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.6rem',
                color: '#38bdf8',
                zIndex: 5
              }}>
                <Loader2 size={28} className="spin" />
                <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>กำลังเปิดกล้อง...</span>
              </div>
            )}

            {/* Error Message if camera failed */}
            {cameraError && (
              <div style={{
                padding: '1.25rem',
                textAlign: 'center',
                color: '#f87171',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.6rem'
              }}>
                <AlertCircle size={32} />
                <p style={{ fontSize: '0.83rem', margin: 0, lineHeight: 1.4 }}>{cameraError}</p>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '0.25rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => startCamera(currentDeviceId)}
                    style={{ fontSize: '0.8rem', padding: '0.4rem 0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                  >
                    <RefreshCw size={14} /> ลองเปิดกล้องใหม่
                  </button>
                  <label className="btn btn-primary" style={{ cursor: 'pointer', fontSize: '0.8rem', padding: '0.4rem 0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Camera size={14} /> ถ่ายด้วยกล้องมือถือ
                    <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} style={{ display: 'none' }} />
                  </label>
                </div>
              </div>
            )}

            {/* Viewfinder Target Guide */}
            {!cameraError && (
              <div style={{
                position: 'absolute',
                top: '25%',
                left: '15%',
                width: '70%',
                height: '50%',
                border: '2px dashed #10b981',
                borderRadius: '10px',
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <span style={{
                  color: '#fff',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  backgroundColor: 'rgba(0, 0, 0, 0.65)',
                  padding: '0.2rem 0.5rem',
                  borderRadius: '4px',
                  letterSpacing: '0.5px'
                }}>
                  เล็งตัวหนังสือข้างกล่องในกรอบนี้
                </span>
              </div>
            )}

            {/* Camera Controls Overlay (Torch, Switch Camera) */}
            {!cameraError && (
              <div style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                display: 'flex',
                gap: '0.5rem'
              }}>
                {hasTorch && (
                  <button
                    type="button"
                    onClick={toggleTorch}
                    style={{
                      background: torchOn ? '#f59e0b' : 'rgba(0,0,0,0.6)',
                      color: torchOn ? '#000' : '#fff',
                      border: 'none',
                      borderRadius: '50%',
                      width: '36px',
                      height: '36px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                    title="เปิด/ปิด ไฟฉาย"
                  >
                    <Zap size={16} />
                  </button>
                )}
                {devices.length > 1 && (
                  <button
                    type="button"
                    onClick={switchCamera}
                    style={{
                      background: 'rgba(0,0,0,0.6)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '50%',
                      width: '36px',
                      height: '36px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                    title="สลับกล้องหน้า/หลัง"
                  >
                    <RefreshCw size={16} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleCapture}
              disabled={isProcessing || !isStreamReady}
              style={{
                padding: '0.65rem 1.35rem',
                fontSize: '0.9rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                border: 'none',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                opacity: (isProcessing || !isStreamReady) ? 0.6 : 1,
                cursor: (isProcessing || !isStreamReady) ? 'not-allowed' : 'pointer'
              }}
            >
              {isProcessing ? (
                <>
                  <Loader2 size={18} className="spin" /> {processStatus}
                </>
              ) : (
                <>
                  <Camera size={18} /> ถ่ายและสแกนข้อความ (AI Scan)
                </>
              )}
            </button>

            <label
              className="btn btn-secondary"
              style={{
                padding: '0.6rem 1rem',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'pointer'
              }}
              title="เปิดแอปกล้องของมือถือถ่ายภาพโดยตรง (ใช้ได้ทุกรุ่นแม้กล้องสดไม่ขึ้น)"
            >
              <Camera size={15} /> ถ่ายผ่านกล้องเครื่อง
              <input type="file" accept="image/*" capture="environment" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>

            <label
              className="btn btn-secondary"
              style={{
                padding: '0.6rem 1rem',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                cursor: 'pointer'
              }}
            >
              <Upload size={15} /> เลือกภาพจากเครื่อง
              <input type="file" accept="image/*" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
          </div>

          {/* Status Bar */}
          {processStatus && (
            <div style={{
              padding: '0.5rem 0.85rem',
              borderRadius: '8px',
              fontSize: '0.8rem',
              background: 'rgba(255, 255, 255, 0.03)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: isProcessing ? 'var(--accent-color)' : 'var(--text-secondary)'
            }}>
              {isProcessing ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} color="#f59e0b" />}
              <span>{processStatus}</span>
            </div>
          )}

          {/* Matched Candidates Result List */}
          {matches.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Check size={16} color="var(--success)" /> รายการที่น่าจะเป็นไปได้ (เลือกเพื่อค้นหา):
              </div>

              {matches.map((item, idx) => {
                const isHighConfidence = item.confidence >= 75;
                return (
                  <div
                    key={idx}
                    onClick={() => handleSelect(item)}
                    style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '10px',
                      background: idx === 0 ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                      border: idx === 0 ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--glass-border)',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent-color)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = idx === 0 ? 'rgba(16, 185, 129, 0.35)' : 'var(--glass-border)'; }}
                  >
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                        <span style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '0.15rem 0.5rem',
                          borderRadius: '4px',
                          background: isHighConfidence ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                          color: isHighConfidence ? '#10b981' : '#f59e0b',
                          border: isHighConfidence ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245, 158, 11, 0.3)'
                        }}>
                          🎯 มั่นใจ {item.confidence}%
                        </span>
                        <strong style={{ fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                          {item.itemName}
                        </strong>
                      </div>

                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                        {item.supplierLot && (
                          <span>Lot: <strong style={{ color: 'var(--accent-color)' }}>{item.supplierLot}</strong></span>
                        )}
                        {item.inhouseLot && (
                          <span>QC Lot: <strong style={{ color: 'var(--text-secondary)' }}>{item.inhouseLot}</strong></span>
                        )}
                        {item.location && (
                          <span>ที่เก็บ: <strong>{item.location}</strong></span>
                        )}
                        {item.remainingQty !== undefined && (
                          <span>คงเหลือ: <strong>{Number(item.remainingQty).toLocaleString()} {item.unit}</strong></span>
                        )}
                      </div>

                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.3rem', fontStyle: 'italic' }}>
                        เหตุผล: {item.matchReason}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{
                        padding: '0.4rem 0.8rem',
                        fontSize: '0.8rem',
                        whiteSpace: 'nowrap',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem'
                      }}
                    >
                      เลือก <ArrowRight size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </div>
  );
};

export default SmartCameraModal;
