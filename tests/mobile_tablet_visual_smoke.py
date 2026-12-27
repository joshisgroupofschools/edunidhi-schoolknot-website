import json
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import gettempdir

from playwright.sync_api import sync_playwright


GROUPS = ["SSC KG", "SSC 1-5", "SSC 6-10", "EUROKIDS", "CBSE 1-10", "Kakatiya School", "Sri Gayatri School"]


class MobileTabletVisualSmoke(unittest.TestCase):
    def test_operational_dashboard_at_mobile_tablet_and_desktop_widths(self):
        root = Path(__file__).resolve().parents[1]
        now = "2026-12-24T06:30:00.000Z"
        student = {
            "admission": "VISUAL-001", "group": "SSC 1-5", "name": "A Very Long Synthetic Student Name",
            "className": "5 Sahas [SSC]", "isActive": True, "total": 1200000, "totalPaid": 200000,
            "due": 1000000, "dueTillDate": 1000000, "monthlyDues": {"DECEMBER": 1000000},
            "pastDueMonthAmounts": {"DECEMBER": 1000000}, "components": [{"label": "December school fee", "month": "DECEMBER", "amount": 1000000, "dueTillDateAmount": 1000000, "dueDate": "2026-12-01"}],
            "permissionDate": "2026-12-31", "permissionDateSource": "MANUAL", "manualActionState": "STOP",
            "cardStatus": "NOT_ISSUED", "payments": [], "messageTasks": [], "status": "ACTIVE",
        }
        dashboard = {
            "accessGroup": "All Groups", "groupNames": GROUPS,
            "groups": {group: ([student] if group == "SSC 1-5" else [{**student,"admission":"VISUAL-CBSE","group":"CBSE 1-10","name":"Synthetic CBSE Student","className":"5 Scholars [CBSE]"}] if group == "CBSE 1-10" else []) for group in GROUPS},
            "totalStudents": 2, "lastSuccess": now, "lastPaymentCheck": now,
            "dashboardStale": False, "dashboardRevision": "visual-synthetic:g1", "workflowRevision": 0,
        }
        cohorts = [{"label": group, "receiptCount": 1, "uniqueReceiptStudents": 1, "datedReceiptCount": 1,
            "days": [{"day": 24, "receipts": 1}], "months": [{"month": "2026-12", "receipts": 1}],
            "weekdays": [{"day": "Thursday", "receipts": 1}], "modes": [{"mode": "UPI", "receipts": 1}],
            "paymentTiming": {"matchedAllocations": 1, "onTime": 1, "early": 0, "late": 0, "lateDaysTotal": 0, "lateDaysHistogram": {}},
            "outstandingByMonth": [{"month": "2026-12", "students": 1, "amount": 1000000}]} for group in GROUPS]
        cohorts.append({**cohorts[0], "label": "Overall"})
        analytics = {
            "dataAsOf": now, "uniqueStudents": 1, "receiptCount": 1, "uniqueReceiptStudents": 1,
            "datedReceiptCount": 1, "undatedReceipts": 0, "outOfAcademicYearDateReceipts": 0,
            "computationMs": 12, "servedFromCache": True, "uniqueOutstandingThroughNovember": 1,
            "paymentTiming": {"matchedAllocations": 1, "onTime": 1, "early": 0, "late": 0, "lateDaysTotal": 0, "lateDaysHistogram": {}},
            "comparisonSeries": cohorts,
            "days": [{"day": 24, "receipts": 1}], "months": [{"month": "2026-12", "receipts": 1}],
            "weekdays": [{"day": "Thursday", "receipts": 1}], "modes": [{"mode": "UPI", "receipts": 1}],
            "monthlyDues": [{"month": "December 2026", "outstandingStudents": 1}],
            "uniqueOutstandingByFirstDueMonth": [{"month": "2026-12", "students": 1, "amount": 1000000}],
            "availableDueMonths": ["2026-12"],
        }
        class SiteHandler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_GET(self):
                request_path = self.path.split("?", 1)[0]
                path = root / request_path.lstrip("/")
                if request_path == "/":
                    path = root / "index.html"
                if not path.is_file() or root not in path.resolve().parents:
                    self.send_error(404)
                    return
                body = path.read_bytes()
                if path.name == "app.js":
                    source = body.decode("utf-8")
                    fixture = json.dumps(dashboard, ensure_ascii=False)
                    replacement = "buildPinKeypad();sessionToken='" + ("a" * 64) + "';sessionStorage.setItem('edunidhi_session',sessionToken);sessionStorage.setItem('edunidhi_login_group','All Groups');sessionStorage.setItem('edunidhi_session_expires_at',String(Date.now()+3600000));data=" + fixture + ";document.getElementById('pinOverlay').hidden=true;filtersApplied=true;prepareManagementLoginDefaults();applyAccessVisibility();renderData();status('Saved balances ready','Last updated synthetic test data.');"
                    source, count = source.replace("buildPinKeypad();acceptLogin();startApiWarmup();", replacement), source.count("buildPinKeypad();acceptLogin();startApiWarmup();")
                    if count != 1:
                        self.send_error(500, "The synthetic UI fixture could not replace the app bootstrap.")
                        return
                    body = source.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8" if path.suffix == ".html" else "text/javascript; charset=utf-8")
                self.end_headers()
                self.wfile.write(body)

        server = ThreadingHTTPServer(("127.0.0.1", 0), SiteHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        screenshots = Path(gettempdir()) / "edunidhi-responsive-check"
        screenshots.mkdir(exist_ok=True)
        try:
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(headless=True)
                for width, height in [(320, 700), (360, 800), (375, 812), (390, 844), (412, 915), (430, 932), (768, 1024), (1024, 768), (1366, 900), (1440, 900)]:
                    page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1)
                    page.goto(f"http://127.0.0.1:{server.server_port}/", wait_until="domcontentloaded")
                    page.wait_for_selector("#studentRows tr")
                    self.assertIn("A Very Long Synthetic Student Name", page.locator("#studentRows").inner_text())
                    metrics = page.evaluate("({viewport:innerWidth,document:document.documentElement.scrollWidth,body:document.body.scrollWidth,header:document.querySelector('header')?.getBoundingClientRect().height,rows:document.querySelector('#studentRows')?.getBoundingClientRect().width})")
                    self.assertLessEqual(metrics["document"], width + 1, f"document overflow at {width}px: {metrics}")
                    self.assertLessEqual(metrics["body"], width + 1, f"body overflow at {width}px: {metrics}")
                    if width in (375, 768):
                        group_switch = page.locator("#managementGroupSelect")
                        self.assertTrue(group_switch.is_visible(), f"management group switch is visible at {width}px")
                        group_switch.select_option("CBSE 1-10")
                        self.assertEqual(page.locator("#studentRows tr").count(), 1, "management selection filters to the chosen school")
                        self.assertIn("VISUAL-CBSE", page.locator("#studentRows").inner_text())
                        group_switch.select_option("All")
                        self.assertEqual(page.locator("#studentRows tr").count(), 2, "returning to All Groups restores both authorized school rosters")
                    if width == 375:
                        page.evaluate("""() => {
                          const base = data.groups['SSC 1-5'][0];
                          const make = (group, admission, due, permissionDate) => ({...base, group, admission, name: `${group} Synthetic Student`, due, dueTillDate: due, total: due, monthlyDues: due ? {DECEMBER: due} : {}, pastDueMonthAmounts: due ? {DECEMBER: due} : {}, components: due ? [{label:'December school fee',month:'DECEMBER',amount:due,dueTillDateAmount:due,dueDate:'2026-12-01'}] : [], permissionDate, permissionHistory:[], messageTasks:[]});
                          data.groups['SSC KG'] = [make('SSC KG','VISUAL-KG',6000,'2026-12-31')];
                          data.groups.EUROKIDS = [make('EUROKIDS','VISUAL-EURO',6000,'2026-12-31')];
                          data.groups['Sri Gayatri School'] = [make('Sri Gayatri School','VISUAL-SG',6000,'2026-12-31')];
                          data.groups['Kakatiya School'] = [make('Kakatiya School','VISUAL-KTS',6000,'2026-12-31')];
                          for (const [group, admission] of [['SSC KG','VISUAL-KG'],['EUROKIDS','VISUAL-EURO'],['Sri Gayatri School','VISUAL-SG']]) {
                            data.groups[group][0].fatherMobile = '9876543210';
                            data.groups[group][0].messageTasks = [{id:`synthetic-permission-${admission}`,category:'PERMISSION_GIVEN_TODAY',eventKey:`GIVEN|2026-12-25|${admission}`,status:'PENDING',createdAt:new Date().toISOString(),messageType:'PERMISSION_CONFIRMATION'}];
                          }
                          data.totalStudents = 6;
                          renderData();
                        }""")
                        for group in ("SSC KG", "EUROKIDS", "Sri Gayatri School"):
                            page.evaluate("sessionStorage.setItem('edunidhi_login_group'," + json.dumps(group) + ");applyAccessVisibility();renderData()")
                            self.assertFalse(page.locator("#inchargeWork").is_hidden(), f"{group} in-charge work panel should be visible")
                            self.assertFalse(page.locator("#nonCardGroupWorkGrid").is_hidden(), f"{group} should use the three fee-status work cards")
                            special_rect = page.locator("#nonCardGroupWorkGrid").evaluate("element => ({width:element.getBoundingClientRect().width,height:element.getBoundingClientRect().height})")
                            self.assertGreater(special_rect["height"], 0, f"{group} fee-status cards should occupy visible mobile layout space")
                            self.assertTrue(page.locator("#standardWorkGrid").is_hidden(), f"{group} should not show card issue/return work")
                            self.assertEqual(page.locator("[data-special-work-card]").count(), 3)
                            page.screenshot(path=str(screenshots / f"workflow-{group.lower().replace(' ', '-')}-375.png"), full_page=True)
                            page.evaluate("document.getElementById('permissionFilter').value='ALL';selectTodayWork('SPECIAL_WITH_PERMISSION')")
                            self.assertEqual(page.locator("#studentRows .parent-message-preview").count(), 1, f"{group}: a pending permission message in the special-school queue gets its own message preview")
                            preview = page.locator("#studentRows .parent-message-preview p").text_content()
                            self.assertIn("is extended up to 31/12/2026", preview.lower(), f"{group}: message preview uses the saved permission event")
                            self.assertTrue(page.locator("#studentRows .wa-btn").is_enabled(), f"{group}: WhatsApp preparation is available with a valid parent number")
                            self.assertTrue(page.locator("#studentRows .sms-btn").is_enabled(), f"{group}: SMS preparation is available with a valid parent number")
                            self.assertEqual(page.locator("#studentRows button[aria-label='Record that the parent message was sent']").count(), 1, f"{group}: staff can explicitly record message completion")
                            page.screenshot(path=str(screenshots / f"workflow-{group.lower().replace(' ', '-')}-parent-message-375.png"), full_page=True)
                        page.evaluate("sessionStorage.setItem('edunidhi_login_group','Kakatiya School');applyAccessVisibility();renderData()")
                        self.assertTrue(page.locator("#nonCardGroupWorkGrid").is_hidden(), "Kakatiya must use the standard card workflow")
                        self.assertFalse(page.locator("#standardWorkGrid").is_hidden())
                        page.screenshot(path=str(screenshots / "workflow-kakatiya-card-375.png"), full_page=True)
                        page.evaluate("sessionStorage.setItem('edunidhi_login_group','All Groups');applyAccessVisibility();renderData()")
                        page.evaluate("openPermissionActions(data.groups['SSC KG'][0])")
                        self.assertFalse(page.locator("#permissionActionModal").is_hidden(), "permission date review dialog opens for the selected synthetic student")
                        page.screenshot(path=str(screenshots / "permission-date-dialog-375.png"), full_page=False)
                        page.evaluate("closePermissionActions()")
                        page.evaluate("selectManagementGroup('All')")
                        page.evaluate("""() => {
                          const seed = data.groups['SSC 1-5'][0];
                          const make = (admission, due, permissionDate, action='STOP') => ({...seed,group:'CBSE 1-10',admission,name:`Synthetic ${admission}`,className:'5 Scholars [CBSE]',isActive:true,total:due,totalPaid:0,due,dueTillDate:due,monthlyDues:due?{DECEMBER:due}:{},pastDueMonthAmounts:due?{DECEMBER:due}:{},components:due?[{label:'December school fee',month:'DECEMBER',amount:due,dueTillDateAmount:due,dueDate:'2026-12-01'}]:[],permissionDate,permissionDateSource:permissionDate?'MANUAL':'',permissionHistory:[],manualActionState:action,cardStatus:'NOT_ISSUED',cardWorkIssuedPaymentKey:'',permissionWorkIssuedPaymentKey:'',partialPaymentEventKey:'',partialPaymentReviewPending:false,latestPayment:null,ledger:[],payments:[],messageTasks:[]});
                          const card=make('VISUAL-CARD',0,'');
                          const partial=make('VISUAL-PARTIAL',6000,'2026-12-31');partial.partialPaymentEventKey='SYNTHETIC-PARTIAL-1';partial.partialPaymentReviewPending=true;partial.totalPaid=1000;partial.latestPayment={amount:1000,date:'2026-12-25',status:'2',receiptNumber:'SYNTHETIC-PARTIAL-1'};
                          partial.cardStatus='ISSUED';
                          const action=make('VISUAL-ACTION',10000,'','STOP');action.cardStatus='ISSUED';
                          const message=make('VISUAL-MESSAGE',10000,'2026-12-31');message.cardStatus='ISSUED';message.messageTasks=[{id:'synthetic-message-task',category:'PERMISSION_GIVEN_TODAY',eventKey:'GIVEN|2026-12-25|VISUAL-MESSAGE',status:'PENDING',createdAt:new Date().toISOString(),messageType:'PERMISSION_CONFIRMATION'}];message.fatherMobile='9876543210';
                          data.groups['CBSE 1-10']=[card,partial,action,message];data.totalStudents=7;
                        }""")
                        page.evaluate("sessionStorage.setItem('edunidhi_login_group','CBSE 1-10');applyAccessVisibility();renderData()")
                        page.evaluate("document.getElementById('permissionFilter').value='ALL';selectTodayWork('BIOMETRIC_TO_ISSUE')")
                        self.assertEqual(page.locator("#studentRows tr").count(), 1, "Cards to Issue opens only the eligible synthetic student")
                        self.assertIn("Mark card issued", page.locator("#studentRows").inner_text())
                        card_button = page.locator("#studentRows button[aria-label='Mark biometric card issued']")
                        self.assertGreaterEqual(card_button.evaluate("element=>element.getBoundingClientRect().height"), 40, "card action remains a touch-sized control on mobile")
                        page.screenshot(path=str(screenshots / "workflow-cards-to-issue-375.png"), full_page=True)
                        page.evaluate("document.getElementById('permissionFilter').value='ALL';selectTodayWork('PERMISSION_TO_ISSUE_PAID')")
                        self.assertEqual(page.locator("#studentRows tr").count(), 1, "Slips to Issue opens the partial-payment student")
                        self.assertIn("Review date", page.locator("#studentRows").inner_text())
                        slip_button = page.locator("#studentRows button[aria-label='Mark this permission slip as issued']")
                        self.assertTrue(slip_button.is_disabled(), "slip issuance remains blocked until the partial-payment permission date is reviewed")
                        page.screenshot(path=str(screenshots / "workflow-partial-payment-review-375.png"), full_page=True)
                        page.evaluate("document.getElementById('permissionFilter').value='ALL';selectTodayWork('COLLECT_BACK_CARD')")
                        self.assertEqual(page.locator("#studentRows tr").count(), 3, "Collect Back includes each above-tolerance synthetic student once")
                        page.evaluate("document.getElementById('permissionFilter').value='ALL';selectTodayWork('TODAY_ACTION_LIST')")
                        self.assertEqual(page.locator("#studentRows tr").count(), 1, "Action List excludes students with permission or a partial-payment slip task")
                        self.assertIn("VISUAL-ACTION", page.locator("#studentRows").inner_text())
                        page.screenshot(path=str(screenshots / "workflow-action-list-375.png"), full_page=True)
                        page.evaluate("document.getElementById('permissionFilter').value='ALL';selectTodayWork('PARENT_MESSAGES_TODAY')")
                        self.assertEqual(page.locator("#studentRows tr").count(), 2, "Parent Messages Today opens both the pending saved event and the current automatic reminder")
                        self.assertIn("VISUAL-MESSAGE", page.locator("#studentRows").inner_text())
                        self.assertIn("VISUAL-ACTION", page.locator("#studentRows").inner_text())
                        self.assertEqual(page.locator("#inchargeGivenCount").inner_text(), "2 remaining", "the displayed parent-message count equals the clickable list")
                        self.assertEqual(page.locator("#studentRows button[aria-label='Record that the parent message was sent']").count(), 2)
                        page.screenshot(path=str(screenshots / "workflow-parent-messages-today-375.png"), full_page=True)
                    page.screenshot(path=str(screenshots / f"dashboard-{width}.png"), full_page=True)
                    if width in (375, 768):
                        page.evaluate("document.getElementById('paymentAnalyticsModal').hidden=false;renderPaymentAnalytics(" + json.dumps(analytics) + ")")
                        page.wait_for_timeout(40)
                        headings = page.locator(".analytics-section h3").all_text_contents()
                        for title in (
                            "Payment timing against fee due dates",
                            "Which day of the month do payments arrive?",
                            "Which month receives most payments?",
                            "Which weekday do payments arrive?",
                            "Which payment methods are used?",
                            "When were payments made relative to fee due dates?",
                            "Unique students by earliest outstanding due month",
                            "Students with no dues or a small balance",
                        ):
                            self.assertIn(title, headings, f"analytics report family missing at {width}px")
                        analytics_metrics = page.evaluate("({dialog:document.querySelector('.analytics-dialog').getBoundingClientRect().width,scroll:document.querySelector('.analytics-dialog').scrollWidth,client:document.querySelector('.analytics-dialog').clientWidth,body:document.querySelector('.analytics-body').scrollWidth,bodyClient:document.querySelector('.analytics-body').clientWidth})")
                        self.assertLessEqual(analytics_metrics["scroll"], analytics_metrics["client"] + 1, f"analytics dialog overflow at {width}px: {analytics_metrics}")
                        self.assertLessEqual(analytics_metrics["body"], analytics_metrics["bodyClient"] + 1, f"analytics body overflow at {width}px: {analytics_metrics}")
                        page.screenshot(path=str(screenshots / f"analytics-{width}.png"), full_page=False)
                    page.close()
                browser.close()
        finally:
            server.shutdown()
            server.server_close()
        print(f"Synthetic dashboard screenshots saved to {screenshots}; responsive widths passed: 320, 360, 375, 390, 412, 430, 768, 1024, 1366, 1440px.")


if __name__ == "__main__":
    unittest.main()
