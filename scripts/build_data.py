#!/usr/bin/env python3
# Open Ticker · Copyright (c) 2026 Mainstein · MIT License · https://github.com/Mainsteinn/open-ticker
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
  calendar.json         upcoming earnings (Alpha Vantage) and dividends (Massive)
  i/<SYMBOL or id>.json intraday bars for the most traded instruments; i/index.json lists them
  days/index.json       trading days we hold, and dates known to be holidays
  days/<DATE>.json      closes and volumes of every Nasdaq stock on that day

Only the Python standard library is used. Run with --limit 25 for a quick test.
"""

import argparse
import base64
import csv
import gzip
import html
import io
import json
import math
import os
import re
import shutil
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

BOT_UA = "OpenTicker/1.0 (+https://github.com/Mainsteinn/open-ticker)"

NASDAQ_LIST_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt"
OTHER_LIST_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt"
COINGECKO_URL = "https://api.coingecko.com/api/v3"
FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
ALPHAVANTAGE_URL = "https://www.alphavantage.co/query"
MASSIVE_HOSTS = ["https://api.massive.com", "https://api.polygon.io"]
GROUPED_PATH = "/v2/aggs/grouped/locale/us/market/stocks/{day}?adjusted=true&apiKey={key}"

MAX_DAYS = 504             # about two years of trading days, the free plan's history
OHLC_BACKFILL_DAYS = 730   # how far back open, high and low are fetched again
MAX_NEW_DAYS = 50          # price days fetched per run; the free plan allows 5 calls a minute
COMPLETE_MARKER = "SPY"    # a day file without this ETF predates ETF coverage and is fetched again
CRYPTO_COUNT = 100         # top coins by market cap
HOLDINGS_PER_RUN = 23      # Alpha Vantage's free plan allows 25 requests a day; 1 goes to earnings
INTRADAY_US = 60           # most traded stocks and ETFs that get 15-minute bars
INTRADAY_COINS = 20        # largest coins that get intraday bars
INTRADAY_DAYS = 14         # calendar days of intraday history
LIST_HEAD = 300            # rows in the quick first file of the stock and ETF lists
CALENDAR_DAYS = 60         # earnings and dividend dates shown ahead
DIVIDEND_PAGES = 6         # pages of 1,000 dividends from Massive, at most
DIVIDEND_BACKFILL_DAYS = 400  # first run: how far back the last dividend of each ticker is looked for
DIVIDEND_BACKFILL_PAGES = 40  # and how many pages that may take (5 calls a minute)
NEWS_DAYS = 7              # news window shown on stock and ETF pages
NEWS_PAGES = 8             # pages of 1,000 articles, at most
NEWS_PER_TICKER = 12
FNG_URL = "https://api.alternative.me/fng/?limit=400&format=json"
HOLDINGS_POOL = 400        # the most traded ETFs take turns for holdings updates

# Exchange-traded products that track commodities, shown on the Commodities tab.
COMMODITY_FUNDS = {
    "GLD": ("Gold", "Precious metals"), "IAU": ("Gold", "Precious metals"),
    "SLV": ("Silver", "Precious metals"), "PPLT": ("Platinum", "Precious metals"),
    "PALL": ("Palladium", "Precious metals"),
    "USO": ("Crude oil (WTI)", "Energy"), "BNO": ("Crude oil (Brent)", "Energy"),
    "UNG": ("Natural gas", "Energy"), "UGA": ("Gasoline", "Energy"),
    "CPER": ("Copper", "Industrial metals"), "DBB": ("Base metals", "Industrial metals"),
    "DBA": ("Agriculture", "Agriculture"), "CORN": ("Corn", "Agriculture"),
    "WEAT": ("Wheat", "Agriculture"), "SOYB": ("Soybeans", "Agriculture"),
    "CANE": ("Sugar", "Agriculture"),
    "DBC": ("Broad commodities", "Broad"), "PDBC": ("Broad commodities", "Broad"),
    "GSG": ("Broad commodities", "Broad"),
}
# Daily spot prices from FRED (Federal Reserve Bank of St. Louis).
FRED_SERIES = {
    "DCOILWTICO": ("WTI", "WTI crude oil", "Energy", "USD per barrel"),
    "DCOILBRENTEU": ("BRENT", "Brent crude oil", "Energy", "USD per barrel"),
    "DHHNGSP": ("NATGAS", "Henry Hub natural gas", "Energy", "USD per million BTU"),
    "DGASNYH": ("GASOLINE", "NY Harbor gasoline", "Energy", "USD per gallon"),
}
# Index levels from FRED, shown at the top of the Stocks tab.
# Spot gold and silver per troy ounce from Alpha Vantage.
INDEX_FUNDS = {"QQQ": "Nasdaq 100", "SPY": "S&P 500", "DIA": "Dow Jones", "IWM": "Russell 2000"}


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

def load_symbols():
    """Nasdaq-listed stocks, and ETFs listed on any US exchange."""
    raw = fetch(NASDAQ_LIST_URL, BOT_UA)
    if not raw:
        sys.exit("Could not download the Nasdaq symbol list")
    stocks, etfs = [], []
    for row in csv.DictReader(io.StringIO(raw.decode("utf-8", "replace")), delimiter="|"):
        sym = (row.get("Symbol") or "").strip()
        if not sym or sym.startswith("File Creation Time") or row.get("Test Issue") == "Y":
            continue
        name = (row.get("Security Name") or "").strip()
        if row.get("ETF") == "Y":
            etfs.append({"symbol": sym, "name": name, "fullName": name, "exchange": "Nasdaq"})
            continue
        if row.get("NextShares") == "Y":
            continue
        low = name.lower()
        # Skip warrants, rights, units and notes; keep common, ordinary and ADS shares.
        if any(w in low for w in (" warrant", " right", " unit", "notes due", "% notes")):
            continue
        stocks.append({"symbol": sym, "name": name.split(" - ")[0].strip(), "fullName": name, "exchange": "Nasdaq"})

    raw = fetch(OTHER_LIST_URL, BOT_UA)
    exchanges = {"A": "NYSE American", "N": "NYSE", "P": "NYSE Arca", "Z": "Cboe BZX", "V": "IEX"}
    for row in csv.DictReader(io.StringIO((raw or b"").decode("utf-8", "replace")), delimiter="|"):
        sym = (row.get("ACT Symbol") or "").strip()
        if not sym or row.get("ETF") != "Y" or row.get("Test Issue") == "Y":
            continue
        name = (row.get("Security Name") or "").strip()
        etfs.append({"symbol": sym, "name": name, "fullName": name,
                     "exchange": exchanges.get(row.get("Exchange"), "US")})
    return stocks, etfs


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
    """All US stocks for one day as {ticker: [close, volume, open, high, low]}; {} on a holiday."""
    for host in MASSIVE_HOSTS:
        data = fetch_json(host + GROUPED_PATH.format(day=day, key=key), BOT_UA, limiter=MASSIVE_LIMIT)
        if data is None:
            continue
        if data.get("status") not in ("OK", "DELAYED"):
            note_error(host + "/grouped", data.get("error") or data.get("message") or data.get("status"))
            return None
        return {r["T"]: [r["c"], int(r.get("v") or 0), r.get("o"), r.get("h"), r.get("l")] for r in data.get("results") or []}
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
        missing = [d for d in wanted if d not in days and d not in holidays]
        # Days saved before ETFs were covered are fetched again, newest first.
        missing += [d for d in wanted if d in days and COMPLETE_MARKER not in days[d]]
        # Days saved before open, high and low were kept are fetched again, newest first,
        # within the history the plan serves (older days are refused and stay close-only).
        oldest_ok = (today - timedelta(days=OHLC_BACKFILL_DAYS)).isoformat()
        missing += [d for d in sorted(days, reverse=True) if d >= oldest_ok and d not in missing
                    and len(days[d].get(COMPLETE_MARKER) or []) < 5]
        missing = missing[:MAX_NEW_DAYS]
        print(f"Fetching {len(missing)} price days from Massive (about {len(missing) * 12 // 60 + 1} min)")
        for d in missing:  # newest first, so the latest close always lands
            res = grouped_daily(d, key)
            if res is None:
                print(f"  {d}: not available yet or refused")
                if d in days:
                    days[d][COMPLETE_MARKER] = (days[d].get(COMPLETE_MARKER) or [0, 0])[:2] + [None, None, None]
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
    return {d: days[d] for d in keep}, site_url


# ---------------------------------------------------------------- crypto

COINGECKO_LIMIT = RateLimiter(25 / 60)  # Demo plan: 30 calls a minute
AV_LIMIT = RateLimiter(1 / 2)           # Alpha Vantage asks for at most one call a second


def d_round(v):
    """Round a price to a sensible number of significant digits."""
    if v is None:
        return None
    a = abs(v)
    return round(v, 2 if a >= 1 else 6 if a >= 0.0001 else 10)


def pct(v):
    return None if v is None else round(v / 100, 6)


def coingecko(path, key):
    sep = "&" if "?" in path else "?"
    return fetch_json(f"{COINGECKO_URL}{path}{sep}x_cg_demo_api_key={key}", BOT_UA, limiter=COINGECKO_LIMIT)


def build_crypto(out_dir, key, caps=None):
    """Top coins by market cap with a year of daily closes, from CoinGecko.
    Fills `caps` with each coin's daily market caps."""
    if not key:
        print("warning: COINGECKO_API_KEY is not set, crypto is skipped", file=sys.stderr)
        return []
    coins = coingecko(f"/coins/markets?vs_currency=usd&order=market_cap_desc&per_page={CRYPTO_COUNT}&page=1"
                      "&price_change_percentage=24h", key)
    if not isinstance(coins, list):
        print("warning: CoinGecko market list unavailable", file=sys.stderr)
        return []
    print(f"Fetching a year of history for {len(coins)} coins from CoinGecko")
    rows = []
    for c in coins:
        hist = coingecko(f"/coins/{c['id']}/market_chart?vs_currency=usd&days=365&interval=daily", key) or {}
        vols = {datetime.fromtimestamp(t / 1000, tz=timezone.utc).strftime("%Y-%m-%d"): v
                for t, v in hist.get("total_volumes", [])}
        by_day = {}
        for t, price in hist.get("prices", []):
            d = datetime.fromtimestamp(t / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
            by_day[d] = [d_round(price), int(vols.get(d) or 0)]
        prices = [[d, *v] for d, v in sorted(by_day.items())]
        if caps is not None:
            caps[c["id"]] = {datetime.fromtimestamp(t / 1000, tz=timezone.utc).strftime("%Y-%m-%d"): m
                             for t, m in hist.get("market_caps", []) if m}
        last = c.get("current_price")
        year = [p[1] for p in prices[-365:]]
        doc = {
            "type": "crypto", "symbol": (c.get("symbol") or "").upper(), "id": c["id"],
            "name": c.get("name"), "fullName": c.get("name"), "exchange": "Crypto",
            "priceSource": "CoinGecko", "asOf": prices[-1][0] if prices else None,
            "last": last, "changePct": pct(c.get("price_change_percentage_24h")),
            "change": c.get("price_change_24h"),
            "high52": max(year) if year else None, "low52": min(year) if year else None,
            "marketCap": c.get("market_cap"), "rank": c.get("market_cap_rank"),
            "supply": c.get("circulating_supply"), "maxSupply": c.get("max_supply"),
            "ath": c.get("ath"), "athDate": (c.get("ath_date") or "")[:10] or None,
            "prices": prices,
        }
        write_json(os.path.join(out_dir, "x", f"{c['id']}.json"), doc)
        rows.append({"s": doc["symbol"], "id": c["id"], "n": doc["name"], "p": last, "c": doc["changePct"],
                     "v": c.get("total_volume"), "m": c.get("market_cap"),
                     "k": [p[1] for p in prices[-30:]], "x": tech([p[1] for p in prices], 365)})
    add_crypto_logos(out_dir, coins, rows)
    return rows


# ---------------------------------------------------------------- logos

# ETFs carry their issuer's logo, where the issuer is a listed company.
ETF_ISSUERS = [
    (r"^ishares\b", "BLK"), (r"^spdr\b|^the select sector spdr", "STT"), (r"^invesco\b", "IVZ"),
    (r"^schwab\b", "SCHW"), (r"^jpmorgan\b|^j\.p\. morgan", "JPM"), (r"^franklin\b", "BEN"),
    (r"^wisdomtree\b", "WT"), (r"^goldman sachs\b", "GS"), (r"^morgan stanley\b", "MS"),
    (r"^principal\b", "PFG"), (r"^john hancock\b", "MFC"), (r"^columbia\b", "AMP"),
    (r"^virtus\b", "VRTS"), (r"^victoryshares\b|^victory\b", "VCTR"), (r"^federated hermes\b", "FHI"),
    (r"^t\. ?rowe price\b", "TROW"), (r"^sprott\b", "SII"), (r"^cohen & steers\b", "CNS"),
]


def logo_file(src, sym):
    for cand in (sym, sym.replace(".", "-"), sym.replace("/", "-")):
        path = os.path.join(src, f"{cand}.webp")
        if os.path.isfile(path):
            return path
    return None


def add_logos(out_dir, src, stock_rows, etf_rows):
    """Copy logos from the us-stock-logos package next to the site, so visitors
    load them from this site and not from a third party."""
    if not src or not os.path.isdir(src):
        print("warning: no logo folder given, stock and ETF logos are skipped", file=sys.stderr)
        return
    dest = os.path.join(out_dir, "..", "logos", "s")
    os.makedirs(dest, exist_ok=True)
    issuers = [(re.compile(rx, re.I), t) for rx, t in ETF_ISSUERS]
    copied = set()
    found = 0
    for row in stock_rows + etf_rows:
        sym = row["s"]
        path = logo_file(src, sym)
        name = sym
        if not path and row in etf_rows:
            name = next((t for rx, t in issuers if rx.search(row.get("n") or "")), None)
            path = logo_file(src, name) if name else None
        if not path:
            continue
        if name not in copied:
            shutil.copyfile(path, os.path.join(dest, f"{name.replace('/', '-')}.webp"))
            copied.add(name)
        row["l"] = name.replace("/", "-")
        found += 1
    print(f"Logos for {found} stocks and ETFs ({len(copied)} files)")


def add_crypto_logos(out_dir, coins, rows):
    dest = os.path.join(out_dir, "..", "logos", "c")
    os.makedirs(dest, exist_ok=True)
    by_id = {c["id"]: c for c in coins}
    for row in rows:
        url = (by_id.get(row["id"]) or {}).get("image") or ""
        if not url.startswith("https://"):
            continue
        data = fetch(url.replace("/large/", "/small/"), BOT_UA, retries=2, timeout=30, quiet404=True)
        if not data:
            continue
        ext = ".png" if data[:4] == b"\x89PNG" else ".jpg" if data[:2] == b"\xff\xd8" else ".webp" if data[8:12] == b"WEBP" else None
        if not ext:
            continue
        with open(os.path.join(dest, row["id"] + ext), "wb") as f:
            f.write(data)
        row["l"] = row["id"] + ext


# ---------------------------------------------------------------- commodities

def spot_doc(out_dir, sid, symbol, name, group, unit, prices, source, kind="spot"):
    """Write data/m/<sid>.json for a daily series and return its list row."""
    if not prices:
        return None
    last = prices[-1][1]
    prev = prices[-2][1] if len(prices) > 1 else None
    year = [p[1] for p in prices[-252:]]
    doc = {
        "type": kind, "symbol": symbol, "id": sid, "name": name, "fullName": name,
        "exchange": "Index" if kind == "index" else "Spot", "group": group, "unit": unit, "priceSource": source,
        "asOf": prices[-1][0], "last": last,
        "change": round(last - prev, 4) if prev else None,
        "changePct": round((last - prev) / prev, 6) if prev else None,
        "high52": max(year), "low52": min(year), "prices": prices,
    }
    write_json(os.path.join(out_dir, "m", f"{sid}.json"), doc)
    return {"s": symbol, "id": sid, "n": name, "g": group, "u": unit, "spot": 1, "p": last,
            "c": doc["changePct"], "v": None, "k": [p[1] for p in prices[-30:]]}


def fred_series(sid, key, start):
    data = fetch_json(f"{FRED_URL}?series_id={sid}&api_key={key}&file_type=json&observation_start={start}", BOT_UA)
    obs = (data or {}).get("observations", [])
    return [[o["date"], float(o["value"]), 0] for o in obs if o.get("value") not in (None, ".", "")]


def build_fred(out_dir, key, today):
    """Spot energy prices from FRED (the series come from the US Energy Information Administration)."""
    if not key:
        print("warning: FRED_API_KEY is not set, spot commodity prices and indices are skipped", file=sys.stderr)
        return [], []
    start = (today - timedelta(days=740)).isoformat()
    rows, indices = [], []
    for sid, (symbol, name, group, unit) in FRED_SERIES.items():
        row = spot_doc(out_dir, sid, symbol, name, group, unit, fred_series(sid, key, start), "FRED")
        if row:
            rows.append(row)
    return rows, indices


# ---------------------------------------------------------------- crypto market overview

def build_crypto_market(out_dir, key, coins_caps):
    """Total market cap, dominance and the Fear & Greed index for the Crypto tab.

    coins_caps maps coin id -> {date: market cap} for the top coins; their sum gives a
    daily history of Bitcoin's share, close to CoinGecko's own dominance figure."""
    out = {}
    g = coingecko("/global", key) if key else None
    g = (g or {}).get("data") or {}
    if g:
        out.update({
            "totalCap": (g.get("total_market_cap") or {}).get("usd"),
            "totalVol": (g.get("total_volume") or {}).get("usd"),
            "capChange": pct(g.get("market_cap_change_percentage_24h_usd")),
            "dominance": {k: round(v / 100, 5) for k, v in sorted((g.get("market_cap_percentage") or {}).items(),
                                                                 key=lambda kv: -kv[1])[:6]},
            "coins": g.get("active_cryptocurrencies"),
        })
    if coins_caps:
        days = sorted(set().union(*[set(v) for v in coins_caps.values()]))
        hist = []
        for d in days[-366:]:
            total = sum(v.get(d, 0) for v in coins_caps.values())
            btc = coins_caps.get("bitcoin", {}).get(d)
            if total and btc:
                hist.append([d, round(btc / total, 5), round(total)])
        out["btcShare"] = hist
    fng = fetch_json(FNG_URL, BOT_UA) or {}
    pts = []
    for p in fng.get("data") or []:
        try:
            d = datetime.fromtimestamp(int(p["timestamp"]), tz=timezone.utc).strftime("%Y-%m-%d")
            pts.append([d, int(p["value"]), p.get("value_classification")])
        except (KeyError, ValueError, TypeError):
            continue
    if pts:
        out["fng"] = sorted(pts)[-366:]
    if out:
        out["generated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        write_json(os.path.join(out_dir, "crypto_market.json"), out)
    return bool(out)


# ---------------------------------------------------------------- news

def build_news(out_dir, key, symbols, today):
    """The past week's news from Massive, grouped by ticker into data/news/<SYMBOL>.json."""
    if not key:
        return 0
    since = (today - timedelta(days=NEWS_DAYS)).isoformat()
    wanted = set(symbols)
    by_ticker = {}
    url = None
    for host in MASSIVE_HOSTS:
        url = (f"{host}/v2/reference/news?published_utc.gte={since}&order=desc&sort=published_utc&limit=1000")
        data = fetch_json(url + f"&apiKey={key}", BOT_UA, limiter=MASSIVE_LIMIT)
        if data and data.get("results") is not None:
            break
        data = None
    pages = 0
    while data and pages < NEWS_PAGES:
        pages += 1
        for a in data.get("results") or []:
            title = (a.get("title") or "").strip()
            link = a.get("article_url") or ""
            if not title or not link.startswith("http"):
                continue
            sentiment = {i.get("ticker"): i.get("sentiment") for i in a.get("insights") or []}
            for tk in a.get("tickers") or []:
                if tk not in wanted:
                    continue
                items = by_ticker.setdefault(tk, [])
                if len(items) < NEWS_PER_TICKER and all(x["u"] != link for x in items):
                    items.append({"t": title[:300], "u": link, "p": ((a.get("publisher") or {}).get("name") or "")[:80],
                                  "d": a.get("published_utc"), "s": sentiment.get(tk)})
        nxt = data.get("next_url")
        if not nxt:
            break
        data = fetch_json(nxt + ("&" if "?" in nxt else "?") + f"apiKey={key}", BOT_UA, limiter=MASSIVE_LIMIT)
    folder = os.path.join(out_dir, "news")
    os.makedirs(folder, exist_ok=True)
    for tk, items in by_ticker.items():
        write_json(os.path.join(folder, f"{tk.replace('/', '-')}.json"), {"since": since, "items": items})
    print(f"News for {len(by_ticker)} tickers from {pages} pages")
    return len(by_ticker)


# ---------------------------------------------------------------- ETF holdings

def update_holdings(out_dir, site_url, key, etf_rows):
    """Carry ETF profiles over from the live site and refresh a few of them."""
    prev = (fetch_json(f"{site_url}/data/holdings.json", BOT_UA, quiet404=True) if site_url else None) or {}
    profiles = dict(prev)
    if not key:
        print("warning: ALPHAVANTAGE_API_KEY is not set, ETF holdings are not refreshed", file=sys.stderr)
    else:
        pool = sorted((r for r in etf_rows if r["p"] is not None),
                      key=lambda r: -(r["p"] or 0) * (r["v"] or 0))[:HOLDINGS_POOL]
        # Sector funds always: their holdings give the similar companies on stock pages.
        wanted = {r["s"] for r in pool} | (set(SECTOR_ETFS) & {r["s"] for r in etf_rows})
        todo = sorted(wanted, key=lambda s: (profiles.get(s) or {}).get("fetched", ""))
        print(f"Refreshing holdings for up to {HOLDINGS_PER_RUN} ETFs from Alpha Vantage")
        num = lambda v: float(v) if v not in (None, "", "n/a") else None
        for sym in todo[:HOLDINGS_PER_RUN]:
            data = fetch_json(f"{ALPHAVANTAGE_URL}?function=ETF_PROFILE&symbol={sym}&apikey={key}", BOT_UA,
                              limiter=AV_LIMIT)
            if not data or "holdings" not in data:
                msg = (data or {}).get("Information") or (data or {}).get("Note")
                note_error(ALPHAVANTAGE_URL, msg or "no data")
                if msg:
                    break  # daily limit reached
                continue
            profiles[sym] = {
                "fetched": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                "netAssets": num(data.get("net_assets")),
                "expenseRatio": num(data.get("net_expense_ratio")),
                "turnover": num(data.get("portfolio_turnover")),
                "dividendYield": num(data.get("dividend_yield")),
                "inception": data.get("inception_date"),
                "leveraged": data.get("leveraged"),
                "sectors": [[x.get("sector"), num(x.get("weight"))] for x in data.get("sectors", [])][:15],
                "holdings": [[x.get("symbol"), x.get("description"), num(x.get("weight"))]
                             for x in data.get("holdings", [])][:100],
                "holdingsCount": len(data.get("holdings", [])),
            }
    write_json(os.path.join(out_dir, "holdings.json"), profiles)
    return profiles


# ---------------------------------------------------------------- technical snapshot

def tech(closes, per_year=252):
    """A few indicators for the screener, from daily closes:
    r RSI 14, a50/a200 distance from the 50/200-day averages, gx 50 above 200 (1) or below (-1),
    h/l distance from the 52-week high and low, vo annualised volatility over 30 sessions."""
    c = [v for v in closes if v]
    if len(c) < 30:
        return None
    last, out = c[-1], {}
    gains = losses = 0.0
    for i in range(1, 15):
        d = c[i] - c[i - 1]
        gains += max(d, 0); losses += max(-d, 0)
    g, l = gains / 14, losses / 14
    for i in range(15, len(c)):
        d = c[i] - c[i - 1]
        g = (g * 13 + max(d, 0)) / 14; l = (l * 13 + max(-d, 0)) / 14
    out["r"] = round(100.0 if l == 0 else 100 - 100 / (1 + g / l), 1)
    sma = lambda n: sum(c[-n:]) / n
    if len(c) >= 50:
        out["a50"] = round(last / sma(50) - 1, 4)
    if len(c) >= 200:
        out["a200"] = round(last / sma(200) - 1, 4)
        out["gx"] = 1 if sma(50) >= sma(200) else -1
    year = c[-per_year:]
    out["h"] = round(last / max(year) - 1, 4)
    out["l"] = round(last / min(year) - 1, 4)
    rets = [c[i] / c[i - 1] - 1 for i in range(len(c) - 30, len(c))]
    mean = sum(rets) / len(rets)
    out["vo"] = round((sum((x - mean) ** 2 for x in rets) / (len(rets) - 1)) ** 0.5 * per_year ** 0.5, 4)
    return out


# ---------------------------------------------------------------- intraday bars

NY = ZoneInfo("America/New_York")


def bucket(points, minutes):
    """[[ms, price], ...] -> [[ms, open, high, low, close], ...] in buckets of `minutes`."""
    out, size = {}, minutes * 60000
    for ms, v in points:
        if v is None:
            continue
        k = ms - ms % size
        b = out.get(k)
        if b is None:
            out[k] = [k, v, v, v, v]
        else:
            b[2] = max(b[2], v); b[3] = min(b[3], v); b[4] = v
    return [[k, *(d_round(x) for x in b[1:])] for k, b in sorted(out.items())]


def build_intraday(out_dir, massive_key, cg_key, us_rows, coins, today):
    """15-minute bars of the regular session for the most traded US stocks and ETFs (Massive),
    and 15-minute and hourly bars for the largest coins (CoinGecko), over INTRADAY_DAYS."""
    done = {"us": [], "crypto": []}
    start = (today - timedelta(days=INTRADAY_DAYS)).isoformat()
    if massive_key:
        top = sorted((r for r in us_rows if r["p"]), key=lambda r: -(r["p"] * (r["v"] or 0)))[:INTRADAY_US]
        print(f"Fetching 15-minute bars for {len(top)} stocks and ETFs (about {len(top) * 12 // 60 + 1} min)")
        refused = 0
        for r in top:
            sym = r["s"]
            data = None
            for host in MASSIVE_HOSTS:
                data = fetch_json(f"{host}/v2/aggs/ticker/{sym}/range/15/minute/{start}/{today.isoformat()}"
                                  f"?adjusted=true&sort=asc&limit=50000&apiKey={massive_key}", BOT_UA, limiter=MASSIVE_LIMIT)
                if data is not None:
                    break
            res = (data or {}).get("results")
            if not res:
                refused += 1
                if refused >= 3 and not done["us"]:
                    print("warning: intraday bars are not available on this plan, skipped", file=sys.stderr)
                    break
                continue
            bars = []
            for b in res:
                t = datetime.fromtimestamp(b["t"] / 1000, tz=NY)
                if (9, 30) <= (t.hour, t.minute) < (16, 0) and t.weekday() < 5:
                    bars.append([b["t"], b["o"], b["h"], b["l"], b["c"], int(b.get("v") or 0)])
            if bars:
                write_json(os.path.join(out_dir, "i", f"{sym}.json"), {"symbol": sym, "iv": 15, "tz": "America/New_York", "bars": bars})
                done["us"].append(sym)
    if cg_key and coins:
        print(f"Fetching intraday prices for {min(INTRADAY_COINS, len(coins))} coins")
        for c in coins[:INTRADAY_COINS]:
            short = coingecko(f"/coins/{c['id']}/market_chart?vs_currency=usd&days=1", cg_key) or {}
            hourly = coingecko(f"/coins/{c['id']}/market_chart?vs_currency=usd&days={INTRADAY_DAYS}", cg_key) or {}
            m15, h1 = bucket(short.get("prices") or [], 15), bucket(hourly.get("prices") or [], 60)
            if m15 or h1:
                write_json(os.path.join(out_dir, "i", f"{c['id']}.json"), {"symbol": c["s"], "id": c["id"], "m15": m15, "h1": h1})
                done["crypto"].append(c["id"])
    write_json(os.path.join(out_dir, "i", "index.json"), {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), **done})
    print(f"Intraday bars for {len(done['us'])} stocks and ETFs and {len(done['crypto'])} coins")


# ---------------------------------------------------------------- overview summary

SECTOR_ETFS = ["XLK", "XLF", "XLV", "XLY", "XLC", "XLI", "XLP", "XLE", "XLU", "XLRE", "XLB"]


def period_change(r, period, crypto=False):
    """Same rule as the site: the day's change, or the change over the last 5/21 (crypto 7/29) closes."""
    if period == "1D":
        return r.get("c")
    k = r.get("k") or []
    if len(k) < 2:
        return None
    back = (7 if crypto else 5) if period == "1W" else (len(k) - 1 if crypto else 21)
    start = k[max(0, len(k) - 1 - back)]
    return k[-1] / start - 1 if start else None


def pack_row(r):
    """A list row as written to the site: the 30 sparkline closes become whole numbers,
    each the distance from the current price in hundredths of a percent ("kq").
    The site turns them back into prices; this keeps the lists about a sixth smaller."""
    if r.get("p") and r.get("k"):
        r = dict(r)
        r["kq"] = [round((x / r["p"] - 1) * 1e4) if x else None for x in r.pop("k")]
    return r


def build_overview(out_dir, stocks, etfs, crypto, commodities, indices):
    """A small file with everything the Overview tab shows, so the landing page
    does not need the full lists."""
    trim = lambda r: pack_row({k: r[k] for k in ("s", "n", "p", "c", "v", "k", "l", "m", "id", "g", "u", "spot", "ix") if k in r})
    dv = lambda r: (r.get("p") or 0) * (r.get("v") or 0)
    liquid = [r for r in stocks if r.get("p") and r["p"] >= 2]
    movers, breadth = {}, {}
    for per in ("1D", "1W", "1M"):
        ch = [(r, period_change(r, per)) for r in liquid if dv(r) >= 5e6]
        ch = [(r, v) for r, v in ch if v is not None]
        movers[per] = {"up": [trim(r) for r, _ in sorted(ch, key=lambda x: -x[1])[:5]],
                       "down": [trim(r) for r, _ in sorted(ch, key=lambda x: x[1])[:5]]}
        for name, rows in (("stocks", stocks), ("etfs", etfs), ("crypto", crypto)):
            vals = [period_change(r, per, name == "crypto") for r in rows]
            vals = [v for v in vals if v is not None]
            breadth.setdefault(name, {})[per] = [sum(v > 0 for v in vals), sum(v < 0 for v in vals)]
    # Trend and momentum across liquid stocks: above their 50- and 200-day averages,
    # within 3% of the 52-week high or low, and RSI(14) past 70 or under 30.
    health = {"n": 0, "a50": 0, "a200": 0, "hi": 0, "lo": 0, "ob": 0, "os": 0}
    for r in liquid:
        x = r.get("x")
        if not x or dv(r) < 1e6:
            continue
        health["n"] += 1
        health["a50"] += (x.get("a50") or 0) > 0
        health["a200"] += (x.get("a200") or 0) > 0
        health["hi"] += x.get("h") is not None and x["h"] >= -0.03
        health["lo"] += x.get("l") is not None and x["l"] <= 0.03
        health["ob"] += (x.get("r") or 0) >= 70
        health["os"] += x.get("r") is not None and x["r"] <= 30
    by_sym = {r["s"]: r for r in etfs}
    doc = {
        "sectors": [trim(by_sym[s]) for s in SECTOR_ETFS if s in by_sym],
        "big": [trim(r) for r in sorted(liquid, key=lambda r: -dv(r))[:40]],
        "coins": [trim(r) for r in crypto if r.get("m")][:24],
        "commodities": [trim(r) for r in commodities],
        "indices": [trim(r) for r in indices],
        "movers": movers, "breadth": breadth,
    }
    if health["n"]:
        doc["health"] = {k: int(v) for k, v in health.items()}
    write_json(os.path.join(out_dir, "overview.json"), doc)
    write_logo_pack(out_dir, doc)
    # The scrolling tape at the top of every page: index funds, sectors, spot prices,
    # the largest coins and the day's biggest moves. [kind, id, symbol, price, change, group]
    one = lambda kind, r, group: [kind, r.get("id") or r["s"], r["s"], r.get("p"), r.get("c"), group]
    tape = ([one("s", r, "ix") for r in indices] + [one("s", r, "sec") for r in doc["sectors"]]
            + [one("m", r, "spot") for r in commodities if r.get("spot")] + [one("c", r, "coin") for r in crypto[:5]]
            + [one("s", r, "up") for r in movers["1D"]["up"][:3]] + [one("s", r, "down") for r in movers["1D"]["down"][:3]])
    write_json(os.path.join(out_dir, "tape.json"), [x for x in tape if x[3] is not None])


def write_peers(out_dir, profiles, stocks):
    """data/peers.json: for each stock held by a Select Sector SPDR fund, its sector fund and
    the fund's largest other holdings, shown as similar companies on the stock's page."""
    peers = {}
    for etf in SECTOR_ETFS:
        held = [h[0] for h in (profiles.get(etf) or {}).get("holdings") or [] if h[0] in stocks]
        for sym in held:
            peers.setdefault(sym, [etf, [x for x in held if x != sym][:8]])
    write_json(os.path.join(out_dir, "peers.json"), peers)
    print(f"Peers for {len(peers)} stocks")


LOGO_PACK_MAX = 400_000  # bytes of logo files in the overview's logo pack, at most


def write_logo_pack(out_dir, doc):
    """data/logos.json: the logos the Overview tab shows, as data URLs in one file,
    so the landing page needs one request for them instead of dozens."""
    rows = [r for k in ("sectors", "big", "coins", "commodities", "indices") for r in doc[k]]
    rows += [r for m in doc["movers"].values() for side in ("up", "down") for r in m[side]]
    pack, total = {}, 0
    for r in rows:
        name = r.get("l")
        if not name or r.get("spot"):
            continue
        rel = f"logos/c/{name}" if r.get("id") else f"logos/s/{name}.webp"
        path = os.path.join(out_dir, "..", rel)
        if rel in pack or not os.path.isfile(path):
            continue
        data = open(path, "rb").read()
        mime = {".png": "image/png", ".jpg": "image/jpeg"}.get(os.path.splitext(rel)[1], "image/webp")
        if total + len(data) > LOGO_PACK_MAX:
            break
        pack[rel] = f"data:{mime};base64," + base64.b64encode(data).decode()
        total += len(data)
    write_json(os.path.join(out_dir, "logos.json"), pack)
    print(f"Logo pack: {len(pack)} logos, {total // 1024} KB")


# ---------------------------------------------------------------- calendar

def build_calendar(out_dir, site_url, av_key, upcoming_dividends, symbols, today):
    """Upcoming earnings dates (Alpha Vantage, one call) and dividends (from update_dividends)."""
    prev = (fetch_json(f"{site_url}/data/calendar.json", BOT_UA, quiet404=True) if site_url else None) or {}
    wanted, until = set(symbols), (today + timedelta(days=CALENDAR_DAYS)).isoformat()
    start = today.isoformat()
    keep = lambda rows: [r for r in rows or [] if start <= r[0] <= until]
    earnings = None
    if av_key:
        body = fetch(f"{ALPHAVANTAGE_URL}?function=EARNINGS_CALENDAR&horizon=3month&apikey={av_key}", BOT_UA, limiter=AV_LIMIT)
        if body and body[:6].lower().startswith(b"symbol"):
            earnings = []
            for r in csv.DictReader(io.StringIO(body.decode("utf-8", "replace"))):
                sym, d = r.get("symbol"), r.get("reportDate") or ""
                if sym in wanted and start <= d <= until:
                    est = r.get("estimate")
                    earnings.append([d, sym, (r.get("timeOfTheDay") or "")[:12],
                                     float(est) if est not in (None, "", "None") else None])
        else:
            note_error(ALPHAVANTAGE_URL, (body or b"no data")[:120].decode("utf-8", "replace"))
    if earnings is None:
        earnings = keep(prev.get("earnings"))
    dividends = [r for r in upcoming_dividends if r[1] in wanted] if upcoming_dividends is not None else None
    if dividends is None:
        dividends = keep(prev.get("dividends"))
    earnings.sort()
    write_json(os.path.join(out_dir, "calendar.json"), {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "earnings": earnings, "dividends": dividends})
    print(f"Calendar: {len(earnings)} earnings dates, {len(dividends)} dividends")


# ---------------------------------------------------------------- dividends

def update_dividends(out_dir, site_url, key, today):
    """Last paid and next announced dividend of every US ticker, kept in data/dividends.json.

    The first run looks back DIVIDEND_BACKFILL_DAYS; later runs read the live site's file and
    fetch only from a week before its date, so a run costs a few calls. Returns
    ({ticker: {"last": row, "next": row}}, upcoming rows for the calendar or None).
    A row is [ex_date, ticker, pay_date, cash_amount, frequency, currency]."""
    prev = (fetch_json(f"{site_url}/data/dividends.json", BOT_UA, quiet404=True, retries=1) if site_url else None) or {}
    by_sym = {t: dict(v) for t, v in (prev.get("d") or {}).items()}
    until = (today + timedelta(days=CALENDAR_DAYS)).isoformat()
    since = prev.get("asOf")
    if since:
        start = (date.fromisoformat(since) - timedelta(days=7)).isoformat()
        # Still catching up on the first look back: allow as many pages as the first run.
        behind = (today - date.fromisoformat(since)).days > 14
        max_pages = DIVIDEND_BACKFILL_PAGES if behind else DIVIDEND_PAGES * 2
    else:
        start, max_pages = (today - timedelta(days=DIVIDEND_BACKFILL_DAYS)).isoformat(), DIVIDEND_BACKFILL_PAGES
    found, done = {}, False
    if key:
        data = None
        for host in MASSIVE_HOSTS:
            url = (f"{host}/v3/reference/dividends?ex_dividend_date.gte={start}&ex_dividend_date.lte={until}"
                   f"&order=asc&sort=ex_dividend_date&limit=1000&apiKey={key}")
            data = fetch_json(url, BOT_UA, limiter=MASSIVE_LIMIT)
            if data and data.get("results") is not None:
                break
            data = None
        pages = 0
        while data and pages < max_pages:
            pages += 1
            for d in data.get("results") or []:
                sym, ex, cash = d.get("ticker"), d.get("ex_dividend_date") or "", d.get("cash_amount")
                if sym and ex and cash and (d.get("dividend_type") or "CD") in ("CD", "LT", "ST"):
                    found[(sym, ex)] = [ex, sym, d.get("pay_date"), cash, d.get("frequency"),
                                        d.get("currency") or "USD"]
            nxt = data.get("next_url")
            if not nxt:
                done = True
                break
            data = fetch_json(nxt + ("&" if "?" in nxt else "?") + f"apiKey={key}", BOT_UA, limiter=MASSIVE_LIMIT)
        print(f"Dividends: {len(found)} from {pages} pages since {start}" + ("" if done else " (stopped early)"))
    if not key:
        print("warning: MASSIVE_API_KEY is not set, dividends are not refreshed", file=sys.stderr)
    today_s = today.isoformat()
    # Rows carried over: an announced dividend whose date has passed is now the last one paid.
    for v in by_sym.values():
        n = v.pop("next", None)
        if n and n[0] <= today_s and (not v.get("last") or v["last"][0] < n[0]):
            v["last"] = n
        elif n and n[0] > today_s and not found:
            v["next"] = n  # nothing fetched this run, keep the announcement
    for row in sorted(found.values()):
        v = by_sym.setdefault(row[1], {})
        if row[0] <= today_s:
            if not v.get("last") or v["last"][0] <= row[0]:
                v["last"] = row
        elif not v.get("next") or row[0] < v["next"][0]:
            v["next"] = row
    if done:
        as_of = today_s
    elif found:  # stopped early: the next run goes on from the last date read
        as_of = min(max(r[0] for r in found.values()), today_s)
    else:
        as_of = since
    write_json(os.path.join(out_dir, "dividends.json"), {"asOf": as_of, "d": by_sym})
    upcoming = sorted(r for r in found.values() if today_s <= r[0] <= until) if done else None
    return by_sym, upcoming


# ---------------------------------------------------------------- splits

def load_splits(out_dir, site_url, key, today):
    """Stock splits in the price history window as {ticker: [(execution_date, factor)]}, newest first.

    factor multiplies a price from before the split (1-for-4 forward split: 0.25)."""
    start = (today - timedelta(days=OHLC_BACKFILL_DAYS + 30)).isoformat()
    rows, ok = [], False
    if key:
        url = f"{MASSIVE_HOSTS[0]}/stocks/v1/splits?execution_date.gte={start}&limit=5000&sort=execution_date.desc&apiKey={key}"
        for _ in range(10):
            data = fetch_json(url, BOT_UA, limiter=MASSIVE_LIMIT)
            if not data or data.get("status") not in ("OK", "DELAYED"):
                break
            for r in data.get("results") or []:
                if r.get("adjustment_type") in (None, "forward_split", "reverse_split") and r.get("split_from") and r.get("split_to"):
                    rows.append([r["ticker"], r["execution_date"], r["split_from"], r["split_to"]])
            nxt = data.get("next_url")
            if not nxt:
                ok = True
                break
            url = nxt + ("&" if "?" in nxt else "?") + f"apiKey={key}"
    if not ok and site_url:
        old = fetch_json(f"{site_url}/data/splits.json", BOT_UA, quiet404=True, retries=1)
        if old and old.get("splits"):
            rows = old["splits"]
            print("Splits: using the live site's list")
    rows = sorted({tuple(r) for r in rows if r[1] >= start}, key=lambda r: r[1], reverse=True)
    write_json(os.path.join(out_dir, "splits.json"), {"splits": [list(r) for r in rows]})
    out, today_s = {}, today.isoformat()
    for t, d, f, to in rows:
        if f == to:
            continue
        if d > today_s:  # announced, not yet done: shown on the ticker page, prices untouched
            if t not in UPCOMING_SPLITS or d < UPCOMING_SPLITS[t][0]:
                UPCOMING_SPLITS[t] = [d, f, to]
        else:
            out.setdefault(t, []).append((d, f / to))
    print(f"Splits: {len(rows)} in the price window, {len(UPCOMING_SPLITS)} announced")
    return out


def adjust_splits(prices, splits):
    """Adjust [date, close, volume, open?, high?, low?] rows for splits, in place.

    Day files fetched before a split hold unadjusted prices and ones fetched after it hold
    adjusted prices, so each older day is compared with the next newer one and scaled only
    where that removes the jump."""
    for ex, f in splits:  # newest first
        nxt = None
        for row in reversed(prices):
            if row[0] >= ex:
                nxt = row[1]
                continue
            if nxt and row[1]:
                if abs(math.log(row[1] * f / nxt)) < abs(math.log(row[1] / nxt)):
                    row[1] = row[1] * f
                    row[2] = round(row[2] / f)
                    for i in range(3, len(row)):
                        row[i] = row[i] * f if row[i] is not None else None
            nxt = row[1]
    for row in prices:
        for i in (1, 3, 4, 5):
            if i < len(row) and isinstance(row[i], float):
                row[i] = round(row[i], 4)
    return prices


# ---------------------------------------------------------------- US tickers

def ohlc_tail(v):
    return v[2:5] if len(v) >= 5 and None not in v[2:5] else []


SPLITS = {}  # filled in main
UPCOMING_SPLITS = {}  # ticker -> [execution_date, split_from, split_to]
DIVIDENDS = {}  # ticker -> {"last": row, "next": row}


def build_ticker(item, kind, days, out_dir, extra=None):
    sym = item["symbol"]
    # [date, close, volume] plus open, high and low where the day file has them
    prices = [[d, *days[d][sym][:2], *ohlc_tail(days[d][sym])] for d in sorted(days) if sym in days[d]]
    if sym in SPLITS:
        adjust_splits(prices, SPLITS[sym])
    last = prices[-1][1] if prices else None
    prev = prices[-2][1] if len(prices) > 1 else None
    year = [p[1] for p in prices[-252:]]
    doc = {
        "type": kind,
        "symbol": sym,
        "name": item["name"],
        "fullName": item["fullName"],
        "exchange": item.get("exchange"),
        "priceSource": "Massive" if prices else None,
        "asOf": prices[-1][0] if prices else None,
        "last": last,
        "change": round(last - prev, 4) if last and prev else None,
        "changePct": round((last - prev) / prev, 6) if last and prev else None,
        "high52": max(year) if year else None,
        "low52": min(year) if year else None,
        "prices": prices,
        **(extra or {}),
    }
    div = DIVIDENDS.get(sym)
    if div:
        doc["dividend"] = {k: {"ex": r[0], "pay": r[2], "amount": r[3], "freq": r[4], "cur": r[5]}
                           for k, r in div.items() if r}
    if sym in UPCOMING_SPLITS:
        d, f, to = UPCOMING_SPLITS[sym]
        doc["nextSplit"] = {"date": d, "from": f, "to": to}
    write_json(os.path.join(out_dir, "t", f"{sym}.json"), doc)
    return {"s": sym, "n": item["name"], "p": last, "c": doc["changePct"],
            "v": prices[-1][2] if prices else None,
            # Last 30 closes for the small sparkline in lists.
            "k": [round(p[1], 2) for p in prices[-30:]],
            "x": tech([p[1] for p in prices])}


# ---------------------------------------------------------------- macro economy

# FRED series on the Macro page: id -> (key, how the value is shown, transform)
# transform: "level" as published, "yoy" year-over-year % change of an index, "diff" change from the prior reading
MACRO_SERIES = {
    "DFF": ("fedfunds", "pct", "level"),
    "DGS3MO": ("y3m", "pct", "level"),
    "DGS1": ("y1", "pct", "level"),
    "DGS2": ("y2", "pct", "level"),
    "DGS5": ("y5", "pct", "level"),
    "DGS10": ("y10", "pct", "level"),
    "DGS30": ("y30", "pct", "level"),
    "T10Y2Y": ("curve", "pp", "level"),
    "MORTGAGE30US": ("mortgage", "pct", "level"),
    "CPIAUCSL": ("cpi", "pct", "yoy"),
    "CPILFESL": ("corecpi", "pct", "yoy"),
    "PCEPILFE": ("corepce", "pct", "yoy"),
    "UNRATE": ("unrate", "pct", "level"),
    "PAYEMS": ("payrolls", "k", "diff"),
    "ICSA": ("claims", "k", "level"),
    "A191RL1Q225SBEA": ("gdp", "pct", "level"),
}
# FRED release names -> event key on the economic calendar
MACRO_RELEASES = {
    "Consumer Price Index": "cpi",
    "Employment Situation": "jobs",
    "Gross Domestic Product": "gdp",
    "Personal Income and Outlays": "pce",
    "Producer Price Index": "ppi",
    "Advance Monthly Sales for Retail and Food Services": "retail",
    "Unemployment Insurance Weekly Claims Report": "claims",
    "Job Openings and Labor Turnover Survey": "jolts",
}
# Second day of each FOMC meeting, when the rate decision is announced (federalreserve.gov).
# The October 2027 meeting is on strategy only and has no decision.
FOMC_DECISIONS = ["2026-12-09", "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09",
                  "2027-07-28", "2027-09-15", "2027-11-17"]


def build_macro(out_dir, site_url, key, today):
    """data/macro.json: key US economic indicators with history, and upcoming release dates."""
    start = (today - timedelta(days=365 * 6)).isoformat()
    series = []
    if key:
        for sid, (k, unit, how) in MACRO_SERIES.items():
            obs = [[d, v] for d, v, _ in fred_series(sid, key, start)]
            if how == "yoy":
                by = dict(obs)
                obs = [[d, round((v / by[f"{int(d[:4]) - 1}{d[4:]}"] - 1) * 100, 2)] for d, v in obs
                       if f"{int(d[:4]) - 1}{d[4:]}" in by]
            elif how == "diff":
                obs = [[obs[i][0], round(obs[i][1] - obs[i - 1][1], 1)] for i in range(1, len(obs))]
            elif sid == "ICSA":
                obs = [[d, round(v / 1000, 1)] for d, v in obs]
            if len(obs) > 400:  # daily series: keep the last reading of each week
                wk = {}
                for d, v in obs:
                    wk[datetime.fromisoformat(d).isocalendar()[:2]] = [d, v]
                obs = list(wk.values())
            if obs:
                series.append({"id": sid, "k": k, "u": unit, "f": how, "h": obs})
    events = []
    if key:
        end = (today + timedelta(days=CALENDAR_DAYS)).isoformat()
        data = fetch_json(f"{FRED_URL.rsplit('/', 2)[0]}/releases/dates?api_key={key}&file_type=json"
                          f"&realtime_start={today.isoformat()}&realtime_end={end}"
                          "&include_release_dates_with_no_data=true&sort_order=asc&limit=1000", BOT_UA)
        for r in (data or {}).get("release_dates", []):
            ev = MACRO_RELEASES.get(r.get("release_name"))
            if ev and r.get("date", "") >= today.isoformat():
                events.append([r["date"], ev])
    if not series and site_url:  # keep the live copy when FRED is unreachable
        old = fetch_json(f"{site_url}/data/macro.json", BOT_UA, quiet404=True, retries=1)
        if old:
            write_json(os.path.join(out_dir, "macro.json"), old)
            print("Macro: kept the live site's data")
            return
    end = (today + timedelta(days=CALENDAR_DAYS)).isoformat()
    events += [[d, "fomc"] for d in FOMC_DECISIONS if today.isoformat() <= d <= end]
    events = sorted({tuple(e) for e in events})
    write_json(os.path.join(out_dir, "macro.json"), {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "series": series, "events": [list(e) for e in events]})
    print(f"Macro: {len(series)} indicators, {len(events)} release dates")


# ---------------------------------------------------------------- search engines

def build_sitemap(out_dir, base, as_of, stock_rows, etf_rows, crypto_rows, commodity_rows, index_rows):
    """sitemap.xml and robots.txt next to the data folder, for the /s/, /c/ and /m/ entry pages."""
    root = os.path.dirname(os.path.abspath(out_dir))
    urls = [f"{base}/"]
    urls += [f"{base}/s/{r['s']}" for r in stock_rows + etf_rows if r.get("p") is not None]
    urls += [f"{base}/c/{r['id']}" for r in crypto_rows if r.get("id")]
    urls += [f"{base}/m/{r['id']}" for r in [c for c in commodity_rows if c.get("spot")] + index_rows if r.get("id")]
    urls = list(dict.fromkeys(urls))
    lastmod = f"<lastmod>{as_of}</lastmod>" if as_of else ""
    body = "".join(f"<url><loc>{html.escape(u)}</loc>{lastmod}</url>" for u in urls[:50000])
    with open(os.path.join(root, "sitemap.xml"), "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n'
                f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{body}</urlset>\n')
    with open(os.path.join(root, "robots.txt"), "w", encoding="utf-8") as f:
        f.write(f"User-agent: *\nAllow: /\n\nSitemap: {base}/sitemap.xml\n")
    print(f"Sitemap: {len(urls)} pages")


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="site/data")
    ap.add_argument("--site", default=os.environ.get("SITE_URL", ""),
                    help="live sites to carry data over from, comma separated, best first")
    ap.add_argument("--logos", default=os.environ.get("LOGO_DIR", ""),
                    help="folder of <TICKER>.webp logos from the us-stock-logos package")
    ap.add_argument("--limit", type=int, default=0, help="only build the first N stocks and ETFs")
    args = ap.parse_args()
    started = time.time()
    env = lambda k: os.environ.get(k, "").strip()
    today = datetime.now(timezone.utc).date()

    stocks, etfs = load_symbols()
    print(f"{len(stocks)} Nasdaq stocks and {len(etfs)} US ETFs in the symbol lists")
    # Day files always hold every symbol, so a --limit test run does not leave
    # gaps that later full runs would carry over.
    all_symbols = [s["symbol"] for s in stocks + etfs]
    funds = [e for e in etfs if e["symbol"] in COMMODITY_FUNDS or e["symbol"] in INDEX_FUNDS]
    if args.limit:
        stocks, etfs = stocks[: args.limit], etfs[: args.limit]
        etfs += [f for f in funds if f not in etfs]

    sites = [u.strip().rstrip("/") for u in args.site.split(",") if u.strip()]
    days, site_url = update_days(args.out, sites, env("MASSIVE_API_KEY"), all_symbols, today)
    SPLITS.update(load_splits(args.out, site_url, env("MASSIVE_API_KEY"), today))
    divs, upcoming_divs = update_dividends(args.out, site_url, env("MASSIVE_API_KEY"), today)
    DIVIDENDS.update(divs)

    stock_rows = [build_ticker(s, "stock", days, args.out) for s in stocks]
    etf_rows = [build_ticker(e, "etf", days, args.out) for e in etfs]
    profiles = update_holdings(args.out, site_url, env("ALPHAVANTAGE_API_KEY"), etf_rows)
    # Rewrite the pages of ETFs that have a profile so they carry their holdings.
    by_sym = {e["symbol"]: e for e in etfs}
    for sym, prof in profiles.items():
        if sym in by_sym:
            build_ticker(by_sym[sym], "etf", days, args.out, {"profile": prof})

    write_peers(args.out, profiles, {r["s"] for r in stock_rows})
    add_logos(args.out, args.logos, stock_rows, etf_rows)
    etf_by_sym = {r["s"]: r for r in etf_rows}
    commodity_rows = [dict(etf_by_sym[s], g=COMMODITY_FUNDS[s][1], u=COMMODITY_FUNDS[s][0])
                      for s in COMMODITY_FUNDS if s in etf_by_sym]
    spot_rows, index_rows = build_fred(args.out, env("FRED_API_KEY"), today)
    build_macro(args.out, site_url, env("FRED_API_KEY"), today)
    commodity_rows = spot_rows + commodity_rows
    # Index levels are licensed by their owners, so the index cards show the funds that track them.
    index_rows = [dict(etf_by_sym[s], ix=name) for s, name in INDEX_FUNDS.items() if s in etf_by_sym]
    caps = {}
    crypto_rows = build_crypto(args.out, env("COINGECKO_API_KEY"), caps)
    build_crypto_market(args.out, env("COINGECKO_API_KEY"), caps)
    build_news(args.out, env("MASSIVE_API_KEY"), [r["s"] for r in stock_rows + etf_rows], today)
    build_calendar(args.out, site_url, env("ALPHAVANTAGE_API_KEY"), upcoming_divs,
                   [r["s"] for r in stock_rows + etf_rows], today)
    build_intraday(args.out, env("MASSIVE_API_KEY"), env("COINGECKO_API_KEY"), stock_rows + etf_rows,
                   [{"id": r["id"], "s": r["s"]} for r in crypto_rows], today)

    generated = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    lists = {"stocks": stock_rows, "etfs": etf_rows, "crypto": crypto_rows, "commodities": commodity_rows,
             "indices": index_rows}
    for name, rows in lists.items():
        write_json(os.path.join(args.out, "list", f"{name}.json"), {"generated": generated, "rows": [pack_row(r) for r in rows]})
    # The first screen of the two long lists: their most traded rows, so phones draw quickly.
    for name in ("stocks", "etfs"):
        top = sorted(lists[name], key=lambda r: (r["p"] or 0) * (r["v"] or 0), reverse=True)[:LIST_HEAD]
        write_json(os.path.join(args.out, "list", f"{name}.head.json"), {"generated": generated, "rows": [pack_row(r) for r in top]})
    build_overview(args.out, stock_rows, etf_rows, crypto_rows, commodity_rows, index_rows)
    if sites:  # a sitemap needs the site's own address
        build_sitemap(args.out, sites[0], max(days) if days else None,
                      stock_rows, etf_rows, crypto_rows, commodity_rows, index_rows)
    write_json(os.path.join(args.out, "index.json"), {
        "generated": generated,
        "asOf": max(days) if days else None,
        "counts": {k: len(v) for k, v in lists.items()},
        "holdings": sorted(profiles),
    })
    for host, err in ERRORS.items():
        print(f"last error from {host}: {err}")
    print(f"Wrote {len(stock_rows)} stocks, {len(etf_rows)} ETFs, {len(crypto_rows)} coins, "
          f"{len(commodity_rows)} commodities; "
          f"{sum(1 for r in stock_rows + etf_rows if r['p'] is not None)} US tickers with prices; "
          f"{len(profiles)} ETF profiles; {len(days)} price days; in {time.time() - started:.0f}s")


if __name__ == "__main__":
    main()
