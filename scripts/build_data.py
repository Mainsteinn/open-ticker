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
import re
import shutil
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone

BOT_UA = "OpenTicker/1.0 (+https://github.com/Mainsteinn/open-ticker)"

NASDAQ_LIST_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqlisted.txt"
OTHER_LIST_URL = "https://www.nasdaqtrader.com/dynamic/SymDir/otherlisted.txt"
COINGECKO_URL = "https://api.coingecko.com/api/v3"
FRED_URL = "https://api.stlouisfed.org/fred/series/observations"
ALPHAVANTAGE_URL = "https://www.alphavantage.co/query"
MASSIVE_HOSTS = ["https://api.massive.com", "https://api.polygon.io"]
GROUPED_PATH = "/v2/aggs/grouped/locale/us/market/stocks/{day}?adjusted=true&apiKey={key}"

MAX_DAYS = 504             # about two years of trading days, the free plan's history
MAX_NEW_DAYS = 50          # price days fetched per run; the free plan allows 5 calls a minute
COMPLETE_MARKER = "SPY"    # a day file without this ETF predates ETF coverage and is fetched again
CRYPTO_COUNT = 100         # top coins by market cap
HOLDINGS_PER_RUN = 24      # Alpha Vantage's free plan allows 25 requests a day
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
    "DCOILWTICO": ("WTI crude oil", "Energy", "USD per barrel"),
    "DCOILBRENTEU": ("Brent crude oil", "Energy", "USD per barrel"),
    "DHHNGSP": ("Henry Hub natural gas", "Energy", "USD per million BTU"),
}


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
        missing = [d for d in wanted if d not in days and d not in holidays]
        # Days saved before ETFs were covered are fetched again, newest first.
        missing += [d for d in wanted if d in days and COMPLETE_MARKER not in days[d]]
        missing = missing[:MAX_NEW_DAYS]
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


def build_crypto(out_dir, key):
    """Top coins by market cap with a year of daily closes, from CoinGecko."""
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
                     "k": [p[1] for p in prices[-30:]]})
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

def build_fred(out_dir, key, today):
    if not key:
        print("warning: FRED_API_KEY is not set, spot commodity prices are skipped", file=sys.stderr)
        return []
    start = (today - timedelta(days=740)).isoformat()
    rows = []
    for sid, (name, group, unit) in FRED_SERIES.items():
        data = fetch_json(f"{FRED_URL}?series_id={sid}&api_key={key}&file_type=json&observation_start={start}", BOT_UA)
        obs = (data or {}).get("observations", [])
        prices = [[o["date"], float(o["value"]), 0] for o in obs if o.get("value") not in (None, ".", "")]
        if not prices:
            continue
        last = prices[-1][1]
        prev = prices[-2][1] if len(prices) > 1 else None
        year = [p[1] for p in prices[-252:]]
        doc = {
            "type": "spot", "symbol": sid, "id": sid, "name": name, "fullName": f"{name} spot price",
            "exchange": "Spot", "group": group, "unit": unit, "priceSource": "FRED",
            "asOf": prices[-1][0], "last": last,
            "change": round(last - prev, 4) if prev else None,
            "changePct": round((last - prev) / prev, 6) if prev else None,
            "high52": max(year), "low52": min(year), "prices": prices,
        }
        write_json(os.path.join(out_dir, "m", f"{sid}.json"), doc)
        rows.append({"s": sid, "id": sid, "n": name, "g": group, "u": unit, "spot": 1, "p": last,
                     "c": doc["changePct"], "v": None, "k": [p[1] for p in prices[-30:]]})
    return rows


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
        todo = sorted((r["s"] for r in pool), key=lambda s: (profiles.get(s) or {}).get("fetched", ""))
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


# ---------------------------------------------------------------- US tickers

def build_ticker(item, kind, days, out_dir, extra=None):
    sym = item["symbol"]
    prices = [[d, days[d][sym][0], days[d][sym][1]] for d in sorted(days) if sym in days[d]]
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
    write_json(os.path.join(out_dir, "t", f"{sym}.json"), doc)
    return {"s": sym, "n": item["name"], "p": last, "c": doc["changePct"],
            "v": prices[-1][2] if prices else None,
            # Last 30 closes for the small sparkline in lists.
            "k": [round(p[1], 2) for p in prices[-30:]]}


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="site/data")
    ap.add_argument("--site", default=os.environ.get("SITE_URL") or "https://open-ticker.pages.dev",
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
    funds = [e for e in etfs if e["symbol"] in COMMODITY_FUNDS]
    if args.limit:
        stocks, etfs = stocks[: args.limit], etfs[: args.limit]
        etfs += [f for f in funds if f not in etfs]

    sites = [u.strip().rstrip("/") for u in args.site.split(",") if u.strip()]
    days, site_url = update_days(args.out, sites, env("MASSIVE_API_KEY"), all_symbols, today)

    stock_rows = [build_ticker(s, "stock", days, args.out) for s in stocks]
    etf_rows = [build_ticker(e, "etf", days, args.out) for e in etfs]
    profiles = update_holdings(args.out, site_url, env("ALPHAVANTAGE_API_KEY"), etf_rows)
    # Rewrite the pages of ETFs that have a profile so they carry their holdings.
    by_sym = {e["symbol"]: e for e in etfs}
    for sym, prof in profiles.items():
        if sym in by_sym:
            build_ticker(by_sym[sym], "etf", days, args.out, {"profile": prof})

    add_logos(args.out, args.logos, stock_rows, etf_rows)
    etf_by_sym = {r["s"]: r for r in etf_rows}
    commodity_rows = [dict(etf_by_sym[s], g=COMMODITY_FUNDS[s][1], u=COMMODITY_FUNDS[s][0])
                      for s in COMMODITY_FUNDS if s in etf_by_sym]
    commodity_rows += build_fred(args.out, env("FRED_API_KEY"), today)
    crypto_rows = build_crypto(args.out, env("COINGECKO_API_KEY"))

    generated = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    lists = {"stocks": stock_rows, "etfs": etf_rows, "crypto": crypto_rows, "commodities": commodity_rows}
    for name, rows in lists.items():
        write_json(os.path.join(args.out, "list", f"{name}.json"), {"generated": generated, "rows": rows})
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
