"""Publish posts/<date>/ to Instagram as a carousel, unless the review issue says not to.

Usage: python src/publish.py [--date YYYY-MM-DD] [--force]
Env: IG_ACCESS_TOKEN, IG_USER_ID, GITHUB_REPOSITORY, GITHUB_TOKEN, (optional) IG_GRAPH_VERSION
"""
import argparse
import datetime as dt
import glob
import os
import sys
import time
from zoneinfo import ZoneInfo

import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GRAPH = f"https://graph.instagram.com/{os.environ.get('IG_GRAPH_VERSION', 'v24.0')}"
REPO = os.environ["GITHUB_REPOSITORY"]
GH = {"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "Accept": "application/vnd.github+json"}


def review_issue(date: str):
    r = requests.get(f"https://api.github.com/repos/{REPO}/issues",
                     params={"labels": "review", "state": "all", "per_page": 50}, headers=GH, timeout=30)
    r.raise_for_status()
    for issue in r.json():
        if f"[{date}]" in issue["title"]:
            return issue
    return None


def comment(issue, body):
    requests.post(issue["comments_url"], json={"body": body}, headers=GH, timeout=30)


def ig(method, path, **params):
    params["access_token"] = os.environ["IG_ACCESS_TOKEN"]
    r = requests.request(method, f"{GRAPH}/{path}", data=params if method == "POST" else None,
                         params=params if method == "GET" else None, timeout=60)
    if not r.ok:
        sys.exit(f"Instagram API error {r.status_code}: {r.text}")
    return r.json()


def wait_ready(container_id):
    for _ in range(30):
        status = ig("GET", container_id, fields="status_code").get("status_code")
        if status == "FINISHED":
            return
        if status in ("ERROR", "EXPIRED"):
            sys.exit(f"container {container_id} failed: {status}")
        time.sleep(5)
    sys.exit(f"container {container_id} not ready in time")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--date", default=dt.datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat())
    ap.add_argument("--force", action="store_true", help="skip the review-issue check")
    a = ap.parse_args()
    folder = os.path.join(ROOT, "posts", a.date)
    images = sorted(glob.glob(os.path.join(folder, "[0-9][0-9].jpg")))
    if not images:
        print(f"no cards for {a.date}; nothing to publish")
        return
    if os.path.exists(os.path.join(folder, "published.txt")):
        print("already published")
        return

    issue = None if a.force else review_issue(a.date)
    if not a.force:
        if issue is None:
            sys.exit("no review issue found; not publishing (safety)")
        labels = {l["name"] for l in issue["labels"]}
        if issue["state"] == "closed" or "hold" in labels:
            print("review issue is closed or on hold; skipping")
            comment(issue, "⏸️ 보류 상태라 업로드하지 않았어요.")
            return

    caption = open(os.path.join(folder, "caption.txt"), encoding="utf-8").read().strip()
    raw = f"https://raw.githubusercontent.com/{REPO}/main/posts/{a.date}"
    children = []
    for img in images[:10]:
        c = ig("POST", f"{os.environ['IG_USER_ID']}/media",
               image_url=f"{raw}/{os.path.basename(img)}", is_carousel_item="true")
        children.append(c["id"])
    for cid in children:
        wait_ready(cid)
    carousel = ig("POST", f"{os.environ['IG_USER_ID']}/media",
                  media_type="CAROUSEL", children=",".join(children), caption=caption)
    wait_ready(carousel["id"])
    post = ig("POST", f"{os.environ['IG_USER_ID']}/media_publish", creation_id=carousel["id"])
    link = ig("GET", post["id"], fields="permalink").get("permalink", "")
    open(os.path.join(folder, "published.txt"), "w").write(f"{post['id']}\n{link}\n")
    print("published", link)
    if issue:
        comment(issue, f"✅ 업로드 완료: {link}")
        requests.patch(issue["url"], json={"state": "closed"}, headers=GH, timeout=30)


if __name__ == "__main__":
    main()
