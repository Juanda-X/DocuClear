(() => {
  "use strict";

  const OP_LABELS = {
    grayscale: "RGB ke Grayscale",
    binary: "RGB ke Biner",
    hsv: "RGB ke HSV",
    ycbcr: "RGB ke YCbCr",
    "arith-add": "Aritmetika: Penjumlahan (+)",
    "arith-sub": "Aritmetika: Pengurangan (-)",
    "arith-mul": "Aritmetika: Perkalian (*)",
    "arith-div": "Aritmetika: Pembagian (/)",
    "logic-and": "Logika: AND",
    "logic-or": "Logika: OR",
    "logic-not": "Logika: NOT",
    "logic-xor": "Logika: XOR",
    intensity: "Brightness & Contrast",
    negative: "Image Negative",
    "global-thresh": "Global Thresholding",
    otsu: "Otsu Auto Threshold",
    adaptive: "Adaptive Thresholding",
    "hist-stretch": "Histogram Stretching",
    "hist-equalize": "Histogram Equalization (CDF)",
    "hist-match": "Histogram Matching",
    geometry: "Transformasi Geometri",
    gamma: "Gamma Correction",
    unsharp: "Unsharp Masking",
    highboost: "High-Boost Filtering",
    sharpen: "Sharpening 3x3",
    smoothing: "Smoothing (Gaussian 3x3)",
    "compress-lossy": "Pemampatan Lossy (JPEG/DCT)"
  };

  const MAX_CANVAS_DIM = 1400;

  // DOM Elements
  const fileInput = document.getElementById("file-input");
  const fileInputB = document.getElementById("file-input-b");
  const dropZone = document.getElementById("drop-zone");
  const uploadTriggerLabel = document.getElementById("upload-trigger-label");
  const uploadBLabel = document.getElementById("upload-b-label");
  const sampleBtn = document.getElementById("sample-btn");
  const heroSampleBtn = document.getElementById("hero-sample-btn");
  const resetBtn = document.getElementById("reset-btn");
  const downloadBtn = document.getElementById("download-btn");

  const tabButtons = Array.from(document.querySelectorAll(".btn-tab"));
  const tabPanels = Array.from(document.querySelectorAll(".tab-panel"));
  const algoButtons = Array.from(document.querySelectorAll(".btn-algo"));
  const histModeButtons = Array.from(document.querySelectorAll(".btn-hist-mode"));

  // Sliders & Geometry toggles
  const brightnessRange = document.getElementById("brightness-range");
  const contrastRange = document.getElementById("contrast-range");
  const thresholdRange = document.getElementById("threshold-range");
  const transXRange = document.getElementById("trans-x");
  const transYRange = document.getElementById("trans-y");
  const rotateRange = document.getElementById("rotate-range");
  const scaleRange = document.getElementById("scale-range");
  const gammaRange = document.getElementById("gamma-range");
  const jpegQualityRange = document.getElementById("jpeg-quality");
  const flipHBtn = document.getElementById("flip-h-btn");
  const flipVBtn = document.getElementById("flip-v-btn");

  const brightnessVal = document.getElementById("brightness-val");
  const contrastVal = document.getElementById("contrast-val");
  const thresholdVal = document.getElementById("threshold-val");
  const transXVal = document.getElementById("trans-x-val");
  const transYVal = document.getElementById("trans-y-val");
  const rotateVal = document.getElementById("rotate-val");
  const scaleVal = document.getElementById("scale-val");
  const gammaVal = document.getElementById("gamma-val");
  const jpegQualityVal = document.getElementById("jpeg-quality-val");

  // Status & Previews
  const errorBanner = document.getElementById("error-banner");
  const errorMessage = document.getElementById("error-message");
  const fileMeta = document.getElementById("file-meta");
  const fileMetaB = document.getElementById("file-meta-b");
  const statusText = document.getElementById("status-text");

  const originalCanvas = document.getElementById("original-canvas");
  const processedCanvas = document.getElementById("processed-canvas");
  const histogramCanvas = document.getElementById("histogram-canvas");
  const originalEmpty = document.getElementById("original-empty");
  const processedEmpty = document.getElementById("processed-empty");
  const processedLoading = document.getElementById("processed-loading");
  const originalDims = document.getElementById("original-dims");
  const processedDims = document.getElementById("processed-dims");
  const histogramMeta = document.getElementById("histogram-meta");

  const compressMetrics = document.getElementById("compress-metrics");
  const metricRaw = document.getElementById("metric-raw");
  const metricQLabel = document.getElementById("metric-q-label");
  const metricJpeg = document.getElementById("metric-jpeg");
  const metricRle = document.getElementById("metric-rle");
  const metricHuffman = document.getElementById("metric-huffman");

  const origCtx = originalCanvas.getContext("2d", { willReadFrequently: true });
  const procCtx = processedCanvas.getContext("2d", { willReadFrequently: true });
  const histCtx = histogramCanvas.getContext("2d");

  // State
  let currentOp = "grayscale";
  let currentHistMode = "grayscale";
  let currentFileName = "dokumen";
  let hasImage = false;
  let sourceImageData = null;
  let secondaryImageRaw = null; // { width, height, imgEl } or generated
  let secondaryScaledData = null;
  let lastProcessedData = null;
  let flipH = false;
  let flipV = false;

  function showError(msg) {
    errorMessage.textContent = msg;
    errorBanner.hidden = false;
  }

  function clearError() {
    errorBanner.hidden = true;
    errorMessage.textContent = "";
  }

  function formatBytes(bytes) {
    if (!bytes && bytes !== 0) return "-";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function clamp255(v) {
    return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  }

  function switchTab(tabName) {
    tabButtons.forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.setAttribute("aria-selected", String(active));
    });
    tabPanels.forEach((panel) => {
      panel.hidden = panel.id !== `panel-${tabName}`;
    });
  }

  function setOperation(op) {
    currentOp = op;
    algoButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.op === op));
    });
    processedDims.textContent = OP_LABELS[op] || op;
    if (hasImage && sourceImageData) {
      runProcessing();
    }
  }

  function buildSecondaryImageData(width, height) {
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const ctx = off.getContext("2d");

    if (secondaryImageRaw) {
      ctx.drawImage(secondaryImageRaw, 0, 0, width, height);
    } else {
      // Built-in deterministic pattern Citra B when user hasn't uploaded one
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.5, "#9a9a9a");
      grad.addColorStop(1, "#303030");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#171717";
      ctx.fillRect(Math.round(width * 0.25), Math.round(height * 0.25), Math.round(width * 0.5), Math.round(height * 0.5));
    }
    return ctx.getImageData(0, 0, width, height);
  }

  function drawSourceToCanvas(sourceWidth, sourceHeight, drawFn, labelName, sizeBytes) {
    clearError();
    const scale = Math.min(1, MAX_CANVAS_DIM / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));

    originalCanvas.width = width;
    originalCanvas.height = height;
    processedCanvas.width = width;
    processedCanvas.height = height;

    drawFn(origCtx, width, height);
    sourceImageData = origCtx.getImageData(0, 0, width, height);
    secondaryScaledData = buildSecondaryImageData(width, height);

    hasImage = true;
    currentFileName = labelName.replace(/\.[^.]+$/, "") || "dokumen";

    originalEmpty.hidden = true;
    originalCanvas.hidden = false;
    originalDims.textContent = `${width} x ${height} px`;

    const sizePart = sizeBytes ? ` (${formatBytes(sizeBytes)})` : "";
    fileMeta.textContent = `Berkas aktif: ${labelName}${sizePart}`;

    resetBtn.disabled = false;
    runProcessing();
  }

  function handleFile(file, isSecondary = false) {
    if (!file) return;
    if (!file.type || !file.type.startsWith("image/")) {
      showError("Format berkas tidak didukung. Unggah gambar berformat PNG, JPG, WebP, atau BMP.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        if (isSecondary) {
          secondaryImageRaw = img;
          fileMetaB.textContent = `Citra B aktif: ${file.name} (${img.naturalWidth} x ${img.naturalHeight} px)`;
          if (hasImage && sourceImageData) {
            secondaryScaledData = buildSecondaryImageData(sourceImageData.width, sourceImageData.height);
            runProcessing();
          }
        } else {
          drawSourceToCanvas(
            img.naturalWidth,
            img.naturalHeight,
            (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
            file.name,
            file.size
          );
        }
      };
      img.onerror = () => {
        showError("Gambar gagal dimuat. Pastikan berkas tidak rusak dan coba gambar lain.");
      };
      img.src = reader.result;
    };
    reader.onerror = () => {
      showError("Berkas gagal dibaca oleh browser. Silakan coba lagi.");
    };
    reader.readAsDataURL(file);
  }

  function loadSampleDocument() {
    const w = 720;
    const h = 520;
    drawSourceToCanvas(
      w,
      h,
      (ctx, width, height) => {
        const bgGrad = ctx.createLinearGradient(0, 0, width, height);
        bgGrad.addColorStop(0, "#edeae2");
        bgGrad.addColorStop(0.55, "#d8d3c8");
        bgGrad.addColorStop(1, "#a7a196");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        for (let i = 0; i < 1800; i += 1) {
          const x = (i * 73) % width;
          const y = (i * 137) % height;
          ctx.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.03)" : "rgba(255,255,255,0.04)";
          ctx.fillRect(x, y, 2, 2);
        }

        ctx.fillStyle = "#3f3d39";
        ctx.font = "600 24px Geist, Arial, sans-serif";
        ctx.fillText("CATATAN RAPAT OPERASIONAL", 48, 72);

        ctx.strokeStyle = "#6e6a63";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(48, 92);
        ctx.lineTo(width - 48, 92);
        ctx.stroke();

        const lines = [
          "Tanggal  : 22 Desember 2026",
          "Lokasi   : Ruang Arsip Lantai 2",
          "",
          "Ringkasan tindak lanjut:",
          "1. Digitalisasi arsip faktur bulan Oktober selesai.",
          "2. Verifikasi nomor seri dokumen sebelum pengarsipan.",
          "3. Simpan hasil pindai dalam format PNG beresolusi tinggi.",
          "4. Jadwalkan pemeriksaan ulang kualitas cetak minggu depan."
        ];

        ctx.font = "400 18px Geist, Arial, sans-serif";
        lines.forEach((line, idx) => {
          ctx.fillStyle = idx > 4 ? "#4f4c46" : "#3a3834";
          ctx.fillText(line, 48, 140 + idx * 36);
        });

        const shadowGrad = ctx.createRadialGradient(width * 0.78, height * 0.78, 20, width * 0.78, height * 0.78, 260);
        shadowGrad.addColorStop(0, "rgba(40, 38, 34, 0.35)");
        shadowGrad.addColorStop(1, "rgba(40, 38, 34, 0)");
        ctx.fillStyle = shadowGrad;
        ctx.fillRect(0, 0, width, height);
      },
      "contoh-dokumen.png",
      0
    );

    const workspaceEl = document.getElementById("workspace");
    if (workspaceEl) {
      workspaceEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function runProcessing() {
    if (!sourceImageData) return;

    processedEmpty.hidden = true;
    processedCanvas.hidden = true;
    processedLoading.hidden = false;
    downloadBtn.disabled = true;
    statusText.textContent = `Memproses citra dengan ${OP_LABELS[currentOp]}...`;

    requestAnimationFrame(() => {
      setTimeout(() => {
        const start = performance.now();
        const { width, height, data } = sourceImageData;
        const output = procCtx.createImageData(width, height);
        const dst = output.data;

        if (currentOp === "compress-lossy") {
          runLossyCompression(width, height, start);
          return;
        }

        switch (currentOp) {
          case "grayscale":
            opGrayscale(data, dst, width * height);
            break;
          case "binary":
            opGlobalThreshold(data, dst, width * height, 128);
            break;
          case "hsv":
            opRgbToHsv(data, dst, width * height);
            break;
          case "ycbcr":
            opRgbToYcbcr(data, dst, width * height);
            break;
          case "arith-add":
          case "arith-sub":
          case "arith-mul":
          case "arith-div":
            opArithmetic(data, secondaryScaledData.data, dst, width * height, currentOp);
            break;
          case "logic-and":
          case "logic-or":
          case "logic-not":
          case "logic-xor":
            opLogic(data, secondaryScaledData.data, dst, width * height, currentOp);
            break;
          case "intensity":
            opIntensity(data, dst, width * height, Number(brightnessRange.value), Number(contrastRange.value));
            break;
          case "negative":
            opNegative(data, dst, width * height);
            break;
          case "global-thresh":
            opGlobalThreshold(data, dst, width * height, Number(thresholdRange.value));
            break;
          case "otsu":
            opOtsuThreshold(data, dst, width, height);
            break;
          case "adaptive":
            opAdaptiveThreshold(data, dst, width, height);
            break;
          case "hist-stretch":
            opHistogramStretch(data, dst, width * height);
            break;
          case "hist-equalize":
            opHistogramEqualize(data, dst, width * height);
            break;
          case "hist-match":
            opHistogramMatch(data, secondaryScaledData.data, dst, width * height);
            break;
          case "geometry":
            opGeometry(data, dst, width, height);
            break;
          case "gamma":
            opGamma(data, dst, width * height, Number(gammaRange.value));
            break;
          case "unsharp":
            opUnsharpMasking(data, dst, width, height, 1.4);
            break;
          case "highboost":
            opHighBoost(data, dst, width, height, 1.8);
            break;
          case "sharpen":
            opSharpen3x3(data, dst, width, height);
            break;
          case "smoothing":
            opGaussian3x3(data, dst, width, height);
            break;
          default:
            opGrayscale(data, dst, width * height);
        }

        procCtx.putImageData(output, 0, 0);
        lastProcessedData = output;
        finishProcessing(start);
      }, 12);
    });
  }

  function finishProcessing(startTime) {
    processedLoading.hidden = true;
    processedCanvas.hidden = false;
    downloadBtn.disabled = false;

    const elapsed = Math.round(performance.now() - startTime);
    processedDims.textContent = `${OP_LABELS[currentOp]} (${elapsed} ms)`;
    statusText.textContent = `Selesai: ${OP_LABELS[currentOp]} dalam ${elapsed} ms.`;
    drawHistogram();
  }

  // --- Helpers ---
  function toLuminance(src, len) {
    const gray = new Uint8ClampedArray(len);
    for (let i = 0; i < len; i += 1) {
      const idx = i * 4;
      gray[i] = clamp255(0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2]);
    }
    return gray;
  }

  function writeGrayToRgba(gray, dst, src) {
    for (let i = 0; i < gray.length; i += 1) {
      const v = gray[i];
      const idx = i * 4;
      dst[idx] = v;
      dst[idx + 1] = v;
      dst[idx + 2] = v;
      dst[idx + 3] = src[idx + 3];
    }
  }

  // --- 1. Konversi Warna ---
  function opGrayscale(src, dst, len) {
    const gray = toLuminance(src, len);
    writeGrayToRgba(gray, dst, src);
  }

  function opRgbToHsv(src, dst, len) {
    for (let i = 0; i < len; i += 1) {
      const idx = i * 4;
      const r = src[idx] / 255;
      const g = src[idx + 1] / 255;
      const b = src[idx + 2] / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;

      let h = 0;
      if (d !== 0) {
        if (max === r) h = ((g - b) / d) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h = (h * 60 + 360) % 360;
      }
      const s = max === 0 ? 0 : d / max;
      const v = max;

      dst[idx] = clamp255((h / 360) * 255);
      dst[idx + 1] = clamp255(s * 255);
      dst[idx + 2] = clamp255(v * 255);
      dst[idx + 3] = src[idx + 3];
    }
  }

  function opRgbToYcbcr(src, dst, len) {
    for (let i = 0; i < len; i += 1) {
      const idx = i * 4;
      const r = src[idx];
      const g = src[idx + 1];
      const b = src[idx + 2];

      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      dst[idx] = clamp255(y);
      dst[idx + 1] = clamp255(cb);
      dst[idx + 2] = clamp255(cr);
      dst[idx + 3] = src[idx + 3];
    }
  }

  // --- 2. Operasi Piksel ---
  function opArithmetic(srcA, srcB, dst, len, mode) {
    for (let i = 0; i < len; i += 1) {
      const idx = i * 4;
      for (let c = 0; c < 3; c += 1) {
        const a = srcA[idx + c];
        const b = srcB[idx + c];
        let val = a;
        if (mode === "arith-add") val = a + b;
        else if (mode === "arith-sub") val = a - b;
        else if (mode === "arith-mul") val = (a * b) / 255;
        else if (mode === "arith-div") val = (a / Math.max(1, b)) * 128;
        dst[idx + c] = clamp255(val);
      }
      dst[idx + 3] = srcA[idx + 3];
    }
  }

  function opLogic(srcA, srcB, dst, len, mode) {
    const gA = toLuminance(srcA, len);
    const gB = toLuminance(srcB, len);
    const out = new Uint8ClampedArray(len);

    for (let i = 0; i < len; i += 1) {
      const a = gA[i] >= 128 ? 1 : 0;
      const b = gB[i] >= 128 ? 1 : 0;
      let res = 0;
      if (mode === "logic-and") res = a & b;
      else if (mode === "logic-or") res = a | b;
      else if (mode === "logic-not") res = a ? 0 : 1;
      else if (mode === "logic-xor") res = a ^ b;
      out[i] = res ? 255 : 0;
    }
    writeGrayToRgba(out, dst, srcA);
  }

  function opIntensity(src, dst, len, brightness, contrast) {
    const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
    for (let i = 0; i < len; i += 1) {
      const idx = i * 4;
      for (let c = 0; c < 3; c += 1) {
        const adjusted = factor * (src[idx + c] - 128) + 128 + brightness;
        dst[idx + c] = clamp255(adjusted);
      }
      dst[idx + 3] = src[idx + 3];
    }
  }

  function opNegative(src, dst, len) {
    for (let i = 0; i < len; i += 1) {
      const idx = i * 4;
      dst[idx] = 255 - src[idx];
      dst[idx + 1] = 255 - src[idx + 1];
      dst[idx + 2] = 255 - src[idx + 2];
      dst[idx + 3] = src[idx + 3];
    }
  }

  function opGlobalThreshold(src, dst, len, thresh) {
    const gray = toLuminance(src, len);
    const out = new Uint8ClampedArray(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = gray[i] >= thresh ? 255 : 0;
    }
    writeGrayToRgba(out, dst, src);
  }

  function opOtsuThreshold(src, dst, width, height) {
    const len = width * height;
    const gray = toLuminance(src, len);
    const hist = new Uint32Array(256);
    for (let i = 0; i < len; i += 1) hist[gray[i]] += 1;

    let sumTotal = 0;
    for (let t = 0; t < 256; t += 1) sumTotal += t * hist[t];

    let sumB = 0;
    let wB = 0;
    let maxVar = -1;
    let threshold = 128;

    for (let t = 0; t < 256; t += 1) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = len - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sumTotal - sumB) / wF;
      const v = wB * wF * (mB - mF) * (mB - mF);
      if (v > maxVar) {
        maxVar = v;
        threshold = t;
      }
    }

    const out = new Uint8ClampedArray(len);
    for (let i = 0; i < len; i += 1) out[i] = gray[i] <= threshold ? 0 : 255;
    writeGrayToRgba(out, dst, src);
  }

  function opAdaptiveThreshold(src, dst, width, height) {
    const len = width * height;
    const gray = toLuminance(src, len);
    const stride = width + 1;
    const integral = new Float64Array(stride * (height + 1));

    for (let y = 1; y <= height; y += 1) {
      let rowSum = 0;
      const srcRow = (y - 1) * width;
      const intRow = y * stride;
      const prevRow = (y - 1) * stride;
      for (let x = 1; x <= width; x += 1) {
        rowSum += gray[srcRow + (x - 1)];
        integral[intRow + x] = integral[prevRow + x] + rowSum;
      }
    }

    const radius = Math.max(8, Math.round(Math.min(width, height) * 0.025));
    const offsetC = 10;
    const out = new Uint8ClampedArray(len);

    for (let y = 0; y < height; y += 1) {
      const y1 = Math.max(0, y - radius);
      const y2 = Math.min(height - 1, y + radius);
      for (let x = 0; x < width; x += 1) {
        const x1 = Math.max(0, x - radius);
        const x2 = Math.min(width - 1, x + radius);
        const area = (x2 - x1 + 1) * (y2 - y1 + 1);
        const sum =
          integral[(y2 + 1) * stride + (x2 + 1)] -
          integral[y1 * stride + (x2 + 1)] -
          integral[(y2 + 1) * stride + x1] +
          integral[y1 * stride + x1];
        const idx = y * width + x;
        out[idx] = gray[idx] < sum / area - offsetC ? 0 : 255;
      }
    }
    writeGrayToRgba(out, dst, src);
  }

  // --- 3. Histogram Citra ---
  function opHistogramStretch(src, dst, len) {
    const gray = toLuminance(src, len);
    const hist = new Uint32Array(256);
    for (let i = 0; i < len; i += 1) hist[gray[i]] += 1;

    const lowTarget = Math.floor(len * 0.02);
    const highTarget = Math.floor(len * 0.98);
    let count = 0;
    let minVal = 0;
    let maxVal = 255;

    for (let v = 0; v < 256; v += 1) {
      count += hist[v];
      if (count >= lowTarget) {
        minVal = v;
        break;
      }
    }
    count = 0;
    for (let v = 255; v >= 0; v -= 1) {
      count += hist[v];
      if (len - count <= highTarget) {
        maxVal = v;
        break;
      }
    }

    const range = Math.max(1, maxVal - minVal);
    for (let i = 0; i < len; i += 1) {
      gray[i] = clamp255(((gray[i] - minVal) * 255) / range);
    }
    writeGrayToRgba(gray, dst, src);
  }

  function computeCdf(gray, len) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < len; i += 1) hist[gray[i]] += 1;
    const cdf = new Float64Array(256);
    let running = 0;
    for (let i = 0; i < 256; i += 1) {
      running += hist[i];
      cdf[i] = running / len;
    }
    return cdf;
  }

  function opHistogramEqualize(src, dst, len) {
    const gray = toLuminance(src, len);
    const cdf = computeCdf(gray, len);
    const out = new Uint8ClampedArray(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = clamp255(cdf[gray[i]] * 255);
    }
    writeGrayToRgba(out, dst, src);
  }

  function opHistogramMatch(srcA, srcB, dst, len) {
    const gA = toLuminance(srcA, len);
    const gB = toLuminance(srcB, len);
    const cdfA = computeCdf(gA, len);
    const cdfB = computeCdf(gB, len);

    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i += 1) {
      let best = 0;
      let minDiff = 2;
      for (let j = 0; j < 256; j += 1) {
        const diff = Math.abs(cdfA[i] - cdfB[j]);
        if (diff < minDiff) {
          minDiff = diff;
          best = j;
        }
      }
      lut[i] = best;
    }

    const out = new Uint8ClampedArray(len);
    for (let i = 0; i < len; i += 1) out[i] = lut[gA[i]];
    writeGrayToRgba(out, dst, srcA);
  }

  // --- 4. Transformasi Geometri (Matriks 3x3 & Inverse Mapping) ---
  function opGeometry(src, dst, width, height) {
    const dx = Number(transXRange.value);
    const dy = Number(transYRange.value);
    const angle = (Number(rotateRange.value) * Math.PI) / 180;
    const scale = Number(scaleRange.value);

    const cx = width / 2;
    const cy = height / 2;
    const cosA = Math.cos(-angle);
    const sinA = Math.sin(-angle);
    const invScale = 1 / Math.max(0.1, scale);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const outIdx = (y * width + x) * 4;
        // Inverse flip
        let px = flipH ? width - 1 - x : x;
        let py = flipV ? height - 1 - y : y;

        // Inverse translation & center shift
        px = px - dx - cx;
        py = py - dy - cy;

        // Inverse rotation & scaling
        const sx = (px * cosA - py * sinA) * invScale + cx;
        const sy = (px * sinA + py * cosA) * invScale + cy;

        const ix = Math.round(sx);
        const iy = Math.round(sy);

        if (ix >= 0 && ix < width && iy >= 0 && iy < height) {
          const inIdx = (iy * width + ix) * 4;
          dst[outIdx] = src[inIdx];
          dst[outIdx + 1] = src[inIdx + 1];
          dst[outIdx + 2] = src[inIdx + 2];
          dst[outIdx + 3] = src[inIdx + 3];
        } else {
          dst[outIdx] = 250;
          dst[outIdx + 1] = 250;
          dst[outIdx + 2] = 250;
          dst[outIdx + 3] = 255;
        }
      }
    }
  }

  // --- 5. Perbaikan Citra ---
  function opGamma(src, dst, len, gamma) {
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i += 1) {
      lut[i] = clamp255(Math.pow(i / 255, gamma) * 255);
    }
    for (let i = 0; i < len; i += 1) {
      const idx = i * 4;
      dst[idx] = lut[src[idx]];
      dst[idx + 1] = lut[src[idx + 1]];
      dst[idx + 2] = lut[src[idx + 2]];
      dst[idx + 3] = src[idx + 3];
    }
  }

  function gaussianBlurGray(gray, width, height) {
    const out = new Uint8ClampedArray(width * height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          out[idx] = gray[idx];
          continue;
        }
        const sum =
          gray[idx - width - 1] + 2 * gray[idx - width] + gray[idx - width + 1] +
          2 * gray[idx - 1] + 4 * gray[idx] + 2 * gray[idx + 1] +
          gray[idx + width - 1] + 2 * gray[idx + width] + gray[idx + width + 1];
        out[idx] = clamp255(sum / 16);
      }
    }
    return out;
  }

  function opGaussian3x3(src, dst, width, height) {
    const gray = toLuminance(src, width * height);
    const blurred = gaussianBlurGray(gray, width, height);
    writeGrayToRgba(blurred, dst, src);
  }

  function opUnsharpMasking(src, dst, width, height, amount) {
    const len = width * height;
    const gray = toLuminance(src, len);
    const blurred = gaussianBlurGray(gray, width, height);
    const out = new Uint8ClampedArray(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = clamp255(gray[i] + amount * (gray[i] - blurred[i]));
    }
    writeGrayToRgba(out, dst, src);
  }

  function opHighBoost(src, dst, width, height, boostA) {
    const len = width * height;
    const gray = toLuminance(src, len);
    const blurred = gaussianBlurGray(gray, width, height);
    const out = new Uint8ClampedArray(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = clamp255(boostA * gray[i] - blurred[i]);
    }
    writeGrayToRgba(out, dst, src);
  }

  function opSharpen3x3(src, dst, width, height) {
    const len = width * height;
    const gray = toLuminance(src, len);
    const out = new Uint8ClampedArray(len);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          out[idx] = gray[idx];
          continue;
        }
        const sharpened = 5 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - width] - gray[idx + width];
        out[idx] = clamp255((sharpened - 128) * 1.15 + 132);
      }
    }
    writeGrayToRgba(out, dst, src);
  }

  // --- 6. Pemampatan Citra (Bonus) ---
  function computeRleBytes(gray) {
    let runs = 0;
    let i = 0;
    while (i < gray.length) {
      const val = gray[i];
      let runLen = 1;
      while (i + runLen < gray.length && gray[i + runLen] === val && runLen < 255) {
        runLen += 1;
      }
      runs += 1;
      i += runLen;
    }
    return runs * 2; // 1 byte count + 1 byte value
  }

  function computeHuffmanBytes(gray) {
    const freq = new Uint32Array(256);
    for (let i = 0; i < gray.length; i += 1) freq[gray[i]] += 1;

    const nodes = [];
    for (let s = 0; s < 256; s += 1) {
      if (freq[s] > 0) nodes.push({ freq: freq[s], symbol: s, left: null, right: null });
    }
    if (nodes.length <= 1) return Math.ceil(gray.length / 8);

    while (nodes.length > 1) {
      nodes.sort((a, b) => a.freq - b.freq);
      const left = nodes.shift();
      const right = nodes.shift();
      nodes.push({ freq: left.freq + right.freq, symbol: -1, left, right });
    }

    const lengths = new Uint8Array(256);
    function traverse(node, depth) {
      if (!node) return;
      if (node.symbol !== -1) {
        lengths[node.symbol] = Math.max(1, depth);
        return;
      }
      traverse(node.left, depth + 1);
      traverse(node.right, depth + 1);
    }
    traverse(nodes[0], 0);

    let totalBits = 0;
    for (let s = 0; s < 256; s += 1) {
      totalBits += freq[s] * lengths[s];
    }
    return Math.ceil(totalBits / 8);
  }

  function runLossyCompression(width, height, start) {
    const quality = Number(jpegQualityRange.value) / 100;
    const off = document.createElement("canvas");
    off.width = width;
    off.height = height;
    const offCtx = off.getContext("2d");
    offCtx.putImageData(sourceImageData, 0, 0);

    const gray = toLuminance(sourceImageData.data, width * height);
    const rawBytes = gray.length;
    const rleBytes = computeRleBytes(gray);
    const huffmanBytes = computeHuffmanBytes(gray);

    off.toBlob(
      (blob) => {
        if (!blob) {
          showError("Simulasi pemampatan JPEG gagal dijalankan.");
          return;
        }
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          procCtx.clearRect(0, 0, width, height);
          procCtx.drawImage(img, 0, 0, width, height);
          URL.revokeObjectURL(url);
          lastProcessedData = procCtx.getImageData(0, 0, width, height);

          compressMetrics.hidden = false;
          metricQLabel.textContent = `${jpegQualityRange.value}%`;
          metricRaw.textContent = formatBytes(rawBytes);
          metricJpeg.textContent = `${formatBytes(blob.size)} (${((blob.size / rawBytes) * 100).toFixed(1)}%)`;
          metricRle.textContent = `${formatBytes(rleBytes)} (${((rleBytes / rawBytes) * 100).toFixed(1)}%)`;
          metricHuffman.textContent = `${formatBytes(huffmanBytes)} (${((huffmanBytes / rawBytes) * 100).toFixed(1)}%)`;

          finishProcessing(start);
        };
        img.src = url;
      },
      "image/jpeg",
      quality
    );
  }

  // --- Histogram Visualization ---
  function drawHistogram() {
    if (!lastProcessedData) return;
    const { data, width, height } = lastProcessedData;
    const len = width * height;
    const w = histogramCanvas.width;
    const h = histogramCanvas.height;

    histCtx.clearRect(0, 0, w, h);
    histCtx.fillStyle = "#fafafa";
    histCtx.fillRect(0, 0, w, h);

    const padX = 20;
    const padY = 16;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;

    if (currentHistMode === "rgb") {
      const histR = new Uint32Array(256);
      const histG = new Uint32Array(256);
      const histB = new Uint32Array(256);
      for (let i = 0; i < len; i += 1) {
        const idx = i * 4;
        histR[data[idx]] += 1;
        histG[data[idx + 1]] += 1;
        histB[data[idx + 2]] += 1;
      }
      let maxCount = 1;
      for (let i = 0; i < 256; i += 1) {
        if (histR[i] > maxCount) maxCount = histR[i];
        if (histG[i] > maxCount) maxCount = histG[i];
        if (histB[i] > maxCount) maxCount = histB[i];
      }

      const channels = [
        { hist: histR, color: "rgba(210, 30, 30, 0.75)" },
        { hist: histG, color: "rgba(22, 140, 60, 0.75)" },
        { hist: histB, color: "rgba(0, 112, 243, 0.75)" }
      ];

      channels.forEach(({ hist, color }) => {
        histCtx.beginPath();
        histCtx.strokeStyle = color;
        histCtx.lineWidth = 1.5;
        for (let i = 0; i < 256; i += 1) {
          const x = padX + (i / 255) * plotW;
          const y = padY + plotH - (hist[i] / maxCount) * plotH;
          if (i === 0) histCtx.moveTo(x, y);
          else histCtx.lineTo(x, y);
        }
        histCtx.stroke();
      });
      histogramMeta.textContent = "Mode: RGB (Red, Green, Blue)";
    } else {
      const gray = toLuminance(data, len);
      const hist = new Uint32Array(256);
      for (let i = 0; i < len; i += 1) hist[gray[i]] += 1;

      let maxVal = 1;
      if (currentHistMode === "normalized") {
        maxVal = 0;
        for (let i = 0; i < 256; i += 1) {
          const p = hist[i] / len;
          if (p > maxVal) maxVal = p;
        }
        maxVal = Math.max(0.001, maxVal);
      } else {
        for (let i = 0; i < 256; i += 1) {
          if (hist[i] > maxVal) maxVal = hist[i];
        }
      }

      const barW = plotW / 256;
      histCtx.fillStyle = "#171717";
      for (let i = 0; i < 256; i += 1) {
        const val = currentHistMode === "normalized" ? hist[i] / len : hist[i];
        const barH = (val / maxVal) * plotH;
        histCtx.fillRect(padX + i * barW, padY + plotH - barH, Math.max(1, barW), barH);
      }

      histogramMeta.textContent =
        currentHistMode === "normalized"
          ? `Mode: Normalisasi PDF (max = ${maxVal.toFixed(4)})`
          : `Mode: Grayscale (${len.toLocaleString("id-ID")} piksel)`;
    }
  }

  function resetWorkspace() {
    hasImage = false;
    sourceImageData = null;
    lastProcessedData = null;
    secondaryImageRaw = null;
    secondaryScaledData = null;
    currentFileName = "dokumen";
    flipH = false;
    flipV = false;

    fileInput.value = "";
    fileInputB.value = "";
    clearError();

    brightnessRange.value = "0";
    contrastRange.value = "0";
    thresholdRange.value = "128";
    transXRange.value = "0";
    transYRange.value = "0";
    rotateRange.value = "0";
    scaleRange.value = "1.0";
    gammaRange.value = "1.0";
    jpegQualityRange.value = "60";

    brightnessVal.textContent = "0";
    contrastVal.textContent = "0";
    thresholdVal.textContent = "128";
    transXVal.textContent = "0";
    transYVal.textContent = "0";
    rotateVal.textContent = "0";
    scaleVal.textContent = "1.0";
    gammaVal.textContent = "1.0";
    jpegQualityVal.textContent = "60";

    origCtx.clearRect(0, 0, originalCanvas.width, originalCanvas.height);
    procCtx.clearRect(0, 0, processedCanvas.width, processedCanvas.height);
    histCtx.clearRect(0, 0, histogramCanvas.width, histogramCanvas.height);

    originalCanvas.hidden = true;
    processedCanvas.hidden = true;
    processedLoading.hidden = true;
    compressMetrics.hidden = true;
    originalEmpty.hidden = false;
    processedEmpty.hidden = false;

    originalDims.textContent = "Menunggu gambar";
    histogramMeta.textContent = "Menunggu gambar";
    fileMeta.textContent = "Tarik dan lepas gambar (PNG, JPG, WebP, BMP) atau muat contoh.";
    fileMetaB.textContent = "Opsional: dipakai untuk Aritmetika, Logika, dan Histogram Matching. Jika kosong, citra pola bawaan digunakan.";
    statusText.textContent = "Workspace direset. Unggah Citra A atau muat dokumen contoh untuk memulai.";

    resetBtn.disabled = true;
    downloadBtn.disabled = true;
    switchTab("color");
    setOperation("grayscale");
  }

  function downloadResult() {
    if (!hasImage) return;
    processedCanvas.toBlob((blob) => {
      if (!blob) {
        showError("Gagal mengekspor gambar hasil pengolahan.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `docuclear-${currentOp}-${currentFileName}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      statusText.textContent = `Berhasil mengunduh docuclear-${currentOp}-${currentFileName}.png.`;
    }, "image/png");
  }

  // --- Event Listeners ---
  fileInput.addEventListener("change", (e) => handleFile(e.target.files && e.target.files[0], false));
  fileInputB.addEventListener("change", (e) => handleFile(e.target.files && e.target.files[0], true));

  uploadTriggerLabel.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
  });

  uploadBLabel.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInputB.click();
    }
  });

  ["dragenter", "dragover"].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove("is-dragover");
    });
  });

  dropZone.addEventListener("drop", (e) => {
    handleFile(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0], false);
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  algoButtons.forEach((btn) => {
    btn.addEventListener("click", () => setOperation(btn.dataset.op));
  });

  histModeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentHistMode = btn.dataset.hist;
      histModeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      drawHistogram();
    });
  });

  // Live slider value labels + auto-reprocess when relevant
  brightnessRange.addEventListener("input", () => {
    brightnessVal.textContent = brightnessRange.value;
    if (hasImage && currentOp === "intensity") runProcessing();
  });
  contrastRange.addEventListener("input", () => {
    contrastVal.textContent = contrastRange.value;
    if (hasImage && currentOp === "intensity") runProcessing();
  });
  thresholdRange.addEventListener("input", () => {
    thresholdVal.textContent = thresholdRange.value;
    if (hasImage && currentOp === "global-thresh") runProcessing();
  });
  transXRange.addEventListener("input", () => {
    transXVal.textContent = transXRange.value;
    if (hasImage && currentOp === "geometry") runProcessing();
  });
  transYRange.addEventListener("input", () => {
    transYVal.textContent = transYRange.value;
    if (hasImage && currentOp === "geometry") runProcessing();
  });
  rotateRange.addEventListener("input", () => {
    rotateVal.textContent = rotateRange.value;
    if (hasImage && currentOp === "geometry") runProcessing();
  });
  scaleRange.addEventListener("input", () => {
    scaleVal.textContent = scaleRange.value;
    if (hasImage && currentOp === "geometry") runProcessing();
  });
  gammaRange.addEventListener("input", () => {
    gammaVal.textContent = gammaRange.value;
    if (hasImage && currentOp === "gamma") runProcessing();
  });
  jpegQualityRange.addEventListener("input", () => {
    jpegQualityVal.textContent = jpegQualityRange.value;
    if (hasImage && currentOp === "compress-lossy") runProcessing();
  });

  flipHBtn.addEventListener("click", () => {
    flipH = !flipH;
    setOperation("geometry");
  });
  flipVBtn.addEventListener("click", () => {
    flipV = !flipV;
    setOperation("geometry");
  });

  sampleBtn.addEventListener("click", loadSampleDocument);
  heroSampleBtn.addEventListener("click", loadSampleDocument);
  resetBtn.addEventListener("click", resetWorkspace);
  downloadBtn.addEventListener("click", downloadResult);
})();
