import base64
import os
import tempfile
import threading
import unittest
from contextlib import closing
from http.client import HTTPConnection

from archive import connect, retain, snapshot, set_status
from server import Handler, ThreadingHTTPServer, password
from kindle import evaluate

BOOK = {"asin": "B000000001", "title": "Sample book", "author": "Sample author"}
ITEM = {"source_id": "example-annotation", "location": "42", "highlight": "An example passage.", "note": "My reflection", "color": "yellow"}


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.old = os.environ.get("MARGINS_DATA_DIR")
        os.environ["MARGINS_DATA_DIR"] = self.temp.name

    def tearDown(self):
        if self.old is None:
            os.environ.pop("MARGINS_DATA_DIR", None)
        else:
            os.environ["MARGINS_DATA_DIR"] = self.old
        self.temp.cleanup()

    def test_idempotence_and_retention(self):
        with closing(connect()) as db:
            self.assertEqual(retain(db, BOOK, [ITEM]), 1)
            self.assertEqual(retain(db, BOOK, [ITEM]), 0)
            self.assertEqual(retain(db, BOOK, []), 0)
            self.assertEqual(retain(db, BOOK, [{**ITEM, "note": "Expanded note"}]), 1)
            self.assertEqual(retain(db, BOOK, [{**ITEM, "note": ""}]), 0)
            self.assertEqual(snapshot(db)["entries"][0]["note"], "Expanded note")
            self.assertEqual(len(snapshot(db)["entries"]), 1)
            set_status(db, state="ok")
            self.assertEqual(snapshot(db)["status"]["state"], "ok")

    def test_http_auth(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        server.archive_password = password()
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with closing(connect()) as db:
                retain(db, BOOK, [ITEM])
            conn = HTTPConnection("127.0.0.1", server.server_port)
            conn.request("GET", "/api/archive")
            res = conn.getresponse()
            self.assertEqual(res.status, 401)
            self.assertNotIn(b"Sample book", res.read())
            conn.close()
            auth = "Basic " + base64.b64encode(("reader:"+server.archive_password).encode()).decode()
            conn = HTTPConnection("127.0.0.1", server.server_port)
            conn.request("GET", "/api/archive", headers={"Authorization": auth})
            res = conn.getresponse()
            self.assertEqual(res.status, 200)
            self.assertEqual(res.getheader("Cache-Control"), "no-store")
            self.assertIn(b"An example passage.", res.read())
            conn.close()
            conn = HTTPConnection("127.0.0.1", server.server_port)
            conn.request("GET", "/amazon-session.json", headers={"Authorization": auth})
            res = conn.getresponse()
            self.assertEqual(res.status, 404)
            res.read()
            conn.close()
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


@unittest.skipUnless(os.environ.get("MARGINS_BROWSER_TEST"), "Set MARGINS_BROWSER_TEST=1 to run browser fixtures")
class BrowserFixtureTest(unittest.TestCase):
    def test_notebook_parser_and_dashboard(self):
        from playwright.sync_api import sync_playwright
        with tempfile.TemporaryDirectory() as temp:
            old = os.environ.get("MARGINS_DATA_DIR")
            os.environ["MARGINS_DATA_DIR"] = temp
            server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
            server.archive_password = password()
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with closing(connect()) as db:
                    retain(db, BOOK, [ITEM])
                    set_status(db, state="ok", message="Fixture sync")
                with sync_playwright() as p:
                    browser = p.chromium.launch(executable_path=os.environ.get("MARGINS_CHROMIUM") or None)
                    page = browser.new_page()
                    page.set_content("""
                      <div id="kp-notebook-library"><div class="kp-notebook-library-each-book" id="B000000001">
                        <h2>Sample book</h2><p>Sample author</p></div></div>
                      <input id="kp-notebook-annotations-asin" value="B000000001">
                      <div id="kp-notebook-annotations"><div class="kp-notebook-row-separator">
                      <input id="kp-annotation-location" value="42">
                      <span id="annotationHighlightHeader">Yellow highlight</span>
                      <span id="highlight-example-annotation">An example passage.</span>
                      <span id="note-example-annotation">My reflection</span></div></div>
                    """)
                    self.assertEqual(evaluate(page, "books"), [BOOK])
                    self.assertEqual(evaluate(page, "annotations"), [ITEM])
                    self.assertEqual(evaluate(page, "selected"), BOOK["asin"])
                    self.assertFalse(evaluate(page, "more"))
                    context = browser.new_context(http_credentials={"username":"reader","password":server.archive_password}, viewport={"width":390,"height":844})
                    page = context.new_page()
                    page.goto(f"http://127.0.0.1:{server.server_port}")
                    page.get_by_text("An example passage.", exact=True).wait_for()
                    self.assertEqual(page.locator("#books").inner_text(), "1")
                    self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
                    page.locator("#query").fill("does not exist")
                    page.get_by_text("No matching passages").wait_for()
                    page.locator("#query").fill("")
                    page.get_by_text("My reflection").wait_for()
                    if os.environ.get("MARGINS_SCREENSHOT"):
                        page.screenshot(path=os.environ["MARGINS_SCREENSHOT"], full_page=True)
                    browser.close()
            finally:
                server.shutdown()
                server.server_close()
                thread.join()
                if old is None:
                    os.environ.pop("MARGINS_DATA_DIR", None)
                else:
                    os.environ["MARGINS_DATA_DIR"] = old

if __name__ == "__main__":
    unittest.main()
