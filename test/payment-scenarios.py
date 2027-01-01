"""Local browser checks for user-chosen scenarios and trial visibility. All accounts are fictional."""
import os
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:3501/'

def check(browser, width, private):
    context = browser.new_context(viewport={'width': width, 'height': 850},
                                  is_mobile=width < 500, has_touch=width < 500)
    page = context.new_page()
    page.set_default_timeout(6000)
    page.clock.set_fixed_time('2027-01-01T12:00:00Z')
    calls = []
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    profile = dict(signedIn=True, plus=True, version=1, guard="test", privateTrial=private,
                   cards=[dict(id=i, name=name, payment=None, rows=[dict(month=2026*12+11, issued=31,
                        balance=120000, previousBalance=130000, creditLimit=500000, spending=29000,
                        interest=1000, fees=0, paymentsReceived=40000, minimum=4000, purchaseRate=219000,
                        planType=1, rateCheck=1)]) for i,name in [(1,'Travel'),(2,'Personal')]])

    def route(r):
        req = r.request
        if req.url == BASE+'api/account' and req.method == 'POST':
            action = req.post_data_json['action']
            calls.append(action)
            if action == 'start':
                return r.fulfill(json={'sent': True})
            if action in ('verify','status'):
                return r.fulfill(json=profile)
            if action == 'trial' and private:
                body = req.post_data_json
                assert body['ids'] == [1,2] and body['amount'] == '375'
                return r.fulfill(json=dict(outcomes=[dict(method=m, months=8, interest=95,
                        debts=[dict(label=c['name'], firstPayment=18750, cleared=8) for c in profile['cards']])
                        for m in ('snowball','avalanche')]))
        if req.method == 'GET' and req.url.startswith(BASE):
            return r.continue_()
        return r.abort()

    def fit():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.url

    context.route('**/*', route)
    page.goto(BASE+'#multiple')
    page.locator('#pay1:visible').wait_for()
    assert not page.locator('.trial').count()
    assert page.locator('#pay1').input_value() == page.locator('#pay2').input_value() == ''
    page.locator('#pay1').fill('200')
    page.locator('#pay2').fill('60')
    page.locator('.forecastPanel .chart:visible').wait_for()
    fit()
    page.get_by_role('button',name='One card',exact=True).first.click()
    page.get_by_label('Second monthly payment (£)').fill('250')
    assert 'Estimated difference' in page.locator('.plan .result:visible').inner_text()
    page.get_by_role('button',name='Time to clear').click()
    assert page.get_by_label('Number of months').input_value() == ''
    page.get_by_label('Number of months').fill('18')
    page.get_by_text('Estimated monthly amount for this duration', exact=False).wait_for()
    fit()
    page.goto(BASE+'terms.html')
    assert page.locator('h1').inner_text() == 'About your results'
    fit()
    page.goto(BASE)
    page.locator('.hero').get_by_role('button', name='Try Plus', exact=True).click()
    page.locator('input[type=email]').fill('fixture@example.org')
    page.locator('dialog[open] button[type=submit]').click()
    page.locator('input[autocomplete="one-time-code"]').fill('12345678')
    page.locator('.memberSpace').wait_for()
    page.get_by_role('button',name='My Plan',exact=True).first.click()
    page.locator('#pay1:visible').wait_for()
    assert page.locator('#pay1').input_value() == ''
    assert page.locator('.scenarioControls select').input_value() == ''
    page.locator('.useLast').first.click()
    assert page.locator('#pay1').input_value() == '400'
    assert page.locator('#pay2').input_value() == ''
    page.locator('#pay2').fill('120')
    page.locator('.forecastPanel .chart:visible').wait_for()
    fit()
    if private:
        page.locator('.trial summary').click()
        for box in page.locator('.trial input[type=checkbox]').all():
            box.check()
        page.get_by_label('Total monthly budget (£)').fill('375')
        page.get_by_role('button',name='Compare methods').click()
        page.locator('.trial section').last.wait_for()
        assert page.locator('.trial section').count() == 2 and calls.count('trial') == 1
        assert page.locator('#pay2').input_value() == '120' and 'plan' not in calls
        fit()
    else:
        assert page.locator('.trial').count() == 0 and 'trial' not in calls
    assert not errors, errors
    print('PASS', width, 'private trial' if private else 'normal Plus', flush=True)
    context.close()

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    for width in (393,1320):
        for private in (False, True):
            check(b,width,private)
    b.close()
