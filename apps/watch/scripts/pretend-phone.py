#!/usr/bin/env python3
"""Plays the phone for a debug watch app on an emulator, which has no phone to pair with.

  scripts/pretend-phone.py hike            one scene (see SCENES)
  scripts/pretend-phone.py off --lang fil  in Filipino
  scripts/pretend-phone.py --list
  -s SERIAL picks the emulator, as in adb.
"""
import argparse, base64, json, os, subprocess, time

HIKE = {
    "id": "1000", "simulated": False, "waiting": False,
    "next": {"name": "Peak 8 campsite", "distanceM": 620, "etaS": 1500},
    "leg": "up", "percent": 56, "deviation": None, "group": None, "alerts": [],
}
def member(name, kind, metres, **extra):
    return {"name": name, "initials": name[:2].upper(), "relative": {"kind": kind, "distanceM": metres, **({"compass": extra.pop("compass")} if "compass" in extra else {})}, "away": False, "status": "ok", **extra}
GROUP = {"count": 3, "members": [member("Ana", "ahead", 140), member("Dina", "behind", 80)]}
def alert(name, kind, metres, compass):
    return {"key": f"{name}:{kind}", "type": kind, "name": name, "where": {"distanceM": metres, "compass": compass}}

# scene: (hike, flare active, phone)
SCENES = {
    "idle": (None, False, "OK"),
    "hike": (HIKE, False, "OK"),
    "waiting": ({**HIKE, "waiting": True, "next": None, "percent": 0}, False, "OK"),
    "top": ({**HIKE, "next": None, "percent": 100}, False, "OK"),
    "simulated": ({**HIKE, "simulated": True}, False, "OK"),
    "group": ({**HIKE, "group": GROUP}, False, "OK"),
    "bigger-group": ({**HIKE, "group": {"count": 6, "members": GROUP["members"] + [member("Maria Consolacion", "direction", 1200, compass="ne", away=True), member("Jo", "ahead", 900), member("Ben", "behind", 300, status="deviation")]}}, False, "OK"),
    "off": ({**HIKE, "deviation": {"key": "5", "offM": 60, "bearing": 45}}, False, "OK"),
    "friend-off": ({**HIKE, "group": GROUP, "alerts": [alert("Dina", "deviation", 90, "w")]}, False, "OK"),
    "friend-flare": ({**HIKE, "group": GROUP, "alerts": [alert("Ana", "flare", 240, "n")]}, False, "OK"),
    "flare": (HIKE, True, "OK"),
    "flare-lost": (HIKE, True, "OUT_OF_RANGE"),
    "lost": (HIKE, False, "OUT_OF_RANGE"),
    "not-answering": (HIKE, False, "NOT_ANSWERING"),
    "connecting": (HIKE, False, "CHECKING"),
    "test": None,  # "Test the watch" on the phone
}

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument("scene", nargs="?", choices=SCENES)
p.add_argument("--lang", choices=["en", "fil"], default="en")
p.add_argument("-s", dest="serial")
p.add_argument("--list", action="store_true")
a = p.parse_args()
if a.list or not a.scene:
    print("\n".join(SCENES)); raise SystemExit
home = os.environ.get("ANDROID_HOME", os.path.expanduser("~/Library/Android/sdk"))
broadcast = [f"{home}/platform-tools/adb", *(["-s", a.serial] if a.serial else []), "shell", "am", "broadcast", "-n", "com.tahak.app/com.tahak.watch.DebugPhone"]
if a.scene == "test":
    subprocess.run([*broadcast, "--es", "test", "1"], check=True, stdout=subprocess.DEVNULL); raise SystemExit
hike, flare, phone = SCENES[a.scene]
state = {"v": 1, "at": int(time.time() * 1000), "lang": a.lang, "hike": hike, "flare": {"active": flare, "torch": flare}}
text = base64.b64encode(json.dumps(state).encode()).decode()
subprocess.run([*broadcast, "--es", "json", text, "--es", "phone", phone], check=True, stdout=subprocess.DEVNULL)
