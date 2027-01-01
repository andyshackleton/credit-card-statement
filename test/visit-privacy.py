"""Exercise tab privacy against a local production build with a fictional account API."""
import json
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
                return route.fulfill(json={"sent": True})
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
    hero = page.locator(".hero")
    if event == "offline":
        with page.expect_file_chooser() as picker:
            hero.get_by_role("button", name="Check one statement for free").click()
        assert not picker.value.is_multiple()
        hero.get_by_role("button", name="Find my PDF").click()
        page.locator("dialog[open]").get_by_role("button", name="Try Plus", exact=True).wait_for()
        page.keyboard.press("Escape")
        entry = hero.get_by_role("button", name="Try Plus", exact=True)
        assert "Free preview" in entry.inner_text()
        assert "Upload multiple statements at once" in entry.inner_text()
        assert entry.bounding_box()["y"] + entry.bounding_box()["height"] < page.locator(".mobileDock").bounding_box()["y"]
        entry.click()
        assert page.locator(".verifyForm h2").inner_text() == "Get started with Plus"
        assert "No payment details needed" in page.locator(".verifyForm").inner_text()
    else:
        page.locator(".mobileHow").click()
    page.locator("input[type=email]").fill("fictional@example.org")
    page.locator("dialog[open] button[type=submit]").click()
    pin = page.locator('input[autocomplete="one-time-code"][inputmode=numeric]')
    pin.fill("0123456")
    assert actions == ["start"]
    pin.fill("0123 4567")
    dashboard = page.locator(".memberSpace" if plus else ".freeDashboard")
    dashboard.wait_for()
    if event == "offline":
        if plus:
            page.get_by_role("button", name="Back to Statement Check").click()
            with page.expect_file_chooser() as picker:
                hero.get_by_role("button", name="Add statements", exact=True).click()
            assert picker.value.is_multiple()
            hero.get_by_role("button", name="Open my dashboard").click()
            dashboard.wait_for()
        else:
            page.get_by_role("button", name="Start using Plus").wait_for()
            page.locator(".plusStorage summary").click()
            assert "encrypts your history" in page.locator(".plusStorage").inner_text()
            page.get_by_role("button", name="Stay on Free").click()
        assert not {"enable", "check", "import"}.intersection(actions)
    assert actions.count("verify") == 1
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


def example_controls(browser, route, plan):
    context = browser.new_context(viewport={"width": 393, "height": 794}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.set_default_timeout(10000)
    unexpected = []

    def intercept(route):
        request = route.request
        if request.url.startswith(ORIGIN + "/") and request.method == "GET" and "/api/" not in request.url:
            return route.continue_()
        unexpected.append(request.method)
        route.abort()

    context.route("**/*", intercept)
    page.goto(ORIGIN + "/#" + route)
    page.locator("button.accountMenu").click()
    dialog = page.locator("dialog[open]")

    def button(name):
        return dialog.get_by_role("button", name=name, exact=True)

    button("Your data").click()
    page.locator(".dataExpiry").wait_for()
    assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth")
    with page.expect_download() as requested:
        button("Download example").click()
    with open(requested.value.path(), encoding="utf-8") as file:
        copy = json.load(file)
    assert copy["fictional"] and copy["plan"] == plan
    assert "guard" not in copy
    if plan == "Plus":
        assert len(copy["cards"]) == 3 and sum(len(c["statements"]) for c in copy["cards"]) == 18
    else:
        assert "cards" not in copy and copy["freeUsage"]["uploads"] == 1
    button("Delete account").click()
    assert not button("Simulate deletion").is_enabled()
    button("Keep my account").click()
    button("Delete account").click()
    dialog.locator("input").fill("DELETE")
    button("Simulate deletion").click()
    dialog.get_by_text("Example complete", exact=True).wait_for()
    button("Exit example").click()
    page.locator(".hero").wait_for()
    assert not unexpected, unexpected
    context.close()
    print("PASS", route, "fictional download and deletion without API access")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        for plus in (False, True):
            for event in ("offline", "expiry", "resume"):
                exercise(browser, plus, event)
        for route, plan in (("free-account", "Free"), ("plus-dashboard", "Plus"), ("plus", "Plus")):
            example_controls(browser, route, plan)
        browser.close()
