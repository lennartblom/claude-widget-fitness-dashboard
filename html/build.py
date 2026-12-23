#!/usr/bin/env python3
"""Baut trainings-check.html.
  python3 build.py         echte Daten aus Intervals.icu (Key liegt auf dem Pi)
  python3 build.py --demo  Beispieldaten
"""
import datetime as dt, json, pathlib, random, re, subprocess, sys

HERE = pathlib.Path(__file__).parent
WEEKS = 20
# Nur Ausdauer: Kraft, Yoga, Spaziergänge usw. würden Load und Zonen verwässern.
ENDURANCE = re.compile(r"Run|Ride|Swim|Rowing|Canoe|Kayak|NordicSki|BackcountrySki|SkiErg|VirtualSki|RollerSki|Elliptical", re.I)

REMOTE = r'''f=~/.config/trainings-widget/intervals.key
[ -s "$f" ] || { echo "Kein API-Key auf dem Pi gefunden" >&2; exit 3; }
k=$(tr -d "\r\n " < "$f")
printf 'user = "API_KEY:%s"\n' "$k" | curl -fsS -m 40 -K - "https://intervals.icu/api/v1/athlete/0/activities?oldest=OLD&newest=NEW"'''


def fetch(today):
    ip = subprocess.run(["tailscale", "ip", "-4", "raspberry"], capture_output=True, text=True, check=True).stdout.strip()
    old = today - dt.timedelta(weeks=WEEKS, days=today.weekday())  # ganze Wochen
    cmd = REMOTE.replace("OLD", str(old)).replace("NEW", str(today))
    r = subprocess.run(["ssh", "-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "HostKeyAlias=raspberry.local",
                        "-o", f"HostName={ip}", "raspberry.local", cmd], capture_output=True, text=True, timeout=70)
    if r.returncode:
        sys.exit("Abruf fehlgeschlagen: " + r.stderr.strip()[-300:])
    return json.loads(r.stdout)


def compact(raw):
    acts, skipped = [], {"strava": 0, "other": 0, "noZones": 0}
    for a in raw:
        kind = a.get("type")
        if not kind:  # Strava-Einträge kommen nur als leere Platzhalter
            skipped["strava"] += 1
            continue
        if not ENDURANCE.search(kind):
            skipped["other"] += 1
            continue
        t = a.get("icu_hr_zone_times") or []
        z = [round(x / 60, 1) for x in (t + [0] * 5)[:4]] + [round(sum(t[4:]) / 60, 1)]
        if not sum(z):
            skipped["noZones"] += 1
        acts.append({"d": a["start_date_local"][:10], "t": kind, "n": a.get("name") or kind,
                     "m": round((a.get("moving_time") or 0) / 60), "l": a.get("icu_training_load") or 0, "z": z,
                     # Alltagsfahrt: als Pendeln markiert oder Radfahrt draußen unter 30 min
                     "c": bool(a.get("commute")) or (kind == "Ride" and (a.get("moving_time") or 0) < 1800)})
    return acts, skipped


def demo(today):
    rnd, acts = random.Random(7), []
    monday = today - dt.timedelta(days=today.weekday())
    # (Faktor, harte Einheiten) je Woche, die letzte ist die laufende
    plan = [(.9, "S"), (1, "SV"), (1.1, "SV"), (.6, ""), (1, "S"), (1.1, "SV"), (.65, ""), (1, "SV"),
            (1.05, "SVT"), (.62, ""), (.95, "S"), (1.05, "SV"), (.6, ""), (1, "SV"), (1.1, "SVT"), (1.16, "ST"), (1.05, "S")]
    hard = {"S": ("Schwelle 4x8 min", 62, (.22, .27, .10, .36, .05), 78), "V": ("VO2max 5x3 min", 55, (.27, .33, .10, .10, .20), 72),
            "T": ("Tempodauerlauf", 58, (.10, .24, .56, .09, .01), 68)}
    easy = ("Lockerer Lauf", 48, (.36, .57, .06, .01, 0), 38)
    long = ("Langer Lauf", 95, (.24, .65, .10, .01, 0), 82)
    for i, (f, hs) in enumerate(plan):
        start = monday - dt.timedelta(weeks=len(plan) - 1 - i)
        days = {0: easy, 2: easy, 6: long}
        for day, h in zip((1, 3, 5), hs):
            days[day] = hard[h]
        if len(hs) < 2:
            days[4] = easy
        for day, (n, m, z, l) in days.items():
            date = start + dt.timedelta(days=day)
            if date <= today:
                k = f * rnd.uniform(.94, 1.06)
                acts.append({"d": str(date), "t": "Run", "n": n, "m": round(m * k), "l": round(l * k), "z": [round(m * k * s, 1) for s in z]})
    return acts, {"strava": 0, "other": 0, "noZones": 0}


if __name__ == "__main__":
    today, is_demo = dt.date.today(), "--demo" in sys.argv
    acts, skipped = demo(today) if is_demo else compact(fetch(today))
    data = json.dumps({"today": str(today), "demo": is_demo, "skipped": skipped, "acts": acts}, ensure_ascii=False).replace("<", "\\u003c")
    out = HERE / "trainings-check.html"
    out.write_text((HERE / "template.html").read_text().replace("/*DATA*/null", data))
    print(f"{out.name}: {len(acts)} Ausdauereinheiten, übersprungen: {skipped}")
