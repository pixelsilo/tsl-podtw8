"""Real travel times from Pod TW8 to every place in local_areas.json, via Google's
Distance Matrix API. Adapted from the tsl-webflow-csv skill's distance_matrix_template.py.

The Local Areas items already exist in Webflow (created 9 Dec 2026 with blank times),
so this writes times keyed by item slug, ready to patch onto those items, rather than
a full CSV import that would duplicate them.

Run:
    pip install requests
    $env:GOOGLE_MAPS_API_KEY = "<key with the Distance Matrix API enabled>"
    python local_area_times.py

Output: local_area_times.csv next to this file, columns
    slug, walking-time, public-transport, car, cycle   (whole minutes)
A blank cell means Google found no route for that mode. Leave it blank, don't guess.

Public transport and car times are for a weekday 09:00 departure (the next Tuesday),
so they don't change with the time of day the script happens to run.
"""

import csv
import datetime as dt
import json
import os
import re
import unicodedata
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

HERE = Path(__file__).resolve().parent
API_KEY = os.environ.get("GOOGLE_MAPS_API_KEY", "")
URL = "https://maps.googleapis.com/maps/api/distancematrix/json"

# Webflow field slug -> Distance Matrix mode
MODES = {
    "walking-time": "walking",
    "public-transport": "transit",
    "car": "driving",
    "cycle": "bicycling",
}


def slugify(name):
    name = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    name = name.lower().replace("&", "and").replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", name).strip("-")


def next_tuesday_9am():
    london = ZoneInfo("Europe/London")
    now = dt.datetime.now(london)
    days = (1 - now.weekday()) % 7 or 7
    when = (now + dt.timedelta(days=days)).replace(hour=9, minute=0, second=0, microsecond=0)
    return int(when.timestamp())


def minutes(origin, destinations, mode, departure):
    out = []
    for i in range(0, len(destinations), 25):  # 25 destinations per request
        batch = destinations[i:i + 25]
        params = {
            "origins": f"{origin[0]},{origin[1]}",
            "destinations": "|".join(f"{lat},{lng}" for lat, lng in batch),
            "mode": mode,
            "units": "metric",
            "region": "uk",
            "key": API_KEY,
        }
        if mode in ("transit", "driving"):
            params["departure_time"] = departure
        resp = requests.get(URL, params=params, timeout=30)
        resp.raise_for_status()
        data = resp.json()
        if data.get("status") != "OK":
            raise SystemExit(f"Distance Matrix error: {data.get('status')} {data.get('error_message', '')}")
        for el in data["rows"][0]["elements"]:
            out.append(round(el["duration"]["value"] / 60) if el.get("status") == "OK" else None)
    return out


def main():
    if not API_KEY:
        raise SystemExit("Set GOOGLE_MAPS_API_KEY first.")
    data = json.loads((HERE / "local_areas.json").read_text(encoding="utf-8"))
    dev = data["development"]
    places = data["locations"]
    origin = (dev["lat"], dev["lng"])
    dests = [(p["lat"], p["lng"]) for p in places]
    departure = next_tuesday_9am()

    times = {}
    for field, mode in MODES.items():
        print(f"{mode}: {len(dests)} places")
        times[field] = minutes(origin, dests, mode, departure)

    out = HERE / "local_area_times.csv"
    with out.open("w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["slug", *MODES])
        for i, p in enumerate(places):
            w.writerow([p.get("slug") or slugify(p["name"]),
                        *["" if times[k][i] is None else times[k][i] for k in MODES]])
    print(f"Wrote {out} ({len(places)} places).")


if __name__ == "__main__":
    main()
