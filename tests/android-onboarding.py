"""Exercise only Kagenime's own UI. Never capture or automate a Google account screen."""
import os
from pathlib import Path
import re
import subprocess
import time
from xml.etree import ElementTree

PACKAGE = "com.kagenime.app.debug"
TARGET = PACKAGE + "/com.kagenime.app.MainActivity"
OUTPUT = Path("onboarding")


def shell(*args):
    return subprocess.check_output(["adb", "shell", *map(str, args)], timeout=25, text=True).strip()


def layout():
    try:
        shell("rm", "-f", "/sdcard/kage-intro.xml")
        shell("uiautomator", "dump", "/sdcard/kage-intro.xml")
        root = ElementTree.fromstring(shell("cat", "/sdcard/kage-intro.xml"))
    except (ElementTree.ParseError, subprocess.SubprocessError):
        return []
    found = []
    for node in root.iter("node"):
        if node.get("package") != PACKAGE:
            continue
        bounds = list(map(int, re.findall(r"-?\d+", node.get("bounds", ""))))
        if len(bounds) != 4:
            continue
        x, y, r, b = bounds
        cx, cy = (x+r)//2, (y+b)//2
        if x >= r or y >= b or not (0 < cx < width and 0 < cy < height):
            continue
        for attr in ("text", "content-desc"):
            if node.get(attr):
                found.append((node.get(attr).strip(), cx, cy))
    return found


def snapshot(name):
    # Only the foreground app on a disposable emulator can be recorded.
    focus = shell("dumpsys", "window", "windows")
    if not any(PACKAGE in line for line in focus.splitlines() if "mCurrentFocus" in line):
        focus = shell("dumpsys", "activity", "activities")
        if not any(PACKAGE in line for line in focus.splitlines() if "ResumedActivity" in line):
            raise RuntimeError("Kagenime lost focus")
    png = subprocess.check_output(["adb", "exec-out", "screencap", "-p"], timeout=10)
    (OUTPUT / (name + ".png")).write_bytes(png)


if os.getenv("GITHUB_ACTIONS") != "true" or shell("getprop", "ro.kernel.qemu") != "1":
    raise RuntimeError("Use an empty CI emulator")
OUTPUT.mkdir(exist_ok=True)
width, height = map(int, re.findall(r"(\d+)x(\d+)", shell("wm", "size"))[-1])
shell("am", "start", "-W", "-n", TARGET)
time.sleep(18)
snapshot("welcome")
for step in range(6):
    if step:
        shell("input", "swipe", width//2, height*81//100, width//2, height*15//100, 440)
        time.sleep(4)
    rows = layout()
    if step:
        snapshot("swipe-" + str(step))
    button = next((row for row in rows if row[0] in ("Continue with Google", "Lanjutkan dengan Google")), None)
    if button:
        _, x, y = button
        snapshot("login")
        print("Google button visible after", step, "swipes")
        shell("input", "tap", x, y)
        time.sleep(6)
        # No screenshot, account selection, or interaction beyond this point.
        active = shell("dumpsys", "activity", "activities")
        handoff = any("com.google.android.gms" in line for line in active.splitlines() if "ResumedActivity" in line)
        print("Google Play services foreground:", handoff)
        if not shell("pidof", PACKAGE):
            raise RuntimeError("Kagenime exited")
        break
    print("Visible Kagenime nodes:", len(rows))
else:
    raise RuntimeError("No visible Google sign-in button after repeated scrolls")
