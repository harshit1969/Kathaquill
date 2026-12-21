"""User-authorized browser sync; no Amazon credentials, API keys or private Kindle files."""
import os
from contextlib import closing
import time
from pathlib import Path
from urllib.parse import urlparse

from archive import connect, now, retain, root, set_status

NOTEBOOK = "https://read.amazon.com/notebook"
SCRIPT = Path(__file__).with_name("notebook.js").read_text()


def browser_state():
    return root() / "amazon-session.json"


def persist_session(context):
    # The file contains account session cookies. Keep it outside the repo, owner-readable only.
    path = browser_state()
    temp = path.with_suffix(".tmp")
    data = context.storage_state()
    import json
    fd = os.open(temp, os.O_CREAT | os.O_TRUNC | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w") as file:
        json.dump(data, file)
    temp.chmod(0o600)
    temp.replace(path)


def notebook_ready(page):
    return urlparse(page.url).hostname == "read.amazon.com" and page.locator("#kp-notebook-library").count() > 0


def evaluate(page, name):
    return page.evaluate(f"() => ({SCRIPT}).{name}()")


def login():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        context = browser.new_context()
        page = context.new_page()
        page.goto(NOTEBOOK)
        print("Sign in directly to Amazon in the browser. Complete MFA if asked. Then return here.")
        input("When the Kindle Notebook is visible, press Enter: ")
        if not notebook_ready(page):
            browser.close()
            raise SystemExit("Notebook not visible. No session saved.")
        persist_session(context)
        browser.close()
    print(f"Session saved privately to {browser_state()}. Start or resume the sync worker.")


def sync_once():
    with closing(connect()) as db:
        set_status(db, state="syncing", last_attempt=now(), message="Checking Kindle Notebook")
        if not browser_state().is_file():
            set_status(db, state="needs_login", message="Connect Amazon using the login command on your server.")
            return False
        try:
            from playwright.sync_api import sync_playwright
            changed = 0
            incomplete = []
            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                try:
                    context = browser.new_context(storage_state=str(browser_state()))
                    page = context.new_page()
                    response = page.goto(NOTEBOOK, wait_until="domcontentloaded", timeout=45000)
                    if response and response.status in (403, 429):
                        set_status(db, state="blocked", message="Amazon denied or limited access. Sync paused; your archive is safe.")
                        return False
                    try:
                        page.locator("#kp-notebook-library").wait_for(timeout=15000)
                    except Exception:
                        set_status(db, state="needs_login", message="Notebook unavailable. Sign in again or check Amazon in a browser.")
                        return False
                    if not notebook_ready(page):
                        set_status(db, state="needs_login", message="Amazon session expired. Sign in again.")
                        return False
                    books = evaluate(page, "books")
                    # Load more library cards through normal scrolling, if the notebook uses lazy loading.
                    for _ in range(20):
                        page.evaluate("""() => { const box = document.querySelector('#kp-notebook-library'); box?.lastElementChild?.scrollIntoView({block:'end'}); for(let p=box;p;p=p.parentElement) { if(p.scrollHeight>p.clientHeight+10) p.scrollTop=p.scrollHeight; } }""")
                        page.wait_for_timeout(400)
                        expanded = evaluate(page, "books")
                        merged = {b["asin"]: b for b in books + expanded}
                        if len(merged) == len(books):
                            break
                        books = list(merged.values())
                    if not books:
                        set_status(db, state="partial", message="No recognizable books found. Existing highlights were retained.")
                        return False
                    for book in books:
                        try:
                            card = page.locator(f'.kp-notebook-library-each-book[id="{book["asin"]}"], .kp-notebook-library-each-book[data-asin="{book["asin"]}"]').first
                            card.click(timeout=10000)
                            # Confirm selected book before storing text under its title.
                            page.wait_for_function("asin => document.querySelector('#kp-notebook-annotations-asin')?.value === asin",
                                                   arg=book["asin"], timeout=12000)
                            page.wait_for_timeout(1200)
                            # Incrementally preserve every visible page, even if pagination fails.
                            current = evaluate(page, "annotations")
                            if not current and page.locator("#kp-notebook-annotations .kp-notebook-row-separator").count():
                                incomplete.append(book["asin"])
                            changed += retain(db, book, current)
                            seen = {tuple(sorted(row.items())) for row in current}
                            for _ in range(80):
                                if not evaluate(page, "more"):
                                    break
                                evaluate(page, "scroll")
                                page.wait_for_timeout(1800)
                                new = evaluate(page, "annotations")
                                changed += retain(db, book, new)
                                signature = {tuple(sorted(row.items())) for row in new}
                                if signature.issubset(seen) and evaluate(page, "more"):
                                    incomplete.append(book["asin"])
                                    break
                                seen.update(signature)
                            else:
                                if evaluate(page, "more"):
                                    incomplete.append(book["asin"])
                            time.sleep(1)
                        except Exception:
                            incomplete.append(book["asin"])
                    persist_session(context)
                finally:
                    browser.close()
            if incomplete:
                set_status(db, state="partial", message=f"Archived visible annotations; {len(set(incomplete))} book(s) could not be fully checked.",
                           last_change_count=changed)
                return False
            set_status(db, state="ok", last_success=now(), message="Visible Kindle annotations checked.", last_change_count=changed)
            return True
        except Exception:
            # Never log cookies, HTML or private highlights.
            set_status(db, state="error", message="Sync failed. Your existing archive is safe; check server setup and connectivity.")
            return False
