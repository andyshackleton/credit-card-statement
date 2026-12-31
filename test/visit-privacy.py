"""Exercise tab privacy against a local production build with a fictional account API."""
import os
from playwright.sync_api import sync_playwright

ORIGIN = "http://127.0.0.1:3501"
HOUR = 60 * 60 * 1000


def exercise(browser, plus, event):
    context = browser.new_context(viewport={"width": 393, "height": 794}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.clock.install()
    page.set_default_timeout(8000)
    unexpected = []
    actions = []
    account = dict(
        signedIn=True, guard="fixture", plus=plus, canEnable=True, left=3, uploads=0,
        reset="1 January 2027", version=1, displayName="Fictional",
        cards=[dict(id=1, name="Travel", payment=40000, rows=[
            dict(month=2026*12+11, balance=120000, previousBalance=130000,
                 creditLimit=500000, spending=29000, interest=1000, fees=0,
                 paymentsReceived=40000, minimum=4000, purchaseRate=219000, planType=1)
        ])] if plus else [],
    )

    def intercept(route):
        request = route.request
        if request.url == ORIGIN + "/api/account" and request.method == "POST":
            action = request.post_data_json["action"]
            actions.append(action)
            if action == "start":
                return route.fulfill(json={"sent": True, "flow": "example"})
            if action in ("verify", "status"):
                return route.fulfill(json=account)
            if action == "logout":
                return route.abort("internetdisconnected")
        if request.url.startswith(ORIGIN + "/") and request.method == "GET":
            return route.continue_()
        unexpected.append(request.method)
        route.abort()

    context.route("**/*", intercept)
    page.on("pageerror", lambda error: unexpected.append("page error"))
    page.goto(ORIGIN)
    page.locator(".mobileHow").click()
    page.locator("input[type=email]").fill("fictional@example.org")
    page.locator("dialog[open] button[type=submit]").click()
    page.locator("input[autocomplete=one-time-code]").fill("12345678")
    page.locator("dialog[open] button[type=submit]").click()
    dashboard = page.locator(".memberSpace" if plus else ".freeDashboard")
    dashboard.wait_for()
    dashboard.get_by_role("button", name="Privacy", exact=True).click()
    page.locator(".privacyDetails summary").last.click()
    page.locator(".privacyDetails details[open]").wait_for()
    assert page.locator(".privacyDialog").evaluate("el => el.scrollWidth <= el.clientWidth")
    page.locator(".privacyDialog .close").click()
    if event == "offline":
        dashboard.get_by_role("button", name="Sign out", exact=True).click()
        page.get_by_text("This tab is signed out", exact=True).wait_for()
        assert actions[-1] == "logout"
    elif event == "expiry":
        page.clock.fast_forward(12 * HOUR + 1000)
    else:
        page.evaluate("""() => {
          const pastDeadline = Date.now() + 12 * 3600000 + 1000;
          Date.now = () => pastDeadline;
          document.dispatchEvent(new Event("visibilitychange"));
        }""")
    page.locator(".hero").wait_for()
    assert dashboard.count() == 0
    assert not page.locator(".report, .cardFacts").count()
    assert page.locator(".mobileHow").inner_text() == "Sign in"
    assert not unexpected, unexpected
    context.close()
    print("PASS", "Plus" if plus else "Free", event)


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for plus in (False, True):
            for event in ("offline", "expiry", "resume"):
                exercise(browser, plus, event)
        browser.close()
