import io, time, sqlite3, base64
from datetime import datetime, timedelta
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

import numpy as np
from PIL import Image
import onnxruntime as ort

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional

# ── Paths ─────────────────────────────────────────────────────────────────────
BASE  = Path(__file__).parent
MODEL = BASE / "best.onnx" if (BASE / "best.onnx").exists() else None
DB    = BASE / "scans.db"

# ── ONNX session ──────────────────────────────────────────────────────────────
session = None
if MODEL and MODEL.exists():
    opts = ort.SessionOptions()
    opts.intra_op_num_threads     = 4
    opts.inter_op_num_threads     = 2
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    opts.execution_mode           = ort.ExecutionMode.ORT_SEQUENTIAL
    session  = ort.InferenceSession(str(MODEL), sess_options=opts,
                                    providers=["CPUExecutionProvider"])
    IN_NAME  = session.get_inputs()[0].name
    dummy    = np.zeros((1, 3, 640, 640), dtype=np.float32)
    session.run(None, {IN_NAME: dummy})
    print(f"Model loaded & warmed up: {MODEL.name}")
else:
    print("WARNING: model not found")

LABELS      = ["crop", "weed"]
CONF_THRESH = 0.25
IOU_THRESH  = 0.45
INPUT_SIZE  = 640

executor = ThreadPoolExecutor(max_workers=2)

# ── Database ──────────────────────────────────────────────────────────────────
def get_db():
    conn = sqlite3.connect(str(DB))
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    with get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS scans (
                id             INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp      TEXT,
                weed_count     INTEGER,
                crop_count     INTEGER,
                avg_confidence REAL,
                inference_ms   INTEGER,
                snapshot_b64   TEXT
            )
        """)
        conn.commit()

init_db()

# ── Inference ─────────────────────────────────────────────────────────────────
def preprocess(img: Image.Image) -> np.ndarray:
    img = img.convert("RGB").resize((INPUT_SIZE, INPUT_SIZE), Image.BILINEAR)
    arr = np.array(img, dtype=np.float32) / 255.0
    return arr.transpose(2, 0, 1)[None]

def nms(boxes, scores, iou_thresh):
    if len(boxes) == 0:
        return []
    order = np.argsort(scores)[::-1]
    keep  = []
    while len(order):
        i = order[0]; keep.append(i)
        if len(order) == 1: break
        rest = order[1:]
        x1 = np.maximum(boxes[i,0], boxes[rest,0])
        y1 = np.maximum(boxes[i,1], boxes[rest,1])
        x2 = np.minimum(boxes[i,2], boxes[rest,2])
        y2 = np.minimum(boxes[i,3], boxes[rest,3])
        inter = np.maximum(0, x2-x1) * np.maximum(0, y2-y1)
        ai = (boxes[i,2]-boxes[i,0])*(boxes[i,3]-boxes[i,1])
        ar = (boxes[rest,2]-boxes[rest,0])*(boxes[rest,3]-boxes[rest,1])
        iou = inter / (ai + ar - inter + 1e-6)
        order = rest[iou <= iou_thresh]
    return keep

def run_inference(img: Image.Image):
    if session is None:
        return [], 0
    orig_w, orig_h = img.size
    t0  = time.perf_counter()
    inp = preprocess(img)
    out = session.run(None, {IN_NAME: inp})[0][0]  # [4+nc, anchors]
    ms  = int((time.perf_counter() - t0) * 1000)

    nc  = len(LABELS)
    cx, cy, w, h = out[0], out[1], out[2], out[3]
    class_scores = out[4:4+nc]
    conf = class_scores.max(axis=0)
    cls  = class_scores.argmax(axis=0)
    mask = conf > CONF_THRESH
    cx, cy, w, h = cx[mask], cy[mask], w[mask], h[mask]
    conf, cls    = conf[mask], cls[mask]

    sx, sy = orig_w / INPUT_SIZE, orig_h / INPUT_SIZE
    x1 = (cx - w/2) * sx;  y1 = (cy - h/2) * sy
    x2 = (cx + w/2) * sx;  y2 = (cy + h/2) * sy
    boxes = np.stack([x1, y1, x2, y2], axis=1)
    keep  = nms(boxes, conf, IOU_THRESH)

    return [{
        "x1": float(boxes[i,0]), "y1": float(boxes[i,1]),
        "x2": float(boxes[i,2]), "y2": float(boxes[i,3]),
        "label": LABELS[int(cls[i])], "confidence": float(conf[i])
    } for i in keep], ms

# ── FastAPI ───────────────────────────────────────────────────────────────────
app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"],
                   allow_methods=["*"], allow_headers=["*"])

@app.post("/detect")
async def detect(file: UploadFile = File(...)):
    data = await file.read()
    img  = Image.open(io.BytesIO(data))
    import asyncio
    loop = asyncio.get_event_loop()
    dets, ms = await loop.run_in_executor(executor, run_inference, img)
    return {"detections": dets, "inference_ms": ms}

class SaveRequest(BaseModel):
    weed_count:     int
    crop_count:     int
    avg_confidence: float
    inference_ms:   int
    snapshot_b64:   Optional[str] = None

@app.post("/save")
async def save_scan(req: SaveRequest):
    ts = datetime.now().isoformat(timespec="seconds")
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO scans (timestamp,weed_count,crop_count,avg_confidence,inference_ms,snapshot_b64) VALUES (?,?,?,?,?,?)",
            (ts, req.weed_count, req.crop_count, req.avg_confidence, req.inference_ms, req.snapshot_b64)
        )
        conn.commit()
        return {"id": cur.lastrowid}

@app.get("/history")
def history():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id,timestamp,weed_count,crop_count,avg_confidence,inference_ms,snapshot_b64 FROM scans ORDER BY id DESC"
        ).fetchall()
    return [dict(r) for r in rows]

@app.get("/analytics")
def analytics(days: int = 7):
    since = (datetime.now() - timedelta(days=days)).isoformat()
    with get_db() as conn:
        rows = conn.execute(
            "SELECT timestamp,weed_count,crop_count,avg_confidence,inference_ms FROM scans WHERE timestamp>=? ORDER BY timestamp",
            (since,)
        ).fetchall()
    scans = [dict(r) for r in rows]
    if not scans:
        return {"total_weeds":0,"avg_confidence":0,"avg_inference_ms":0,"chart":[]}
    total_weeds = sum(s["weed_count"] for s in scans)
    avg_conf    = sum(s["avg_confidence"] for s in scans) / len(scans)
    avg_inf     = sum(s["inference_ms"]   for s in scans) / len(scans)
    by_day = {}
    for s in scans:
        day = s["timestamp"][:10]
        if day not in by_day: by_day[day] = {"weeds":0,"crops":0}
        by_day[day]["weeds"] += s["weed_count"]
        by_day[day]["crops"] += s["crop_count"]
    chart = [{"date":d,"weeds":v["weeds"],"crops":v["crops"]} for d,v in sorted(by_day.items())]
    return {"total_weeds":total_weeds,"avg_confidence":round(avg_conf,3),
            "avg_inference_ms":round(avg_inf,1),"chart":chart}

@app.delete("/history/{scan_id}")
def delete_scan(scan_id: int):
    with get_db() as conn:
        conn.execute("DELETE FROM scans WHERE id=?", (scan_id,))
        conn.commit()
    return {"ok": True}
