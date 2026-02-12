"use client";

import { useEffect, useRef, useState } from "react";
import * as faceapi from "face-api.js";

export default function FaceCam() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [typedNarrative, setTypedNarrative] = useState("");

  const bunkerNarrative =
    'El mundo exterior esta contaminado o invadido por zombies. Solo los "humanos verificados" pueden entrar para evitar que los mutantes se cuelen.';

  async function ensureModelsLoaded() {
    if (modelsLoaded) return true;

    try {
      setError(null);
      const modelUrl = "/models";

      await faceapi.nets.tinyFaceDetector.loadFromUri(modelUrl);
      await faceapi.nets.faceLandmark68Net.loadFromUri(modelUrl);
      await faceapi.nets.faceRecognitionNet.loadFromUri(modelUrl);

      setModelsLoaded(true);
      return true;
    } catch (e) {
      console.error(e);
      setError("No se pudieron cargar los modelos. Revisa /public/models y la ruta /models.");
      return false;
    }
  }

  async function ensureCameraStarted() {
    if (cameraReady && streamRef.current) return true;

    try {
      setError(null);

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });

      streamRef.current = stream;

      if (!videoRef.current) {
        setError("No se pudo enlazar la camara al reproductor de video.");
        return false;
      }

      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraReady(true);
      return true;
    } catch (e) {
      console.error(e);
      setError("No se pudo acceder a la camara. Revisa permisos del navegador.");
      return false;
    }
  }

  async function ensureCaptureReady() {
    setIsBootstrapping(true);
    const cameraOk = await ensureCameraStarted();
    const modelsOk = cameraOk ? await ensureModelsLoaded() : false;
    setIsBootstrapping(false);
    return cameraOk && modelsOk;
  }

  function euclideanDistance(a: number[], b: number[]) {
    return Math.sqrt(a.reduce((sum, val, i) => sum + (val - b[i]) ** 2, 0));
  }

  function wait(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function analyzeSnapshotAndSave() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!modelsLoaded) {
      setError("Modelos no cargados todavia.");
      return;
    }

    setInfo(null);
    setDistance(null);

    const detection = await faceapi
      .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) {
      setError("No se detecto ninguna cara. Prueba con mas luz y mirando a camara.");
      return;
    }

    setError(null);

    const descriptor = Array.from(detection.descriptor);
    localStorage.setItem("face_descriptor_demo", JSON.stringify(descriptor));
    setInfo("Registro OK: cara detectada y descriptor guardado en localStorage (face_descriptor_demo).");
    setIsVerified(true);
    setTimeout(() => setIsVerified(false), 1800);
  }

  async function loginWithFace() {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!modelsLoaded) {
      setError("Modelos no cargados todavia.");
      return;
    }

    const stored = localStorage.getItem("face_descriptor_demo");
    if (!stored) {
      setError("No hay cara registrada. Pulsa primero Capturar + Registrar.");
      return;
    }

    setInfo(null);
    setDistance(null);

    const storedDescriptor = JSON.parse(stored) as number[];

    const detection = await faceapi
      .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions())
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!detection) {
      setError("No se detecto ninguna cara para el login.");
      return;
    }

    const currentDescriptor = Array.from(detection.descriptor);
    const d = euclideanDistance(storedDescriptor, currentDescriptor);
    setDistance(d);

    const threshold = 0.55;
    if (d < threshold) {
      setError(null);
      setInfo(`Login correcto (distancia ${d.toFixed(3)} < ${threshold})`);
      setIsVerified(true);
      setTimeout(() => setIsVerified(false), 1800);
    } else {
      setInfo(null);
      setError(`Login fallido (distancia ${d.toFixed(3)} >= ${threshold})`);
    }
  }

  async function capture(then: "save" | "login") {
    const canCapture = await ensureCaptureReady();
    if (!canCapture) return;

    if (then === "save") {
      setIsScanning(true);
      await wait(1450);
    }

    try {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;

      const w = video.videoWidth;
      const h = video.videoHeight;

      if (!w || !h) {
        setError("La camara aun no esta lista (videoWidth/videoHeight = 0).");
        return;
      }

      canvas.width = w;
      canvas.height = h;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, w, h);

      if (then === "save") await analyzeSnapshotAndSave();
      if (then === "login") await loginWithFace();
    } finally {
      if (then === "save") setIsScanning(false);
    }
  }

  function resetRegisteredFace() {
    localStorage.removeItem("face_descriptor_demo");
    setError(null);
    setInfo("Registro borrado. Vuelve a capturar para registrar de nuevo.");
    setDistance(null);
    setIsVerified(false);
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (cameraReady) {
      setTypedNarrative("");
      return;
    }

    setTypedNarrative("");
    let index = 0;
    const timer = setInterval(() => {
      index += 1;
      setTypedNarrative(bunkerNarrative.slice(0, index));
      if (index >= bunkerNarrative.length) {
        clearInterval(timer);
      }
    }, 24);

    return () => clearInterval(timer);
  }, [cameraReady]);

  return (
    <div style={{ display: "grid", gap: 12, maxWidth: 900, margin: "0 auto" }}>
      <h2 className="rye-regular" style={{ fontSize: 20, textAlign: "center", color: "#ffffff" }}>
        Registra tu ADN o muere
      </h2>

      <p style={{ opacity: 0.9, textAlign: "center", color: "#ffffff" }}>
        Camara: {cameraReady ? "OK" : "Pendiente"} - Modelos: {modelsLoaded ? "OK" : "Pendiente"}
        {distance !== null ? ` - Distancia: ${distance.toFixed(3)}` : ""}
        {isBootstrapping ? " - Inicializando..." : ""}
        {isScanning ? " - Escaneando rostro..." : ""}
      </p>

      {error && (
        <div
          style={{
            padding: 12,
            border: "1px solid #ff0000",
            borderRadius: 8,
            color: "#ff0000",
          }}
        >
          {error}
        </div>
      )}

      {info && (
        <div
          style={{
            padding: 12,
            border: "1px solid #39FF14",
            borderRadius: 8,
            color: "#39FF14",
          }}
        >
          {info}
        </div>
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          gap: 20,
          flexWrap: "nowrap",
        }}
      >
        <div className="blood-frame rounded-xl" style={{ flex: "0 1 520px" }}>
          <div style={{ position: "relative", borderRadius: 12, overflow: "hidden" }}>
            <video
              ref={videoRef}
              playsInline
              muted
              style={{
                width: "100%",
                minHeight: 320,
                borderRadius: 12,
                border: "none",
                display: cameraReady ? "block" : "none",
              }}
            />

            {!cameraReady && (
              <div
                style={{
                  width: "100%",
                  minHeight: 320,
                  borderRadius: 12,
                  border: "none",
                  display: "grid",
                  placeItems: "center",
                  padding: 24,
                  textAlign: "center",
                  lineHeight: 1.5,
                  background: "#000000",
                  color: "#ffffff",
                }}
              >
                {typedNarrative}
              </div>
            )}

            {cameraReady && isScanning && (
              <div className="face-scan-overlay" aria-hidden="true">
                <div className="face-scan-line" />
                <div className="face-scan-processing">Procesando...</div>
              </div>
            )}

            {cameraReady && isVerified && !isScanning && (
              <div className="face-verified-overlay" aria-hidden="true">
                <div className="face-verified-check">?</div>
                <div className="face-verified-text">ADN Verificado</div>
              </div>
            )}

            {cameraReady && !!error && !isScanning && (
              <div className="face-rejected-overlay" aria-hidden="true">
                <div className="face-rejected-x">X</div>
                <div className="face-rejected-text">ADN sospechoso, intenta de nuevo</div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "grid", gap: 10, width: 320 }}>
          <button
            className="rye-regular button-hover-white blood-button"
            onClick={() => capture("save")}
            disabled={isBootstrapping || isScanning}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #000000",
              backgroundColor: "#39FF14",
              cursor: isBootstrapping || isScanning ? "not-allowed" : "pointer",
              fontWeight: 700,
              textAlign: "left",
            }}
          >
            Capturar + Registrar (guardar descriptor)
          </button>

          <button
            className="rye-regular button-hover-white blood-button"
            onClick={() => capture("login")}
            disabled={isBootstrapping || isScanning}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #000000",
              backgroundColor: "#31F5FF",
              cursor: isBootstrapping || isScanning ? "not-allowed" : "pointer",
              fontWeight: 700,
              textAlign: "left",
            }}
          >
            Capturar + Login (comparar)
          </button>

          <button
            className="rye-regular button-hover-white blood-button"
            onClick={resetRegisteredFace}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #000000",
              backgroundColor: "#5A0A0A",
              fontWeight: 700,
              textAlign: "left",
            }}
          >
            Borrar registro
          </button>
        </div>
      </div>

      <div className="blood-frame rounded-xl">
        <canvas
          ref={canvasRef}
          style={{ width: "100%", borderRadius: 12, border: "none", display: "block" }}
        />
      </div>
    </div>
  );
}
