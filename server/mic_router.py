"""
Mic Router — Routes your microphone audio into BlackHole so Discord
hears both your voice AND soundboard sounds on the same input.

Usage: python3 mic_router.py
"""

import sounddevice as sd
import numpy as np
import sys
import signal

def find_device(name_contains, direction="input"):
    for i, d in enumerate(sd.query_devices()):
        if name_contains.lower() in d["name"].lower():
            if direction == "input" and d["max_input_channels"] > 0:
                return i
            elif direction == "output" and d["max_output_channels"] > 0:
                return i
    return None


def main():
    mic_id = find_device("MacBook Pro Microphone", "input")
    bh_id = find_device("BlackHole", "output")

    if mic_id is None:
        print("❌ MacBook Pro Microphone not found")
        sys.exit(1)
    if bh_id is None:
        print("❌ BlackHole 2ch not found")
        sys.exit(1)

    mic_info = sd.query_devices(mic_id)
    bh_info = sd.query_devices(bh_id)

    print(f"🎤 Mic:    [{mic_id}] {mic_info['name']}")
    print(f"🔊 Output: [{bh_id}] {bh_info['name']}")
    print(f"Routing mic → BlackHole (Ctrl+C to stop)")

    def callback(indata, outdata, frames, time, status):
        if status:
            print(status, file=sys.stderr)
        # BlackHole on macOS 26 attenuates by ~36dB.
        # Use moderate gain (20x) to preserve voice dynamics.
        # Discord's AGC will amplify the rest.
        boosted = indata * 20.0
        np.clip(boosted, -1.0, 1.0, out=boosted)
        # Copy mono mic input to both stereo channels
        if outdata.shape[1] >= 2 and indata.shape[1] == 1:
            outdata[:, 0] = boosted[:, 0]
            outdata[:, 1] = boosted[:, 0]
        else:
            outdata[:] = boosted

    try:
        with sd.Stream(
            samplerate=48000,
            blocksize=256,
            device=(mic_id, bh_id),
            channels=(1, 2),
            dtype="float32",
            callback=callback,
        ):
            print("✅ Routing active — speak and your voice goes to BlackHole")
            signal.pause()
    except KeyboardInterrupt:
        print("\nStopped.")
    except Exception as e:
        print(f"❌ Error: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
