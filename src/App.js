import React, { useState, useRef } from "react";
import "./App.css";

export default function App() {
  const [noiseType, setNoiseType] = useState("None");
  const [recording, setRecording] = useState(false);
  const [noiseLevel, setNoiseLevel] = useState(0);
  const [maxFreq, setMaxFreq] = useState(0);
  const [highestFreqDetected, setHighestFreqDetected] = useState(0);

  const canvasWaveRef = useRef(null);
  const canvasFreqRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);
  const streamRef = useRef(null);

  const draw = (analyser) => {
    const canvas = canvasWaveRef.current;
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;

    const bufferLength = analyser.fftSize;
    const timeData = new Uint8Array(bufferLength);
    analyser.getByteTimeDomainData(timeData);

    ctx.fillStyle = "#f8f8f8";
    ctx.fillRect(0, 0, width, height);

    ctx.lineWidth = 2;
    ctx.strokeStyle = "#4A90E2";
    ctx.beginPath();

    const sliceWidth = width / bufferLength;
    let x = 0;
    for (let i = 0; i < bufferLength; i++) {
      const v = timeData[i] / 128.0;
      const y = (v * height) / 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      x += sliceWidth;
    }
    ctx.lineTo(width, height / 2);
    ctx.stroke();
  };

  const drawFreq = (analyser, audioContext) => {
    const canvas = canvasFreqRef.current;
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;

    const freqData = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(freqData);

    ctx.fillStyle = "#fafafa";
    ctx.fillRect(0, 0, width, height);

    const barWidth = width / freqData.length;
    let maxVal = 0;
    let maxIdx = 0;
    for (let i = 0; i < freqData.length; i++) {
      const val = freqData[i];
      if (val > maxVal) {
        maxVal = val;
        maxIdx = i;
      }
      ctx.fillStyle = "#4A90E2";
      const h = (val / 255) * height;
      ctx.fillRect(i * barWidth, height - h, barWidth - 1, h);
    }

    const frequency = Math.round((maxIdx * audioContext.sampleRate) / analyser.fftSize);
    setMaxFreq(frequency);

    
    setHighestFreqDetected((prevHighest) => {
      if (frequency > prevHighest) {
        
        if (frequency < 500) setNoiseType("Soft");
        else if (frequency < 1000) setNoiseType("Communication");
        else setNoiseType("Harsh");

        return frequency;
      }
      return prevHighest;
    });
  };

  const renderLoop = (analyser, audioContext) => {
    draw(analyser);
    drawFreq(analyser, audioContext);

    const timeBuffer = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(timeBuffer);
    let sum = 0;
    for (let i = 0; i < timeBuffer.length; i++) {
      const v = timeBuffer[i] - 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / timeBuffer.length);
    setNoiseLevel(rms);

    rafRef.current = requestAnimationFrame(() => renderLoop(analyser, audioContext));
  };

  const recordAndDetect = async () => {
    if (recording) return;
    setRecording(true);
    setNoiseType("Detecting...");
    setMaxFreq(0);
    setNoiseLevel(0);
    setHighestFreqDetected(0);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      audioCtxRef.current = audioContext;

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      const waveCanvas = canvasWaveRef.current;
      const freqCanvas = canvasFreqRef.current;
      waveCanvas.width = waveCanvas.clientWidth * window.devicePixelRatio;
      waveCanvas.height = waveCanvas.clientHeight * window.devicePixelRatio;
      freqCanvas.width = freqCanvas.clientWidth * window.devicePixelRatio;
      freqCanvas.height = freqCanvas.clientHeight * window.devicePixelRatio;

      waveCanvas.getContext("2d").scale(window.devicePixelRatio, window.devicePixelRatio);
      freqCanvas.getContext("2d").scale(window.devicePixelRatio, window.devicePixelRatio);

      renderLoop(analyser, audioContext);

      setTimeout(() => {
        cancelAnimationFrame(rafRef.current);
        stream.getTracks().forEach((t) => t.stop());
        try { audioContext.close(); } catch (e) {}
        setRecording(false);
      }, 4000);
    } catch (err) {
      console.error("Microphone error:", err);
      setRecording(false);
      setNoiseType("Error");
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h1 className="title">Smart Noise Tagger</h1>

        <button
          className="record-btn"
          onClick={recordAndDetect}
          disabled={recording}
        >
          {recording ? "Detecting..." : "Start Detection"}
        </button>

        <h2 className="detected">
          Detected Noise: <span className="highlight">{noiseType}</span>
        </h2>

        <p className="noise-level">Noise Level: {noiseLevel.toFixed(2)}</p>
        <p className="freq-level">Current Frequency: {maxFreq} Hz</p>
        <p className="freq-level">Highest Frequency Detected: {highestFreqDetected} Hz</p>

        <div className="graphs">
          <canvas ref={canvasWaveRef} className="wave-canvas" />
          <canvas ref={canvasFreqRef} className="freq-canvas" />
        </div>
      </div>
    </div>
  );
}
