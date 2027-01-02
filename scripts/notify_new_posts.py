"""새 기록과 추천주식을 텔레그램 채널에 알린다. 사용법: notify_new_posts.py <이전 커밋> [--dry-run]"""
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request

SITE = "https://vanquish-log.pages.dev"


def at_commit(commit, path):
    res = subprocess.run(["git", "show", f"{commit}:{path}"], capture_output=True, text=True)
    return json.loads(res.stdout) if res.returncode == 0 else None


def current(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def new_posts(before):
    posts = []
    old = at_commit(before, "data/journal.json")
    if old is not None:
        seen = {e["id"] for e in old.get("entries", [])}
        for e in current("data/journal.json").get("entries", []):
            if e["id"] not in seen:
                href = e.get("href") or ""
                if not re.fullmatch(r"[\w-]+\.html", href):
                    href = f"journal-detail.html?id={urllib.parse.quote(e['id'])}"
                link = f"{SITE}/{href}"
                posts.append(f"📝 {e['title']}\n\n{e.get('summary', '')[:200]}\n\n{link}")
    old = at_commit(before, "data/daily-picks/index.json")
    if old is not None:
        latest = current("data/daily-picks/index.json").get("latest")
        if latest and latest not in old.get("dates", []):
            posts.append(f"📈 {latest} AI 추천주식이 올라왔어요.\nAI 참고 리서치이고 투자 권유가 아니에요.\n\n{SITE}/invest.html#picks")
    return posts


def send(text):
    token = os.environ["TELEGRAM_BOT_TOKEN"]
    data = urllib.parse.urlencode({"chat_id": os.environ["TELEGRAM_CHAT_ID"], "text": text}).encode()
    try:
        urllib.request.urlopen(f"https://api.telegram.org/bot{token}/sendMessage", data, timeout=20).read()
    except urllib.error.HTTPError as e:
        sys.exit(f"텔레그램 전송 실패: {e.code} {e.read().decode(errors='replace')}")


if __name__ == "__main__":
    for post in new_posts(sys.argv[1])[:5]:
        print(post, "\n---")
        if "--dry-run" not in sys.argv:
            send(post)
