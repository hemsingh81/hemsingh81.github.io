#!/usr/bin/env python3
"""place-shots.py: puts the pictures of learning/shots/ into the chapters of "Why This Service?" and writes the page with all pictures.
A chapter has a line <!-- shots --> (first time) or a block between <!-- shots:start --> and <!-- shots:end --> (later). Drawn AWS forms come from shots/aws-forms.json."""
import json, pathlib, re, html
ROOT = pathlib.Path(__file__).resolve().parents[1]; S = ROOT / "shots"; N = ROOT / "notes"
W, PAD = 760, 34

def svg(f):
    """One AWS create form, drawn by us from the field names of the AWS docs"""
    e = html.escape; y = 0; out = []
    t = lambda x, y, s, size=14, w=400, c="#16191f": out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{w}" fill="{c}">{e(str(s))}</text>')
    box = lambda x, y, w, h, fill="#fff", st="#7d8998", r=6, extra="": out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{st}" {extra}/>')
    out.append(f'<rect width="{W}" height="42" fill="#232f3e"/>'); t(PAD, 27, f["service"], 15, 600, "#fff"); y = 42
    t(PAD, y + 26, f.get("menu", ""), 12, 400, "#5f6b7a"); t(PAD, y + 58, f["title"], 23, 700); y += 78
    for x in f["fields"]:
        if "group" in x:
            t(PAD, y + 26, x["group"], 17, 700); out.append(f'<line x1="{PAD}" x2="{W-PAD}" y1="{y+37}" y2="{y+37}" stroke="#d5dbdb"/>'); y += 48; continue
        k, v = x["type"], x.get("value", "")
        if k in ("text", "select"):
            t(PAD, y + 15, x["label"], 14, 600); box(PAD, y + 24, 420, 32); t(PAD + 12, y + 45, v)
            if k == "select": out.append(f'<path d="M{PAD+396} {y+37} l6 7 l6 -7z" fill="#5f6b7a"/>')
            if x.get("note"): t(PAD + 436, y + 45, x["note"], 12, 400, "#5f6b7a")
            y += 70
        elif k == "radio":
            t(PAD, y + 15, x["label"], 14, 600); y += 24
            opts = x.get("options") or [v]
            for o in opts:
                on = o == opts[0]; out.append(f'<circle cx="{PAD+9}" cy="{y+11}" r="7.5" fill="#fff" stroke="{"#0972d3" if on else "#7d8998"}" stroke-width="{5 if on else 1.3}"/>'); t(PAD + 27, y + 16, o); y += 26
            if x.get("note"): t(PAD + 27, y + 12, x["note"], 12, 400, "#5f6b7a"); y += 18
            y += 12
        else:
            on = str(v).lower() not in ("off", "false", "disabled", "no", "disable", "unchecked", "")
            if k == "toggle": box(PAD, y + 3, 32, 18, "#0972d3" if on else "#aab7b8", "none", 9); out.append(f'<circle cx="{PAD+(23 if on else 9)}" cy="{y+12}" r="7" fill="#fff"/>')
            else:
                box(PAD, y + 3, 17, 17, "#0972d3" if on else "#fff", "#0972d3" if on else "#7d8998", 3)
                if on: out.append(f'<path d="M{PAD+4} {y+12} l3.5 4 l6 -8" fill="none" stroke="#fff" stroke-width="2"/>')
            t(PAD + 44, y + 17, x["label"], 14, 600)
            if x.get("note"): t(PAD + 44, y + 35, x["note"], 12, 400, "#5f6b7a"); y += 18
            y += 34
    bw = 28 + 8.6 * len(f["button"]); out.append(f'<rect x="{W-PAD-bw:.0f}" y="{y+8}" width="{bw:.0f}" height="34" rx="17" fill="#ec7211"/>'); out.append(f'<text x="{W-PAD-bw/2:.0f}" y="{y+30}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">{e(f["button"])}</text>')
    y += 62
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{y}" viewBox="0 0 {W} {y}" font-family="Helvetica, Arial, sans-serif"><rect width="{W}" height="{y}" fill="#fff"/>{"".join(out)}</svg>', y

def load():
    L = json.loads((S / "shots.json").read_text())
    p = S / "aws-forms.json"
    for f in json.loads(p.read_text()) if p.exists() else []:
        s, h = svg(f); (S / f"{f['id']}.svg").write_text(s)
        L.append({**f, "cloud": "AWS", "w": W, "h": h, "drawn": True})
    return L

def card(x):
    look = "\n".join("- " + re.sub(r"^(.+?) = ", lambda m: f"**{m[1]}**: ", l).rstrip(".") + "." for l in x["look"])
    if x.get("drawn"): file, by = f"{x['id']}.svg", f"Drawn for this page with the field names of the [AWS documentation]({x['page']}). It is not a screenshot, and the real page looks a little different."
    else: file, by = f"{x['id']}.webp", f"Screen: {x['by']}, [{x['licence']}](https://creativecommons.org/licenses/by/4.0/), [source]({x['from']}), {x['year']}, made smaller{', ' + x['cut'] if x.get('cut') else ''}. The portal changes over time."
    what = {"redis": "Azure Cache for Redis, the older service"}.get(x["id"].split("-")[0], x["service"])
    alt = html.escape(f"{what}: {x['shows']}", quote=True)
    by = re.sub(r"\[(.+?)\]\((.+?)\)", r'<a href="\2">\1</a>', by)
    return f"**{what}.** {x['shows']}\n\n<img src=\"shots/{file}\" width=\"{x['w']}\" height=\"{x['h']}\" loading=\"lazy\" alt=\"{alt}\">\n\n{look}\n\n<p class=\"shot-by\">{by}</p>\n"

MAP = {"why-app-service": "app-service-", "why-functions": "functions- logicapps- aws-lambda", "why-container-apps": "container-apps- aws-ecs", "why-docker": "acr-", "why-kubernetes": "aks-", "why-apim": "apim-",
       "why-messaging": "servicebus- aws-sqs aws-sns", "why-events": "eventgrid- eventhubs- aws-eventbridge", "why-storage": "storage- aws-s3", "why-cosmos": "cosmos- aws-dynamodb", "why-sql": "sql- aws-rds", "why-redis": "redis-",
       "why-network": "frontdoor- appgw- waf- loadbalancer- nsg- private-endpoint firewall- aws-cloudfront", "why-identity": "app-registration managed-identity rbac- keyvault- aws-iam", "why-monitor": "appinsights- monitor- loganalytics-",
       "why-recovery": "sql-failover-group cosmos-global-regions storage-redundancy", "why-ai": "openai- search-", "why-aws": "aws-vpc aws-security aws-ec2 aws-auto aws-asg aws-alb aws-application"}

ALBUM = [("Where your code runs", ["why-app-service", "why-functions", "why-container-apps", "why-docker", "why-kubernetes"]), ("APIs, messages and events", ["why-apim", "why-messaging", "why-events"]),
         ("Where data lives", ["why-storage", "why-cosmos", "why-sql", "why-redis"]), ("The way in and the private network", ["why-network", "why-aws"]), ("Identity, secrets and monitoring", ["why-identity", "why-monitor"]), ("AI services", ["why-ai"])]

def album(L):
    seen = set(); out = []; said = {}
    for name, slugs in ALBUM:
        said[kebab(name)] = []
        out.append(f"## {name}\n\nThe lines under each picture say what to look at.\n\n<!-- shots:start -->\n")
        for s in slugs:
            for p in MAP[s].split():
                for x in L:
                    if x["id"].startswith(p) and x["id"] not in seen: seen.add(x["id"]); out.append(card(x)); said[kebab(name)].append(x)
        out.append("<!-- shots:end -->\n")
    real = sum(not x.get("drawn") for x in L)
    (N / "why-screens.md").write_text(f"""---
title: The screen album
track: Why This Service?
date: 2026-12-25
summary: {real} real screens of Azure services and {len(L) - real} drawn AWS forms in one place. Look, cover the names, and test what you remember.
---

An interviewer can hear if you've seen a service or only read about it. Here are the pages where you create and set up the services of this track, so your eyes know them too.

## Learning objectives

After this page, you'll be able to:

- Recognise a service from its settings page
- Name two or three settings that you'd choose first, and say why
- Speak about a service as if you had it open in front of you

## How to train with this page

1. Look at one group, about five minutes. Read the lines under each picture.
2. Press **Test me**. The names and the lines are covered now.
3. For each picture, say aloud: which service is it, what would I set here, and why?
4. Tap the line under the picture to check yourself.
5. Come back tomorrow, and take the next group.

The Azure pictures come from Microsoft's open documentation. Portals change often, so a button can be somewhere else today. The settings and their meaning stay much longer. The AWS forms are drawn for this page, because AWS doesn't share its screens with an open licence.

""" + "\n".join(out) + """
## Key takeaways

- The first page of a create form shows what you can't change easily later: region, tier, partition key, network.
- A setting that you can explain is worth more than ten names.
- Five pictures a day are enough. Repeat them after a day and after a week.

## What next?

- [The duels: 60 choices on one page](#why-cheatsheet) for the choice between two services
- [Why this one, and not that one](#why-story) for the five-step answer
- Free practice accounts exist at Azure and AWS. Open one real create page and compare it with the picture. You can leave the page without creating anything.
""")
    spoken("why-screens", said); print("album", len(seen), "pictures")

def spoken(slug, parts):
    """The voice text of a picture section, made from the picture notes (no writer needed). parts: heading key -> pictures"""
    f = ROOT / "explain" / f"{slug}.json"
    if not f.exists() and slug != "why-screens": return
    d = json.loads(f.read_text()) if f.exists() else {}
    low = lambda s: s[0].lower() + s[1:] if s[:2] != s[:2].upper() and not re.match(r"[A-Z]\S*[A-Z]|(Azure|Linux|Windows|Kubernetes|Docker|App|Service|Front|Cosmos|Event|Key|Blob|Redis|Lambda|Entra) ", s) else s
    for key, L in parts.items():
        out = [f"{'Now look at the pictures, not at me.' if len(L) > 1 else 'Look at the picture for a moment.'} These are the pages where somebody really sets up the service, so your eyes can remember them."]
        last = ""
        for i, x in enumerate(L[:6]):
            how = ["The first picture", "The next one", "The third one", "Then one more", "The fifth one", "And the last one for now"][i]
            name = "" if x["service"] == last else f" is from {x['service']}"; last = x["service"]
            shows = low(x["shows"].rstrip("."))
            look = [l.split(" = ", 1) for l in x["look"] if " = " in l][:2]
            out.append(f"{how}{name}: {shows}. " + " ".join(f"{('Find', 'Then look at')[j]} “{k.rstrip('.')}”: {v.rstrip('.')}." for j, (k, v) in enumerate(look)))
        out.append("Now press Test me. The names and the lines are covered. Say aloud which service it is, and what you would set first.")
        d[key] = "\n".join(out)
    f.write_text(json.dumps(d, ensure_ascii=False, indent=0) + "\n")

kebab = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def main():
    import sys
    L = load(); used = set(); only = sys.argv[1:]
    for slug, pre in MAP.items():
        mine = [x for p in pre.split() for x in L if x["id"].startswith(p)]; used |= {x["id"] for x in mine}
        if only and slug not in only: continue
        f = N / f"{slug}.md"
        if not f.exists(): print("not there yet:", slug); continue
        t = f.read_text(); block = "<!-- shots:start -->\n\n" + "\n".join(map(card, mine)) + "\n<!-- shots:end -->"
        n = re.sub(r"<!-- shots -->|<!-- shots:start -->.*?<!-- shots:end -->", lambda m: block, t, count=1, flags=re.S)
        if n != t: f.write_text(n)
        spoken(slug, {"the-screens-you-should-know": mine})
        print(slug, len(mine), "pictures")
    album(L)
    print("without a chapter:", [x["id"] for x in L if x["id"] not in used])
if __name__ == "__main__": main()
