#!/usr/bin/env python3
"""Build the static JSON data files that the Open Ticker site reads.

Sources:
  * Nasdaq Trader symbol directory  -> list of Nasdaq-listed stocks (public file)
  * Massive (formerly Polygon.io)    -> end-of-day prices, one "grouped daily"
                                        call per trading day. Needs MASSIVE_API_KEY.

The site is static, so there is no database. Each run downloads what the live
site already serves (the daily price files), adds the missing days and writes
everything again. Price history therefore grows run by run until it covers
MAX_DAYS trading days.

Financials are not built here: SEC EDGAR refuses requests from GitHub's shared
runners, so the site shows prices only for now.

Output (under --out, default site/data):
  index.json            one row per stock for search, movers and the watchlist
  t/<SYMBOL>.json       prices for one stock
  days/index.json       trading days we hold, and dates known to be holidays
  days/<DATE>.json      closes and volumes of every Nasdaq stock on that day

Only the Python standard library is used. Run with --limit 25 for a quick test.
"""

import argparse
import csv
import gzip
import io
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

BOT_UA = "OpenTicker/1.0 (+https://github.com/Mainsteinn/open-ticker)"

NASDAQ_LIST_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt"
MASSIVE_HOSTS = ["https://api.massive.com", "https://api.polygon.io"]
GROUPED_PATH = "/v2/aggs/grouped/locale/us/market/stocks/{day}?adjusted=true&apiKey={key}"

MAX_DAYS = 504             # about two years of trading days, the free plan's history
MAX_NEW_DAYS = 50          # price days fetched per run; the free plan allows 5 calls a minute


class RateLimiter:
    """Allow at most `rate` calls per second across threads."""

    def __init__(self, rate):
        self.interval = 1.0 / rate
        self.lock = threading.Lock()
        self.next_time = 0.0

    def wait(self):
        with self.lock:
            now = time.monotonic()
            if now < self.next_time:
                time.sleep(self.next_time - now)
                now = self.next_time
            self.next_time = now + self.interval


MASSIVE_LIMIT = RateLimiter(5 / 61)  # 5 calls a minute, with a little slack

ERRORS = {}  # host -> last error, printed at the end of a run


def note_error(url, err):
    ERRORS[url.split("/")[2]] = str(err)[:200]


def fetch(url, ua, limiter=None, retries=3, timeout=60, quiet404=False):
    """GET a URL and return its body, or None. Returns b"" on HTTP 404."""
    for attempt in range(retries):
        if limiter:
            limiter.wait()
        req = urllib.request.Request(url, headers={"User-Agent": ua, "Accept-Encoding": "gzip"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
                return body
        except urllib.error.HTTPError as e:
            if e.code == 404:
                if not quiet404:
                    note_error(url, "HTTP 404")
                return b""
            note_error(url, f"HTTP {e.code} {e.reason}")
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                time.sleep(15 * (attempt + 1))
                continue
            return None
        except Exception as e:
            note_error(url, repr(e))
            if attempt < retries - 1:
                time.sleep(2 ** attempt)
                continue
            return None
    return None


def fetch_json(url, ua, **kw):
    body = fetch(url, ua, **kw)
    if not body:
        return None
    try:
        return json.loads(body)
    except ValueError:
        return None


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(obj, f, separators=(",", ":"))


# ---------------------------------------------------------------- symbols

def load_nasdaq_symbols():
    raw = fetch(NASDAQ_LIST_URL, BOT_UA)
    if not raw:
        sys.exit("Could not download the Nasdaq symbol list")
    rows = []
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8", "replace")), delimiter="|"):
        sym = (row.get("Symbol") or "").strip()
        if not sym or sym.startswith("File Creation Time"):
            continue
        if row.get("Test Issue") == "Y" or row.get("ETF") == "Y" or row.get("NextShares") == "Y":
            continue
        name = (row.get("Security Name") or "").strip()
        low = name.lower()
        # Skip warrants, rights, units and notes; keep common, ordinary and ADS shares.
        if any(w in low for w in (" warrant", " right", " unit", "notes due", "% notes")):
            continue
        rows.append({"symbol": sym, "name": name.split(" - ")[0].strip(), "fullName": name})
    return rows


# ---------------------------------------------------------------- prices

def weekdays_back(n, today):
    """Weekdays before today, newest first. Holidays are found later."""
    out, d = [], today
    while len(out) < n:
        d -= timedelta(days=1)
        if d.weekday() < 5:
            out.append(d.isoformat())
    return out


def grouped_daily(day, key):
    """All US stock closes for one day as {ticker: [close, volume]}; {} on a holiday."""
    for host in MASSIVE_HOSTS:
        data = fetch_json(host + GROUPED_PATH.format(day=day, key=key), BOT_UA, limiter=MASSIVE_LIMIT)
        if data is None:
            continue
        if data.get("status") not in ("OK", "DELAYED"):
            note_error(host + "/grouped", data.get("error") or data.get("message") or data.get("status"))
            return None
        return {r["T"]: [r["c"], int(r.get("v") or 0)] for r in data.get("results") or []}
    return None


def update_days(out_dir, site_urls, key, symbols, today):
    """Load the price days the live site holds, fetch missing ones, write them all."""
    # The first site that answers is the one we carry data over from.
    prev, site_url = {}, None
    for url in site_urls:
        prev = fetch_json(f"{url}/data/days/index.json", BOT_UA, quiet404=True, retries=1)
        if prev:
            site_url = url
            print(f"Carrying data over from {url}")
            break
    prev = prev or {}
    have = set(prev.get("days", []))
    holidays = set(prev.get("holidays", []))
    wanted = weekdays_back(MAX_DAYS + 20, today)  # a margin for market holidays

    days = {}

    def load_old(d):
        return d, fetch_json(f"{site_url}/data/days/{d}.json", BOT_UA, retries=2)

    with ThreadPoolExecutor(max_workers=16) as pool:
        for d, doc in pool.map(load_old, [d for d in wanted if d in have]):
            if doc:
                days[d] = doc
    print(f"Loaded {len(days)} price days from the live site")

    if key:
        missing = [d for d in wanted if d not in days and d not in holidays][:MAX_NEW_DAYS]
        print(f"Fetching {len(missing)} price days from Massive (about {len(missing) * 12 // 60 + 1} min)")
        for d in missing:  # newest first, so the latest close always lands
            res = grouped_daily(d, key)
            if res is None:
                print(f"  {d}: not available yet or refused")
            elif not res:
                holidays.add(d)
            else:
                days[d] = {s: res[s] for s in symbols if s in res}
    else:
        print("warning: MASSIVE_API_KEY is not set, prices are not updated", file=sys.stderr)

    keep = sorted(days)[-MAX_DAYS:]
    for d in keep:
        write_json(os.path.join(out_dir, "days", f"{d}.json"), days[d])
    cutoff = keep[0] if keep else ""
    write_json(os.path.join(out_dir, "days", "index.json"), {
        "days": keep,
        "holidays": sorted(h for h in holidays if h >= cutoff),
    })
    return {d: days[d] for d in keep}


# ---------------------------------------------------------------- main

def build_stock(stock, days, out_dir):
    sym = stock["symbol"]
    prices = [[d, days[d][sym][0], days[d][sym][1]] for d in sorted(days) if sym in days[d]]
    last = prices[-1][1] if prices else None
    prev = prices[-2][1] if len(prices) > 1 else None
    year = [p[1] for p in prices[-252:]]
    doc = {
        "symbol": sym,
        "name": stock["name"],
        "fullName": stock["fullName"],
        "priceSource": "Massive" if prices else None,
        "asOf": prices[-1][0] if prices else None,
        "last": last,
        "change": round(last - prev, 4) if last and prev else None,
        "changePct": round((last - prev) / prev, 6) if last and prev else None,
        "high52": max(year) if year else None,
        "low52": min(year) if year else None,
        "prices": prices,
    }
    write_json(os.path.join(out_dir, "t", f"{sym}.json"), doc)
    return {"s": sym, "n": stock["name"], "p": last, "c": doc["changePct"],
            "v": prices[-1][2] if prices else None,
            # Last 30 closes for the small sparkline in lists.
            "k": [round(p[1], 2) for p in prices[-30:]]}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="site/data")
    ap.add_argument("--site", default=os.environ.get("SITE_URL") or "https://open-ticker.pages.dev",
                    help="live sites to carry data over from, comma separated, best first")
    ap.add_argument("--limit", type=int, default=0, help="only build the first N symbols")
    args = ap.parse_args()
    started = time.time()

    stocks = load_nasdaq_symbols()
    print(f"{len(stocks)} Nasdaq stocks in the symbol list")
    # Day files always hold every Nasdaq stock, so a --limit test run does not
    # leave gaps that later full runs would carry over.
    all_symbols = [s["symbol"] for s in stocks]
    if args.limit:
        stocks = stocks[: args.limit]
    symbols = [s["symbol"] for s in stocks]

    days = update_days(args.out, [u.strip().rstrip("/") for u in args.site.split(",") if u.strip()], os.environ.get("MASSIVE_API_KEY", "").strip(),
                       all_symbols, datetime.now(timezone.utc).date())
    rows = [build_stock(s, days, args.out) for s in stocks]

    write_json(os.path.join(args.out, "index.json"), {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "asOf": max(days) if days else None,
        "count": len(rows),
        "stocks": sorted(rows, key=lambda r: r["s"]),
    })
    for host, err in ERRORS.items():
        print(f"last error from {host}: {err}")
    print(f"Wrote {len(rows)} stocks: {sum(1 for r in rows if r['p'] is not None)} with prices, "
          f"{len(days)} price days, in {time.time() - started:.0f}s")


if __name__ == "__main__":
    main()
