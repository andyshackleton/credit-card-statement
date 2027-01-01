"""Local browser regression for the fictional Free and Plus dashboards."""
import os
from playwright.sync_api import sync_playwright

ORIGIN = 'http://127.0.0.1:3501/'


def exercise(browser, width):
    context = browser.new_context(viewport={"width": width, "height": 844}, timezone_id="Europe/London",
                                  is_mobile=width < 500, has_touch=width < 500)
    page = context.new_page()
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(ORIGIN)
                  and route.request.method == 'GET' else route.abort())

    def button(name, parent=None):
        return (parent or page).get_by_role("button", name=name, exact=True).first

    def snapshot():
        top = page.locator('.singleOverview:visible')
        assert top.locator('.singleTop span').last.inner_text() == 'December 2026'
        assert top.locator('.singleMetric strong').inner_text() == '£2,400'
        assert '25 Jan 2027' in top.locator('.minimumRow').inner_text()
        data = [top.locator('.balanceBridge').inner_text(), top.locator('.minimumRow').inner_text()]
        for metric in ['Spending', 'Interest']:
            button(metric, top).click()
            data.append(top.locator('.singleMetric strong').inner_text())
        button('Balance', top).click()
        assert data[-2:] == ['£570.60', '£29.40']
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        return data

    page.goto(ORIGIN + '#free-account')
    free = snapshot()
    page.goto(ORIGIN + '#plus-dashboard')
    scope = page.locator('button.scope:visible')
    scope.wait_for()
    assert page.locator('.chartAmount strong').inner_text() == '£4,500'
    scope.click()
    button('Everyday', page.locator('dialog[open]')).click()
    assert snapshot() == free
    plot = page.locator('.portfolioPlot button')
    assert plot.count() == 6
    plot.nth(4).click()
    assert page.locator('.singleMetric strong').inner_text() == '£2,150'
    plot.nth(5).click()
    assert page.locator('.singleMetric strong').inner_text() == '£2,400'
    page.locator('.minimumRow').click()
    page.locator('#pay1:visible').wait_for()
    assert page.locator('.scenarioRow').count() == 1
    assert page.locator('#pay1').input_value() == '350'
    assert '£2,400' in page.locator('.scenarioRow').inner_text()
    assert 'August 2027' in page.locator('.forecastPanel').inner_text()
    page.locator('#pay1').fill('355')
    button('Save scenario').click()
    page.get_by_text('Scenario saved for this example only.').wait_for()
    button('All cards',page.locator('.scenarioControls')).click()
    assert [page.locator('#pay'+str(i)).input_value() for i in (1,2,3)] == ['355','175','125']
    assert '£655' in page.locator('.paySum').inner_text()
    assert page.locator('.goalLabel select').input_value() == str(2027*12+8)
    button('My Progress').click()
    page.locator('.chartAmount:visible').wait_for()
    for name, value in [('Holiday','£1,250'),('Business','£850')]:
        scope.click()
        button(name, page.locator('dialog[open]')).click()
        assert page.locator('.singleMetric strong').inner_text() == value
    assert not errors, errors
    context.close()
    print('PASS', width, 'Free, Plus, all cards, history and single card plan', flush=True)


if __name__ == '__main__':
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        for size in [393, 1320]:
            exercise(browser, size)
        browser.close()
