import json
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None


@unittest.skipIf(sync_playwright is None, "Playwright is not installed")
class SessionTransportBrowserSimulation(unittest.TestCase):
    def test_redirects_concurrency_timeout_and_expired_session_in_isolated_chromium(self):
        app_path = __file__.replace("tests\\session_transport_browser_simulation.py", "app.js").replace("tests/session_transport_browser_simulation.py", "app.js")
        with open(app_path, encoding="utf-8") as handle:
            app = handle.read()
        start = app.index("function receiveApiPostResult(")
        end = app.index("\nfunction callApi(", start)
        transport = app[start:end]
        transport = transport.replace(
            "if(host!=='script.google.com'&&!/(?:^|[-.])script\\.googleusercontent\\.com$/.test(host))return;",
            "if(event.origin!==API_ORIGIN)return;",
        ).replace("?12000:", "?100:").replace("?8000:", "?100:").replace(":90000;", ":100;")
        state = {"site_origin": "", "evil_origin": "", "requests": []}

        class ApiHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_POST(self):
                fields = parse_qs(self.rfile.read(int(self.headers.get("Content-Length", "0"))).decode())
                request_id = fields.get("requestId", [""])[0]
                payload = json.loads(fields.get("payload", ["{}"])[0])
                state["requests"].append({"requestId": request_id, "token": payload.get("token", ""), "mode": payload.get("mode", ""), "tag": payload.get("tag", "")})
                mode = payload.get("mode", "")
                if mode == "slow":
                    time.sleep(0.30)
                if mode == "redirect":
                    target = f"/redirect-final?rid={request_id}&tag={payload.get('tag', '')}"
                    self.send_response(303)
                    self.send_header("Location", target)
                    self.end_headers()
                    return
                if mode == "evil-origin":
                    self.send_response(303)
                    self.send_header("Location", f"{state['evil_origin']}/wrong?rid={request_id}")
                    self.end_headers()
                    return
                body = self.response_html(request_id, payload, mode)
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                try:
                    self.wfile.write(body.encode())
                except OSError:
                    pass  # The browser intentionally closed the iframe for the timeout case.

            def do_GET(self):
                query = parse_qs(urlparse(self.path).query)
                request_id = query.get("rid", [""])[0]
                payload = {"api": "status", "mode": "redirect-final", "tag": query.get("tag", [""])[0], "token": "session-token"}
                body = self.response_html(request_id, payload, "redirect-final")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(body.encode())

            def response_html(self, request_id, payload, mode):
                if mode == "expired" and not payload.get("token"):
                    result = {"ok": False, "error": "Your session expired. Enter the passcode again."}
                else:
                    result = {"ok": True, "data": {"tag": payload.get("tag", ""), "mode": mode}}
                wrong = request_id[:-1] + ("0" if request_id[-1:] != "0" else "1")
                spoof = f"window.top.postMessage({{type:'edunidhi-api-result',requestId:{json.dumps(wrong)},result:{{ok:true,data:{{tag:'wrong'}}}}}},{json.dumps(state['site_origin'])});" if mode == "spoof-id" else ""
                delayed = "setTimeout(()=>" if mode == "spoof-id" else ""
                close = ",20);" if mode == "spoof-id" else ";"
                result_script = f"window.top.postMessage({{type:'edunidhi-api-result',requestId:{json.dumps(request_id)},result:{json.dumps(result)}}},{json.dumps(state['site_origin'])})"
                return "<!doctype html><script>" + spoof + delayed + result_script + close + "</script>"

        class EvilHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_GET(self):
                request_id = parse_qs(urlparse(self.path).query).get("rid", [""])[0]
                body = "<!doctype html><script>window.top.postMessage({type:'edunidhi-api-result',requestId:" + json.dumps(request_id) + ",result:{ok:true,data:{tag:'evil'}}}," + json.dumps(state["site_origin"]) + ")</script>"
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(body.encode())

        evil_server = ThreadingHTTPServer(("127.0.0.1", 0), EvilHandler)
        evil_thread = threading.Thread(target=evil_server.serve_forever, daemon=True)
        evil_thread.start()
        state["evil_origin"] = f"http://127.0.0.1:{evil_server.server_port}"
        api_server = ThreadingHTTPServer(("127.0.0.1", 0), ApiHandler)
        api_thread = threading.Thread(target=api_server.serve_forever, daemon=True)
        api_thread.start()
        api_origin = f"http://127.0.0.1:{api_server.server_port}"

        class SiteHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_GET(self):
                prefix = f"const SCRIPT_URL={json.dumps(api_origin + '/exec')}; const API_ORIGIN={json.dumps(api_origin)}; let sessionToken='session-token'; const apiPostPending=new Map();"
                body = "<!doctype html><meta charset=utf-8><script>" + prefix + transport + "window.runApi=(action,params)=>callApiPost(action,params);window.setToken=value=>sessionToken=value;</script>"
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(body.encode())

        site_server = ThreadingHTTPServer(("127.0.0.1", 0), SiteHandler)
        site_origin = f"http://127.0.0.1:{site_server.server_port}"
        state["site_origin"] = site_origin
        site_thread = threading.Thread(target=site_server.serve_forever, daemon=True)
        site_thread.start()
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(headless=True)
                page = browser.new_page()
                page.goto(site_origin)
                redirected = page.evaluate("runApi('status',{mode:'redirect',tag:'after-redirect'})")
                self.assertEqual(redirected["data"], {"tag": "after-redirect", "mode": "redirect-final"})
                page.evaluate("window.__concurrent=Promise.all([runApi('status',{tag:'first'}),runApi('status',{tag:'second'})])")
                concurrent = page.evaluate("window.__concurrent")
                self.assertEqual({item["data"]["tag"] for item in concurrent}, {"first", "second"})
                self.assertEqual(len({item["requestId"] for item in state["requests"][-2:]}), 2)
                spoofed = page.evaluate("runApi('status',{mode:'spoof-id',tag:'matched'})")
                self.assertEqual(spoofed["data"]["tag"], "matched")
                expired = page.evaluate("setToken('');runApi('status',{mode:'expired'})")
                self.assertFalse(expired["ok"])
                self.assertIn("session expired", expired["error"])
                wrong_origin = page.evaluate("runApi('dashboardVersion',{mode:'evil-origin'}).catch(e=>({error:e.message}))")
                self.assertIn("taking longer", wrong_origin["error"])
                timed_out = page.evaluate("runApi('savePermission',{mode:'slow'}).catch(e=>({error:e.message,code:e.code,outcomeUnknown:e.outcomeUnknown}))")
                self.assertIn("taking longer", timed_out["error"])
                self.assertEqual(timed_out["error"], "The Google Sheet is taking longer than usual to respond.")
                self.assertEqual(timed_out["code"], "API_RESPONSE_TIMEOUT")
                self.assertTrue(timed_out["outcomeUnknown"], "a timed-out POST write must be read back before any retry")
                self.assertEqual(page.evaluate("apiPostPending.size"), 0)
                browser.close()
        finally:
            for server in (site_server, api_server, evil_server):
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
