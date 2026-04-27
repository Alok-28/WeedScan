"""
merge_and_train.py
Merges all labeled datasets, creates train/val split, trains YOLOv8s, exports ONNX.
Run: python merge_and_train.py
"""
import os, shutil, random
from pathlib import Path

DOWNLOADS = Path(os.environ["USERPROFILE"]) / "Downloads"
PROJECT   = Path(__file__).parent
MERGED    = PROJECT / "dataset_merged"

# ── Step 1: Merge datasets ────────────────────────────────────────────────────
SOURCES = [
    DOWNLOADS / "crop and weed detection.yolov8",
    DOWNLOADS / "Weed Detection.yolov8",
    # Weeds.yolov8 skipped — no labels
]

out_img = MERGED / "images"
out_lbl = MERGED / "labels"
out_img.mkdir(parents=True, exist_ok=True)
out_lbl.mkdir(parents=True, exist_ok=True)

total = 0
for src in SOURCES:
    for split in ["train", "valid", "test"]:
        img_dir = src / split / "images"
        lbl_dir = src / split / "labels"
        if not img_dir.exists():
            continue
        for img in img_dir.glob("*.*"):
            if img.suffix.lower() not in {".jpg", ".jpeg", ".png"}:
                continue
            lbl = lbl_dir / (img.stem + ".txt")
            if not lbl.exists():
                continue
            # Unique name to avoid collisions
            uid = f"{src.name[:8]}_{img.name}"
            shutil.copy(img, out_img / uid)
            shutil.copy(lbl, out_lbl / (Path(uid).stem + ".txt"))
            total += 1

print(f"Merged {total} labeled images from {len(SOURCES)} datasets")

# ── Step 2: Train / val split (85 / 15) ──────────────────────────────────────
all_imgs = list(out_img.glob("*.*"))
random.seed(42)
random.shuffle(all_imgs)

val_n   = int(len(all_imgs) * 0.15)
val_set = set(i.name for i in all_imgs[:val_n])

train_img = MERGED / "train" / "images"; train_img.mkdir(parents=True, exist_ok=True)
train_lbl = MERGED / "train" / "labels"; train_lbl.mkdir(parents=True, exist_ok=True)
val_img   = MERGED / "valid" / "images"; val_img.mkdir(parents=True, exist_ok=True)
val_lbl   = MERGED / "valid" / "labels"; val_lbl.mkdir(parents=True, exist_ok=True)

for img in all_imgs:
    lbl = out_lbl / (img.stem + ".txt")
    if img.name in val_set:
        shutil.copy(img, val_img / img.name)
        if lbl.exists(): shutil.copy(lbl, val_lbl / lbl.name)
    else:
        shutil.copy(img, train_img / img.name)
        if lbl.exists(): shutil.copy(lbl, train_lbl / lbl.name)

train_count = len(list(train_img.glob("*.*")))
val_count   = len(list(val_img.glob("*.*")))
print(f"Split — Train: {train_count}  Val: {val_count}")

# ── Step 3: Write data.yaml ───────────────────────────────────────────────────
yaml_path = MERGED / "data.yaml"
yaml_path.write_text(f"""path: {MERGED.as_posix()}
train: train/images
val:   valid/images

nc: 2
names: ['crop', 'weed']
""")
print(f"data.yaml → {yaml_path}")

# ── Step 4: Train YOLOv8s ─────────────────────────────────────────────────────
from ultralytics import YOLO

print("\nStarting training with YOLOv8s...")
model = YOLO("yolov8s.pt")   # bigger & more accurate than yolov8n

results = model.train(
    data     = str(yaml_path),
    epochs   = 100,
    imgsz    = 640,
    batch    = 8,             # lower batch for CPU
    name     = "weedscan_v2",
    patience = 20,
    device   = "cpu",
    workers  = 2,
    exist_ok = True,
    # Augmentation
    fliplr   = 0.5,
    mosaic   = 1.0,
    hsv_s    = 0.7,
    hsv_v    = 0.4,
    degrees  = 10,
    scale    = 0.5,
    translate= 0.1,
)

print(f"\nBest weights: {results.save_dir}/weights/best.pt")

# ── Step 5: Export ONNX ───────────────────────────────────────────────────────
best = YOLO(f"{results.save_dir}/weights/best.pt")
onnx_path = best.export(format="onnx", imgsz=640, opset=12)
print(f"ONNX exported: {onnx_path}")

# ── Step 6: Copy to backend ───────────────────────────────────────────────────
dst = PROJECT / "backend" / "best.onnx"
shutil.copy(onnx_path, dst)
print(f"\n✅ Model copied to {dst}")
print("Restart the backend to use the new model.")
