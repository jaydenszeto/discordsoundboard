import os
import uuid
import json
import threading

import numpy as np
import sounddevice as sd
from pydub import AudioSegment
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS

app = Flask(__name__, static_folder="static", static_url_path="")
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(os.path.dirname(BASE_DIR), "data")
SOUNDS_DIR = os.path.join(DATA_DIR, "sounds")
DB_FILE = os.path.join(DATA_DIR, "db.json")
CONFIG_FILE = os.path.join(DATA_DIR, "config.json")

os.makedirs(SOUNDS_DIR, exist_ok=True)

playback_lock = threading.Lock()


def load_db():
    if os.path.exists(DB_FILE):
        with open(DB_FILE) as f:
            return json.load(f)
    return []


def save_db(data):
    with open(DB_FILE, "w") as f:
        json.dump(data, f, indent=2)


def load_config():
    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE) as f:
            return json.load(f)
    return {"device": None, "volume": 80}


def save_config(config):
    with open(CONFIG_FILE, "w") as f:
        json.dump(config, f, indent=2)


# ── Management UI ──────────────────────────────────────────────────

@app.route("/")
def index():
    return send_from_directory("static", "index.html")


# ── Sound CRUD ─────────────────────────────────────────────────────

@app.route("/api/sounds", methods=["GET"])
def list_sounds():
    return jsonify(load_db())


@app.route("/api/sounds", methods=["POST"])
def upload_sound():
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400

    file = request.files["file"]
    name = request.form.get("name", "").strip()
    if not name:
        name = os.path.splitext(file.filename)[0]
    emoji = request.form.get("emoji", "🔊").strip()

    sound_id = uuid.uuid4().hex[:8]
    ext = file.filename.rsplit(".", 1)[-1].lower()
    filename = f"{sound_id}.{ext}"
    filepath = os.path.join(SOUNDS_DIR, filename)
    file.save(filepath)

    entry = {
        "id": sound_id,
        "name": name,
        "emoji": emoji,
        "filename": filename,
    }
    db = load_db()
    db.append(entry)
    save_db(db)

    return jsonify(entry), 201


@app.route("/api/sounds/<sound_id>", methods=["PATCH"])
def update_sound(sound_id):
    db = load_db()
    sound = next((s for s in db if s["id"] == sound_id), None)
    if not sound:
        return jsonify({"error": "Not found"}), 404

    data = request.json or {}
    if "name" in data:
        sound["name"] = data["name"]
    if "emoji" in data:
        sound["emoji"] = data["emoji"]

    save_db(db)
    return jsonify(sound)


@app.route("/api/sounds/<sound_id>", methods=["DELETE"])
def delete_sound(sound_id):
    db = load_db()
    sound = next((s for s in db if s["id"] == sound_id), None)
    if not sound:
        return jsonify({"error": "Not found"}), 404

    filepath = os.path.join(SOUNDS_DIR, sound["filename"])
    if os.path.exists(filepath):
        os.remove(filepath)

    db = [s for s in db if s["id"] != sound_id]
    save_db(db)
    return jsonify({"ok": True})


# ── Audio Playback ─────────────────────────────────────────────────

@app.route("/api/play/<sound_id>", methods=["POST"])
def play_sound(sound_id):
    db = load_db()
    sound = next((s for s in db if s["id"] == sound_id), None)
    if not sound:
        return jsonify({"error": "Not found"}), 404

    filepath = os.path.join(SOUNDS_DIR, sound["filename"])
    if not os.path.exists(filepath):
        return jsonify({"error": "File missing"}), 404

    config = load_config()

    try:
        sd.stop()

        audio = AudioSegment.from_file(filepath)
        audio = audio.set_channels(1).set_frame_rate(48000)

        vol = config.get("volume", 80) / 100.0
        if vol <= 0:
            return jsonify({"ok": True, "duration": 0})
        if vol < 1.0:
            audio = audio + (20 * np.log10(vol))

        samples = np.array(audio.get_array_of_samples(), dtype=np.float32)
        samples = samples / 32768.0

        # BlackHole on macOS 26 attenuates by ~36dB — boost to compensate
        # Use a limiter instead of hard clip to avoid distortion
        gain = 63.0
        samples = samples * gain
        # Soft clip (tanh) to avoid harsh distortion
        samples = np.tanh(samples)

        device = config.get("device")

        def _play():
            with playback_lock:
                sd.play(samples, samplerate=48000, device=device)
                sd.wait()

        threading.Thread(target=_play, daemon=True).start()

        return jsonify({"ok": True, "duration": len(audio) / 1000.0})
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route("/api/stop", methods=["POST"])
def stop_sound():
    sd.stop()
    return jsonify({"ok": True})


# ── Device & Config ────────────────────────────────────────────────

@app.route("/api/devices", methods=["GET"])
def list_devices():
    devices = sd.query_devices()
    output = []
    for i, d in enumerate(devices):
        if d["max_output_channels"] > 0:
            output.append({
                "id": i,
                "name": d["name"],
                "channels": d["max_output_channels"],
            })
    return jsonify(output)


@app.route("/api/config", methods=["GET"])
def get_config():
    return jsonify(load_config())


@app.route("/api/config", methods=["POST"])
def update_config():
    config = load_config()
    data = request.json or {}
    if "device" in data:
        config["device"] = data["device"]
    if "volume" in data:
        config["volume"] = max(0, min(100, int(data["volume"])))
    save_config(config)
    return jsonify(config)


if __name__ == "__main__":
    print("Soundboard server running at http://localhost:18732")
    print("Management UI: http://localhost:18732")
    app.run(port=18732, debug=False)
