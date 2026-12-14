"""Browser regression checks for the route editor, using mock coordinates."""
import argparse
from math import isclose
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

PROGRESS_KEY = 'gomi-route:progress:v2'
OLD_PATH_KEY = 'gomi-route:drawn-paths:v1'
PATH_KEY = 'gomi-route:drawn-paths:v2'


def choose_day(page, day):
    page.get_by_role('button', name=f'{day}曜日', exact=True).click()


def nav_coordinates(page, coordinates):
    link = urlparse(page.locator('#nav-apple').get_attribute('href'))
    assert link.hostname == 'maps.apple.com'
    destination = parse_qs(link.query)['destination'][0]
    actual = [float(value) for value in destination.split(',')]
    assert len(actual) == len(coordinates)
    assert all(isclose(a, b, rel_tol=0, abs_tol=1e-10) for a, b in zip(actual, coordinates))


def edit_and_check(browser, origin, profile, label):
    context = browser.new_context(**profile, locale='ja-JP')
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    assert page.goto(origin, wait_until='domcontentloaded').status == 200
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    expect(page.locator('#nav-card a')).to_have_count(1)
    expect(page.locator('iframe')).to_have_count(0)
    choose_day(page, '月')
    rows = page.locator('#stops input')
    pins = page.locator('.route-marker .pin')
    rows.first.check()
    page.get_by_role('button', name='通る道を描く').click()
    expect(rows).to_have_count(0)
    expect(page.locator('#nav-card')).to_be_hidden()
    map_area = page.locator('#map')
    map_area.scroll_into_view_if_needed()
    click = map_area.tap if profile.get('has_touch') else map_area.click
    click(position={'x': 109, 'y': 83})
    expect(rows).to_have_count(1)
    expect(rows.first).to_be_disabled()
    expect(page.locator('#draw-save')).to_be_disabled()
    page.locator('#draw-passage').check()
    click(position={'x': 156, 'y': 113})
    expect(rows).to_have_count(1)
    page.locator('#draw-passage').uncheck()
    click(position={'x': 212, 'y': 143})
    expect(rows).to_have_count(2)
    expect(pins).to_have_text(['1', '2'])
    page.once('dialog', lambda dialog: dialog.dismiss())
    choose_day(page, '火')
    expect(page.locator('#routeTitle')).to_contain_text('月曜日')
    page.get_by_role('button', name='この線を保存').click()
    expect(rows.first).to_be_enabled()
    expect(page.locator('#count')).to_have_text('0 / 2')
    manual_points = page.evaluate('(key) => JSON.parse(localStorage.getItem(key)).mon', PATH_KEY)
    assert [point['collect'] for point in manual_points] == [True, False, True]
    nav_coordinates(page, manual_points[0]['position'])
    rows.first.check()
    expect(page.locator('#percent')).to_have_text('50%')
    expect(page.locator('.pin--done')).to_have_text('1')
    nav_coordinates(page, manual_points[2]['position'])
    rows.last.check()
    expect(page.locator('#nav-heading')).to_have_text('終点へナビ')
    nav_coordinates(page, manual_points[2]['position'])

    page.reload(wait_until='domcontentloaded')
    choose_day(page, '月')
    expect(page.locator('#percent')).to_have_text('100%')
    page.get_by_role('button', name='保存した線を編集').click()
    page.get_by_role('button', name='1点戻す').click()
    expect(rows).to_have_count(1)
    page.get_by_role('button', name='取り消す', exact=True).click()
    expect(page.locator('#percent')).to_have_text('100%')
    choose_day(page, '火')
    expect(rows).to_have_count(3)
    expect(page.locator('#percent')).to_have_text('0%')
    choose_day(page, '月')
    page.once('dialog', lambda dialog: dialog.accept())
    page.get_by_role('button', name='進捗をリセット').click()
    expect(page.locator('#percent')).to_have_text('0%')
    page.once('dialog', lambda dialog: dialog.accept())
    page.get_by_role('button', name='保存した線を削除').click()
    expect(rows).to_have_count(3)
    expect(rows.first).to_be_checked()
    expect(page.locator('#nav-destination')).to_have_text('京都文化博物館')
    assert not errors, errors
    context.close()
    print(f'{label}: PASS — draft, non-collection point, order, navigation, progress, storage, undo, reset and sample restore', flush=True)


def failure_and_migration_checks(browser, origin):
    legacy = {
        'mon': [[35.012, 135.766], [35.011, 135.765]],
        'tue': [[35.013, 135.768], [999, 135.766]],
    }
    context = browser.new_context()
    context.add_init_script(
        f"""if (localStorage.getItem('{OLD_PATH_KEY}') === null) {{
          localStorage.setItem('{OLD_PATH_KEY}', JSON.stringify({legacy!r}));
        }}"""
    )
    # Also exercise the static map and a failed storage write.
    context.route('**/vendor/leaflet/leaflet.js', lambda route: route.abort())
    page = context.new_page()
    page.goto(origin, wait_until='domcontentloaded')
    choose_day(page, '月')
    expect(page.locator('#fallback')).to_be_visible()
    expect(page.locator('#fallback circle')).to_have_count(2)
    expect(page.locator('#draw-start')).to_be_disabled()
    expect(page.locator('#stops input')).to_have_count(2)
    choose_day(page, '火')
    expect(page.locator('#stops input')).to_have_count(3)
    page.evaluate(
        """key => {
            const write = Storage.prototype.setItem;
            Storage.prototype.setItem = function(k, value) {
              if (k === key) throw new DOMException('Mock storage write failure', 'QuotaExceededError');
              return write.call(this, k, value);
            };
        }""",
        PROGRESS_KEY,
    )
    page.locator('#stops input').nth(0).check()
    page.locator('#stops input').nth(1).check()
    expect(page.locator('#count')).to_have_text('2 / 3')
    expect(page.locator('#storagemsg')).to_contain_text('保存できません')
    context.close()
    print('PASS — old saved route, invalid day isolated, static map and unavailable storage', flush=True)


def tab_checks(browser, origin):
    context = browser.new_context()
    first, second = context.new_page(), context.new_page()
    for page in [first, second]:
        page.goto(origin, wait_until='domcontentloaded')
        choose_day(page, '月')
    first.locator('#stops input').nth(0).check()
    expect(second.locator('#stops input').nth(0)).to_be_checked()
    second.locator('#stops input').nth(1).check()
    expect(first.locator('#count')).to_have_text('2 / 3')
    for page in [first, second]:
        page.get_by_role('button', name='通る道を描く').click()
        page.locator('#draw-passage').check()
        page.evaluate("map.fire('click', {latlng: L.latLng(35.012,135.76)})")
        page.evaluate("map.fire('click', {latlng: L.latLng(35.011,135.77)})")
        expect(page.locator('#stops input')).to_have_count(0)
    first.get_by_role('button', name='この線を保存').click()
    expect(first.locator('#status')).to_have_text('回収地点がありません')
    expect(first.locator('#nav-heading')).to_have_text('終点へナビ')
    nav_coordinates(first, [35.011, 135.77])
    second.get_by_role('button', name='この線を保存').click()
    expect(second.locator('#draw-msg')).to_contain_text('別のタブでルートが更新されました')
    expect(second.locator('#draw-controls')).to_be_visible()
    second.get_by_role('button', name='取り消す', exact=True).click()
    expect(second.locator('#status')).to_have_text('回収地点がありません')
    context.close()
    print('PASS — two-tab progress, all-passage routes, and stale edits do not overwrite a saved route', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('url')
    parser.add_argument('--edge', action='store_true', help='Use installed Microsoft Edge instead of bundled Chromium.')
    args = parser.parse_args()
    with sync_playwright() as p:
        chromium = p.chromium.launch(**({'channel': 'msedge'} if args.edge else {}))
        edit_and_check(chromium, args.url, {'viewport': {'width': 1240, 'height': 900}}, 'Desktop Chromium')
        edit_and_check(chromium, args.url, p.devices['Pixel 7'], 'Android Chromium profile')
        failure_and_migration_checks(chromium, args.url)
        tab_checks(chromium, args.url)
        chromium.close()
        webkit = p.webkit.launch()
        edit_and_check(webkit, args.url, p.devices['iPhone 13'], 'iPhone WebKit profile')
        webkit.close()
