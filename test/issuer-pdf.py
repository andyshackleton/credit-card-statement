"""Optional browser test using generated PDFs and the actual Statement Check reader.

Run from the repository root with Python Playwright, its Chromium build and ReportLab.
No server, customer PDFs, account credentials or email connection are used.
"""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from reportlab.pdfgen.canvas import Canvas


ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://statement-check.invalid"
# Case, pages of text or columns, expected saved figures (money in pence)
CASES = [
    (
        'dated',
        [
            [
                'Account summary as at 9 AUGUST 2016 for card number ending 0000',
                ('Account credit limit', '£1,000.00'),
                ('Available to spend as at 9 August 2016', '£693.32'),
                ('Previous balance as at 8 August 2016', '£0.00'),
                ('New transactions', '£30.68'),
                ('Payments received', 'CR £0.00'),
                ('Your new balance', '£30.68'),
                ('Payment due date', '4 SEPTEMBER 2016'),
                ('Minimum payment', '£5.00'),
                ('Estimated interest next month?', '£0.08'),
            ],
        ],
        {
            'balance': 3068,
            'creditLimit': 100000,
            'paymentsReceived': 0,
            'minimum': 500,
            'interest': None,
            'spending': None,
            'available': 693.32,
            'estimated': 0.08,
            'dueDay': 17048,
            'previousBalance': 0,
        },
    ),
    (
        'columns',
        [
            [
                ('Your credit card statement', '31 December 2026'),
                ('Your new balance', '£1,240.55', 'Minimum payment due', '£43.20'),
                ('To reach your account by', '22 January 2027'),
                ('Your credit limit', '£4,000.00'),
                ('Payments received', '£350.00CR'),
            ],
            [
                'Purchases',
                '24.9% p.a. (simple rate)',
            ],
        ],
        {
            'balance': 124055,
            'minimum': 4320,
            'paymentsReceived': 35000,
            'creditLimit': 400000,
            'purchaseRate': 249000,
            'rateBasis': 1,
            'page': 2,
            'months': 4,
        },
    ),
    (
        'grouped',
        [
            [
                'Statement date 31/12/2026',
                'Previous balance £900.75',
                'Payments received CR£200.25',
                'New transactions, fees and charges £103.00',
                'Your new balance £803.50',
                'Minimum payment £36.00',
                'Next month’s estimated interest £18.90',
                'Cash advances 31.9% p.a.',
            ],
        ],
        {
            'balance': 80350,
            'minimum': 3600,
            'paymentsReceived': 20025,
            'estimated': 18.9,
            'spending': None,
            'interest': None,
            'purchaseRate': None,
            'months': None,
        },
    ),
    (
        'credit',
        [
            [
                'Statement date 31 December 2026',
                'Previous balance £45.00',
                'Payments received CR £100.00',
                'Total purchases £0.00',
                'Closing balance -£55.00',
                'Payment due date 18 January 2027',
                'Minimum payment £10.00',
                'Purchases 20.0% p.a.',
            ],
        ],
        {
            'balance': -5500,
            'previousBalance': 4500,
            'paymentsReceived': 10000,
            'dueDay': None,
            'months': None,
            'planType': 1,
        },
    ),
    (
        'promotion',
        [
            [
                'Statement date 31 December 2026',
                'Statement balance £451.00',
                'Minimum payment £20.00',
                'Purchases 20.0% p.a.',
                'Balance transfers 0% p.a.',
            ],
        ],
        {
            'planType': 2,
            'months': None,
            'balance': 45100,
        },
    ),
    (
        'invalid',
        [
            [
                'Statement date 31 December 2026',
                'Statement balance £12x34',
                'Payment due date 31 February 2027',
            ],
        ],
        {
            'accepted': False,
        },
    ),
    (
        'conflicting',
        [
            [
                'Statement date 31 December 2026',
                'Statement balance £203.11',
            ],
            [
                'Statement balance £203.11CR',
            ],
        ],
        {
            'accepted': False,
        },
    ),
    (
        'movement',
        [
            [
                'Statement date 31 December 2026',
                'Previous balance £2,150.00',
                'Total purchases £595.60',
                'Refunds £25.00 CR',
                'Payments received £350.00 CR',
                'Statement balance £2,400.00',
                'Credit limit £5,000.00',
                'Available credit £2,600.00',
                'Interest charged £29.40',
                'Fees charged £0.00',
                'Minimum payment £62.00',
                'Payment due date 25 January 2027',
            ],
            [
                'Purchases 24.9% p.a.',
            ],
        ],
        {
            'balance': 240000,
            'spending': 57060,
            'interest': 2940,
            'dueDay': 20843,
            'months': 8,
            'page': 2,
        },
    ),
]

for name, date, rate_line, expected in [
    ('offer-until', '31 December 2026', 'Balance transfers 0% until 30 June 2027',
     {'balance': 150000, 'planType': 2, 'months': None, 'freeMonths': None}),
    ('cash-apr', '31 December 2026', 'Cash withdrawals 29.9% APR',
     {'balance': 150000, 'planType': 2, 'months': None, 'freeMonths': None}),
    ('future-date', '31 December 2027', 'Payment due date 25 January 2028', {'future': True}),
]:
    CASES.append((name, [[
        'Statement date ' + date, 'Statement balance £1,500.00',
        'Minimum payment £40.00', 'Purchases 24.9% p.a.', rate_line,
    ]], expected))


READ = """async () => {
  const {readPDF} = await import('/app/reader.js');
  const {summarise} = await import('/app/history.mjs');
  const {forecast} = await import('/app/saved-plan.mjs');
  const {freeStatement} = await import('/app/free-statement.mjs');
  let report;
  try {
    report = await readPDF(document.querySelector('input').files[0], () => {});
  } catch (error) {
    if (error.message.startsWith('No statement figures found')) return {accepted:false};
    if (error.message.includes('dated in the future')) return {future:true};
    throw error;
  }
  const row = summarise(report);
  if (!row) throw Error('Reader accepted a PDF without a usable summary');
  const result = forecast({id:1, rows:[row]}, 35000, Date.UTC(2027,0,1)/86400000);
  return {
    ...row,
    available: report.metrics.availableCredit?.value,
    estimated: report.metrics.estimatedInterest?.value,
    page: report.rates[0]?.page,
    months: result.months,
    freeMonths: freeStatement(report, Date.UTC(2027,0,1)/86400000).estimate('100')?.months,
  };
}"""


def make_pdf(filename, pages):
    canvas = Canvas(str(filename))
    for lines in pages:
        canvas.setFont("Helvetica-Bold", 13)
        canvas.drawString(38, 780, "Fictional figures for software testing only")
        canvas.setFont("Helvetica", 9)
        for index, line in enumerate(lines):
            y = 730 - index * 26
            if isinstance(line, str):
                canvas.drawString(38, y, line)
            else:
                positions = [38, 398] if len(line) == 2 else [38, 180, 286, 468]
                for x, part in zip(positions, line):
                    canvas.drawString(x, y, part)
        canvas.showPage()
    canvas.save()


def main():
    unexpected = []

    def serve(route):
        request = route.request
        path = urlparse(request.url).path
        if request.url == ORIGIN + "/" and request.method == "GET":
            return route.fulfill(content_type="text/html", body="<input type=file>")
        if path in ("/pdf.min.mjs", "/pdf.worker.min.mjs"):
            path = "/public" + path
        source = (ROOT / path.lstrip("/")).resolve()
        if (
            request.method == "GET"
            and request.url.startswith(ORIGIN + "/")
            and source.parent in (ROOT / "app", ROOT / "public")
            and source.suffix in (".js", ".mjs")
        ):
            return route.fulfill(path=source, content_type="application/javascript")
        unexpected.append((request.method, path))
        route.abort()

    with TemporaryDirectory() as directory, sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        page = browser.new_page(viewport={"width": 393, "height": 794}, has_touch=True, is_mobile=True)
        page.clock.set_fixed_time('2027-01-01T12:00:00Z')
        page.context.route("**/*", serve)
        page.goto(ORIGIN)
        for name, pages, expected in CASES:
            filename = Path(directory) / (name + ".pdf")
            make_pdf(filename, pages)
            page.locator("input").set_input_files(filename)
            result = page.evaluate(READ)
            for key, value in expected.items():
                assert result.get(key) == value, (name, key, result.get(key), value)
            print("PASS", name)
        browser.close()
    assert not unexpected, unexpected


if __name__ == "__main__":
    main()
