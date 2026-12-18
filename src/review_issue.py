"""Open the review issue for posts/<date>/ with card previews and the caption."""
import glob, json, os, subprocess, sys

date = sys.argv[1]
repo = os.environ["GITHUB_REPOSITORY"]
folder = f"posts/{date}"
c = json.load(open(f"{folder}/content.json", encoding="utf-8"))
sha = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
imgs = "\n".join(f"<img src=\"https://raw.githubusercontent.com/{repo}/{sha}/{p}\" width=\"260\">"
                 for p in sorted(glob.glob(f"{folder}/[0-9][0-9].jpg")))
caption = open(f"{folder}/caption.txt", encoding="utf-8").read()
src = f"\n출처: {c['source_name']} {c['source_url']}\n" if c.get("source_url") else ""
body = f"""**{date} ({c['day']}) 업로드 예정 카드예요.** 내일 아침 8시에 자동으로 올라가요.

- 그대로 올리기: 아무것도 안 하면 돼요.
- 막기: 이 이슈에 `hold` 라벨을 달거나 이슈를 닫아주세요.
- 글자 고치기: [`content.json`](https://github.com/{repo}/edit/main/{folder}/content.json)을 고치면 카드가 다시 그려져요.
- 캡션 고치기: [`caption.txt`](https://github.com/{repo}/edit/main/{folder}/caption.txt)
{src}
{imgs}

**캡션**
```
{caption}
```
"""
subprocess.run(["gh", "label", "create", "review", "--force", "-R", repo], check=False)
subprocess.run(["gh", "label", "create", "hold", "--color", "D9628A", "--force", "-R", repo], check=False)
subprocess.run(["gh", "issue", "create", "-R", repo, "--title", f"[{date}] {c['day']} 카드 검토",
                "--label", "review", "--body", body], check=True)
