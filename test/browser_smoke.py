"""Optional end-to-end checks. Run with Python Playwright and Chromium installed."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from contextlib import contextmanager

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SERVER = """
import {createServer} from './src/serve.mjs';
const server=createServer(process.argv[1]);
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
process.stdin.resume();
process.stdin.on('end',()=>{ server.close(); server.closeAllConnections(); });
"""


@contextmanager
def viewer(browser, folder):
    with subprocess.Popen(
        ['node', '--input-type=module', '-e', SERVER, str(folder)],
        cwd=ROOT, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True,
        creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0),
    ) as server:
        page = browser.new_page(viewport={'width': 1580, 'height': 1020})
        page.set_default_timeout(6500)
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        try:
            origin = server.stdout.readline().strip()
            page.goto(origin + '/index.html')
            button(page, 'Prototype').wait_for()
            yield page
            assert not errors, errors
        finally:
            page.close()
            server.stdin.close()


def button(page, name):
    return page.get_by_role('button', name=name, exact=True)


def canvas_settings(page):
    page.get_by_role('button',name=__import__('re').compile('^Canvas: ')).click()
    active=page.get_by_role('menuitemradio',checked=True)
    active.locator('..').get_by_role('menuitem',name=__import__('re').compile('^Canvas actions: ')).click()
    page.get_by_role('menuitem',name='Canvas settings',exact=True).click()


def choose(page, name, value):
    if name == 'Playback scope':
        if not button(page, 'Journeys').is_visible():
            button(page, 'Open Explorer').click()
        button(page, 'Journeys').click()
        button(page, value).click()
        expect(button(page, value)).to_have_attribute('aria-pressed','true')
        button(page, 'Screens').click()
        return
    page.get_by_role('combobox', name=name, exact=True).click()
    page.get_by_role('option', name=value, exact=True).click()


def click_preview(page, frame, target, position=None):
    # Playwright's translated iframe click box can omit its CSS transform scale.
    # Map the actual in-frame hit point through the rendered viewport instead.
    # This uses a real pointer click, not a forced or programmatic DOM click.
    expect(target).to_be_visible()
    expect(target).to_be_enabled()
    target.scroll_into_view_if_needed()
    previous = None
    stable = 0
    for _ in range(60):
        point = target.evaluate(
            """(el, position) => {
              const r=el.getBoundingClientRect();
              const x=r.x+(position?.x??r.width/2), y=r.y+(position?.y??r.height/2);
              return {x,y,width:innerWidth,height:innerHeight,hit:el.contains(document.elementFromPoint(x,y))};
            }""",
            position,
        )
        box = frame.bounding_box()
        if box and point['hit']:
            x = box['x'] + point['x'] * box['width'] / point['width']
            y = box['y'] + point['y'] * box['height'] / point['height']
            hit = frame.evaluate('(el,point)=>document.elementFromPoint(...point)===el',[x,y])
            if hit:
                # Panel/preview measurement may settle after the iframe loads.
                current = (round(x, 2), round(y, 2), round(box['width'], 2), round(box['height'], 2))
                stable = stable+1 if current == previous else 0
                if stable >= 2:
                    page.mouse.click(x, y)
                    return
                previous = current
            else:
                stable = 0
        else:
            stable = 0
        page.wait_for_timeout(50)
    raise AssertionError('Preview control did not become a stable, unobstructed pointer hit target')



def save(page, trigger):
    with page.expect_response(lambda r: r.request.method == 'PUT' and r.url.endswith('/project')) as result:
        trigger.click()
    assert result.value.status == 200, result.value.text()


def sample(folder):
    guide = (ROOT / 'instructions/references/react.md').read_text(encoding='utf8')
    entry = 'export default function Checkout'
    body = guide.split(entry, 1)[1].split('```', 1)[0]
    (folder / 'cart.jsx').write_text('const Button="button"; ' + entry + body, encoding='utf8')
    (folder / 'declined.html').write_text(
        """<!doctype html><html><head></head><body>
        <button onclick="window.uiloomNavigate('retry')">Retry</button></body></html>""",
        encoding='utf8',
    )
    manifest = {
        'version': 1, 'name': 'Review', 'platform': 'mobile', 'product': 'mixed',
        'devices': [dict(id='phone', name='Phone', width=393, height=852)],
        'screens': [
            dict(id='cart', name='Cart', surface='app', source='cart.jsx', renderer='react',
                 devices=['phone'], actions=[dict(id='continue', name='Continue')],
                 variants=[
                     dict(id='default', name='Default', kind='default', status='implemented', fixture={'items': [1]}),
                     dict(id='empty', name='No saved items', kind='empty', status='implemented', fixture={'items': []}),
                 ]),
            dict(id='payment', name='Payment', surface='web', source='declined.html', renderer='html',
                 devices=['phone'], actions=[dict(id='retry', name='Retry')],
                 variants=[dict(id='default', name='Guest checkout', kind='default', status='implemented')]),
        ],
        'nodes': [
            dict(id='cart', screen='cart', variant='default', device='phone', x=0, y=0),
            dict(id='declined', screen='payment', variant='default', device='phone', x=680, y=0),
            dict(id='empty', screen='cart', variant='empty', device='phone', x=1360, y=0),
        ],
        'edges': [
            {'id': 'a', 'action': 'continue', 'from': 'cart', 'to': 'declined'},
            {'id': 'b', 'action': 'continue', 'from': 'cart', 'to': 'empty'},
            {'id': 'retry', 'action': 'retry', 'from': 'declined', 'to': 'cart'},
        ],
        'flows': [
            dict(id='failure', name='Declined', start='cart', edges=['a', 'retry']),
            dict(id='no-items', name='Zero items', start='cart', edges=['b']),
        ],
    }
    file = folder / 'uiloom.json'
    file.write_text(json.dumps(manifest), encoding='utf8')
    return file


def read(file):
    return json.loads(file.read_text(encoding='utf8'))


def check_review(browser, folder):
    file = sample(folder)
    with viewer(browser, folder) as page:
        expect(page.locator('.ul-project-panel')).to_be_visible()
        tree = page.locator('.ul-screen-tree')
        expect(tree).to_contain_text('Guest checkout')
        expect(page.frame_locator('[data-node-id="empty"] iframe').get_by_text('Your cart is empty.')).to_be_visible()
        button(page, 'Prototype').click()
        if not page.locator('.ul-right').is_visible():
            button(page, 'Prototype control').click()
        active = page.frame_locator('.ul-prototype-device iframe').first
        active_frame = page.locator('.ul-prototype-device iframe').first
        click_preview(page, active_frame, button(active, 'Continue'))
        button(active, 'Retry').wait_for()
        expect(page.get_by_role('combobox', name='Preview flow')).to_contain_text('Declined')
        click_preview(page, active_frame, button(active, 'Retry'))
        button(active, 'Continue').wait_for()
        button(page, 'Canvas').click()
        graph = read(file)
        graph['screens'][0]['variants'].append(dict(id='nav-open', kind='custom', status='implemented', name='Navigation open'))
        graph['nodes'].append(dict(id='menu', screen='cart', variant='nav-open', device='phone', x=2000, y=0))
        graph['edges'].append({'id': 'cross', 'from': 'menu', 'action': 'continue', 'to': 'declined'})
        file.write_text(json.dumps(graph), encoding='utf8')
        expect(tree).to_contain_text('Navigation open')
        button(page, 'Search screens').click()
        search = page.get_by_role('textbox', name='Search screens')
        before_search=file.read_bytes()
        for query in ['custom', 'nav-open']:
            search.fill(query)
            expect(tree).to_contain_text('Navigation open')
            expect(page.locator('[data-node-id="menu"]')).to_have_class(__import__('re').compile('ul-search-match'))
        search.fill('empty')
        expect(tree).to_contain_text('No saved items')
        search.fill('')
        expect(page.locator('.ul-node.ul-search-muted')).to_have_count(0)
        expect(page.locator('.ul-node.ul-search-match')).to_have_count(0)
        assert file.read_bytes()==before_search
        button(page,'Organize screen previews').click()
        save(page,page.get_by_role('menuitem',name='Organize by Screen'))
        assert len(read(file)['screens'][0]['states']) == 3
        button(page, 'Flows').first.click()
        expect(button(page, 'Show arrows')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('[data-edge-id="cross"]')).to_have_count(0)
        choose(page, 'Playback scope', 'Explore board')
        expect(page.locator('[data-edge-id="cross"]')).to_have_count(1)
        canvas_settings(page)
        graph['name'] = 'External edit'
        file.write_text(json.dumps(graph), encoding='utf8')
        page.locator('summary').filter(has_text='Foldable').click()
        page.get_by_role('group',name='Foldable',exact=True).get_by_role('checkbox').first.click()
        expect(page.locator('.ul-project-conflict')).to_contain_text('Project changed on disk')
        assert read(file)['name'] == 'External edit'
        with page.expect_download() as draft:
            button(page, 'Download edits').click()
        assert read(draft.value.path())['name'] == 'Review'


def check_flows(browser, folder):
    file = sample(folder)
    before = read(file)
    with viewer(browser, folder) as page:
        button(page, 'Flows').first.click()
        expect(page.locator('.ul-right')).to_be_visible()
        expect(button(page, 'Edit Continue to Cart · No saved items · Phone')).to_have_count(0)
        choose(page, 'Playback scope', 'Explore board')
        button(page, 'Edit Continue to Cart · No saved items · Phone').click()
        button(page, 'Save connection').click()
        expect(button(page, 'Undo')).to_be_disabled()
        assert read(file)['edges'] == before['edges']
        button(page, 'Remove preview').click()
        dialog = page.get_by_role('dialog')
        expect(button(dialog, 'Remove preview')).to_be_disabled()
        choose(page, 'New start for Declined', 'Payment')
        choose(page, 'New start for Zero items', 'Remove this flow')
        save(page, button(dialog, 'Remove preview and 1 flow'))
        assert read(file)['flows'] == [dict(id='failure', name='Declined', start='declined', edges=[])]
        save(page, button(page, 'Undo'))
        assert read(file)['flows'] == before['flows']


def check_arrow_details(browser, folder):
    file = sample(folder)
    before = read(file)
    with viewer(browser, folder) as page:
        button(page, 'Flows').first.click()
        arrow = page.locator('[data-edge-id="a"]')
        expect(arrow).to_have_attribute('marker-start', 'url(#ul-arrow-1)')
        expect(arrow).to_have_attribute('marker-end', 'url(#ul-arrow-1)')
        button(page, 'Inspect ↔ Continue / Retry').focus()
        page.keyboard.press('Enter')
        expect(button(page,'Edit action')).to_have_count(0)
        button(page, '← Retry').click()
        expect(page.locator('[data-edge-id="retry"]')).to_have_count(1)
        save(page, button(page, 'Remove connection'))
        changed = read(file)
        assert changed['edges'] == before['edges'][:2]
        assert changed['flows'][0]['edges'] == ['a']
        save(page, button(page, 'Undo'))
        assert read(file)['edges'] == before['edges']


def check_flow_playback(browser, folder):
    file = sample(folder)
    before = file.read_bytes()
    with viewer(browser, folder) as page:
        button(page, 'Flows').first.click()
        expect(page.locator('[data-edge-id="a"]')).to_have_attribute('data-actions', '2')
        choose(page, 'Playback scope', 'Explore board')
        button(page, 'Collapse states').click()
        expect(page.locator('article[data-node-id]')).to_have_count(2)
        expect(page.locator('[data-edge-id="b"]')).to_have_count(0)
        button(page, 'Expand states').click()
        expect(page.locator('article[data-node-id]')).to_have_count(3)
        choose(page, 'Visible arrows', 'Hide arrows')
        expect(page.locator('[data-edge-id]')).to_have_count(0)
        world = page.locator('.ul-world')
        camera = world.evaluate('el=>el.style.transform')
        button(page, 'Play').click()
        live = page.frame_locator('.ul-live iframe').last
        click_preview(page, page.locator('.ul-live iframe').last, button(live, 'Continue'))
        dialog = page.get_by_role('dialog', name='Choose a destination')
        expect(dialog).to_be_visible()
        dialog.get_by_role('button', name='Payment · Declined').click()
        expect(button(live, 'Retry')).to_be_visible()
        button(page, 'Previous visit').click()
        expect(button(live, 'Continue')).to_be_visible()
        button(page, 'Next visit').click()
        expect(button(live, 'Retry')).to_be_visible()
        button(page, 'Prototype').click()
        prototype = page.frame_locator('.ul-prototype-device iframe').first
        expect(button(prototype, 'Continue')).to_be_visible()
        expect(button(page, 'Continue in Flows')).to_have_count(0)
        button(page, 'Flows').first.click()
        expect(page.locator('.ul-live')).to_have_count(0)
        expect(button(page, 'Play')).to_be_visible()
        button(page, 'Play').click()
        expect(button(live, 'Continue')).to_be_visible()
        button(page, 'Restart run').click()
        expect(button(page, 'Previous visit')).to_be_disabled()
        button(page, 'Stop').click()
        expect(button(page, 'Play')).to_be_visible()
        expect(page.locator('[data-edge-id]')).to_have_count(0)
        page.wait_for_function("s=>document.querySelector('.ul-world').style.transform===s", arg=camera)
        assert file.read_bytes() == before


def check_flow_guards(browser, folder):
    file = sample(folder)
    before = file.read_bytes()
    (folder / 'declined.html').write_text('<input aria-label="Draft">', encoding='utf8')
    with viewer(browser, folder) as page:
        button(page, 'Flows').first.click()
        picker = page.get_by_role('combobox', name='Visible arrows')
        picker.click()
        measure = page.locator('iframe.ul-measure-frame').first.content_frame
        measure.get_by_label('Draft').evaluate('input=>input.focus()')
        expect(picker).to_be_focused()
        expect(picker).to_have_attribute('aria-expanded', 'true')
        page.keyboard.press('Escape')
        choose(page, 'Visible arrows', 'Hide arrows')
        button(page, 'Edit Continue to Payment · Phone').click()
        page.locator('.ul-tree-variant').filter(has_text='No saved items').first.click()
        expect(page.locator('[data-edge-id]')).to_have_count(0)
        expect(button(page, 'Redirect action')).to_be_visible()
        expect(page.locator('.ul-right')).to_contain_text('Current · Payment')
        button(page, 'Cancel').click()
        button(page, 'Collapse states').click()
        expect(page.locator('article[aria-current=true]')).to_have_attribute('data-node-id', 'empty')
        page.locator('.ul-group-actions button').first.click()
        expect(page.locator('.ul-comparison')).to_have_count(2)
        page.keyboard.press('Escape')
        button(page, 'Play from here').click()
        expect(page.locator('.ul-live')).to_have_count(0)
        button(page, 'Preview state').click()
        expect(page.locator('.ul-prototype-device')).to_be_visible()
        button(page, 'Flows').first.click()
        expect(page.locator('.ul-live')).to_have_count(0)
        choose(page, 'Playback scope', 'Declined')
        page.locator('.ul-left [data-preview-id="declined"]').first.click()
        expect(page.locator('article[aria-current=true]')).to_have_attribute('data-node-id', 'declined')
        button(page, 'Play from here').click()
        field = page.frame_locator('.ul-live iframe').first.get_by_label('Draft')
        field.fill('unsaved')
        button(page, 'Prototype').click()
        expect(button(page.frame_locator('.ul-prototype-device iframe').first,'Continue')).to_be_visible()
        button(page, 'Flows').first.click()
        expect(page.locator('.ul-live')).to_have_count(0)
        button(page, 'Play').click()
        expect(page.locator('.ul-live')).to_have_attribute('data-node-id', 'cart')
        button(page, 'Stop').click()
        assert file.read_bytes() == before


def check_shared_path(browser, folder):
    file = sample(folder)
    graph = read(file)
    graph['flows'][1]['edges'] = ['a']
    graph['edges'].pop(1)
    graph['edges'][0]['waypoint'] = dict(x=550, y=400)
    file.write_text(json.dumps(graph), encoding='utf8')
    with viewer(browser, folder) as page:
        button(page, 'Flows').first.click()
        page.locator('.ul-right .ul-connection-item button').first.click()
        button(page, 'Reset path').click()
        expect(page.get_by_role('dialog', name='Change shared path?')).to_be_visible()
        button(page, 'Cancel').click()
        assert read(file) == graph
        button(page, 'Reset path').click()
        save(page, button(page, 'Change path'))
        changed = read(file)
        assert changed['edges'][0]['waypoint'] == dict(x=550, y=400)
        assert 'waypoint' not in changed['edges'][-1]
        assert changed['flows'][1]['edges'] == ['a']
        save(page, button(page, 'Undo'))
        assert read(file)['edges'] == graph['edges']


def check_shared_connection(browser, folder):
    file = sample(folder)
    graph = read(file)
    graph['flows'][1]['edges'] = ['a']
    graph['edges'].pop(1)
    file.write_text(json.dumps(graph), encoding='utf8')
    with viewer(browser, folder) as page:
        button(page, 'Flows').first.click()
        expect(page.locator('.ul-right')).to_be_visible()
        choose(page, 'Playback scope', 'Explore board')
        button(page, 'Remove Continue to Payment · Phone').click()
        choose(page, 'Apply changes to', 'Zero items')
        save(page, button(page, 'Disconnect flow'))
        changed = read(file)
        assert changed['edges'] == graph['edges']
        assert [flow['edges'] for flow in changed['flows']] == [['a', 'retry'], []]


def check_fieldnotes(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    with viewer(browser, folder / 'fieldnotes/unified') as page:
        button(page, 'Flows').first.click()
        page.get_by_role('button', name=__import__('re').compile('Zoom to Selection')).click()
        group = page.locator('[data-node-id="phone-app-home-default"] .ul-group-toggle')
        expect(group).to_have_attribute('aria-expanded', 'true')
        group.click()
        expect(group).to_have_attribute('aria-expanded', 'false')
        group.click()
        expect(group).to_have_attribute('aria-expanded', 'true')
        button(page, 'Play').click()
        live = '.ul-node.ul-live'
        page.wait_for_timeout(1800)  # Deliberately outlast the inactive loading fixture's 1.2s timer.
        live_frame = page.locator(live+' iframe').last
        click_preview(page, live_frame, button(page.frame_locator(live+' iframe').last, 'Refresh activity'))
        page.locator(live+'[data-node-id="phone-app-home-loading"]').wait_for()
        page.locator(live+'[data-node-id="phone-app-home-success"]').wait_for()
        preview = page.frame_locator(live+' iframe').last
        click_preview(page, live_frame, button(preview, 'Account').first)
        click_preview(page, live_frame, button(preview, 'Reset preferences'))
        page.locator(live+'[data-node-id="phone-app-account-confirm-reset"]').wait_for()
        click_preview(page, live_frame, button(preview, 'Cancel'))
        page.locator(live+'[data-node-id="phone-app-account-default"]').wait_for()
        click_preview(page, live_frame, button(preview, 'Done'))
        page.locator(live+'[data-node-id="phone-app-home-default"]').wait_for()
        button(page, 'Stop').click()
        button(page, 'Prototype').click()
        if not page.locator('.ul-right').is_visible():
            button(page, 'Prototype control').click()
        choose(page, 'Refresh outcome', 'Error')
        active = page.frame_locator('.ul-prototype-device iframe').first
        active_frame = page.locator('.ul-prototype-device iframe').first
        click_preview(page, active_frame, button(active, 'Refresh activity'))
        click_preview(page, active_frame, button(active, 'Retry activity'))
        expect(active.get_by_text('Activity synced')).to_be_visible()
        for result, message in [('Empty', 'No activity yet'), ('Partial', 'Partial activity'), ('Blocked', 'Activity restricted')]:
            if result == 'Blocked':
                # Retry from Partial deliberately restores success before the next refresh.
                click_preview(page, active_frame, button(active, 'Retry activity'))
                expect(active.get_by_text('Activity synced')).to_be_visible()
            choose(page, 'Refresh outcome', result)
            click_preview(page, active_frame, button(active, 'Refresh activity'))
            expect(active.get_by_text(message, exact=True)).to_be_visible()


def check_reset(page, platform, device):
    button(page, 'Canvas').click()
    choose(page, 'Device viewport', 'iPhone 16' if device=='Phone' else device)
    button(page, 'Prototype').click()
    flow = page.get_by_role('combobox', name='Preview flow', exact=True)
    expect(flow).to_have_text(f'{platform} \u00b7 '+('Free' if device=='Phone' else device))
    active = page.frame_locator('.ul-prototype-device iframe').first
    active_frame = page.locator('.ul-prototype-device iframe').first
    state = page.get_by_role('combobox', name='State', exact=True)
    reminders = active.get_by_role('switch', name='Reminders')
    quiet = active.get_by_role('switch', name='Quiet hours')
    account = active.get_by_role('button', name='Your account')
    settings = button(active, 'Back') if (platform, device) == ('App', 'Phone') else button(active, 'Settings').first
    trigger = button(active, 'Reset preferences')
    name = active.get_by_label('Display name')
    cancel = button(active, 'Cancel')
    reset = button(active, 'Reset')

    click_preview(page, active_frame, button(active, 'Settings').first)
    click_preview(page, active_frame, reminders)
    click_preview(page, active_frame, quiet)
    click_preview(page, active_frame, account)
    name.fill('Sam Lee')
    if (platform, device) == ('Website', 'Phone'):
        active.locator('.pf-site').evaluate('element => element.scrollTop = element.scrollHeight')
        choose(page, 'State', 'Confirm reset')
        overlay = active.locator('.pf-modal-overlay')
        expect(overlay).to_be_visible()
        assert overlay.evaluate('el => el.getBoundingClientRect().bottom === innerHeight')
        click_preview(page, active_frame, overlay, position={'x': 5, 'y': 300})
        expect(state).to_have_text('Default')
    click_preview(page, active_frame, trigger)
    expect(state).to_have_text('Confirm reset')
    expect(cancel).to_be_focused()
    cancel.press('Shift+Tab')
    expect(reset).to_be_focused()
    reset.press('Escape')
    expect(trigger).to_be_focused()
    click_preview(page, active_frame, trigger)
    click_preview(page, active_frame, cancel)
    expect(state).to_have_text('Default')
    click_preview(page, active_frame, settings)
    expect(reminders).not_to_be_checked()
    expect(quiet).to_be_checked()

    click_preview(page, active_frame, account)
    click_preview(page, active_frame, trigger)
    click_preview(page, active_frame, reset)
    expect(trigger).to_be_focused()
    expect(name).to_have_value('Sam Lee')
    click_preview(page, active_frame, settings)
    expect(reminders).to_be_checked()
    expect(quiet).not_to_be_checked()
    click_preview(page, active_frame, button(active, 'Back to Home'))
    button(active, 'Account').first.wait_for()


def check_fieldnotes_reset(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    with viewer(browser, folder / 'fieldnotes/unified') as page:
        for platform in ['App', 'Website']:
            if platform == 'Website':
                button(page, 'Flows').first.click()
                # Prototype returns to idle Flows, so the canvas picker is available immediately.
                expect(button(page, 'Canvas: App')).to_be_enabled()
                expect(page.locator('.ul-live')).to_have_count(0)
                button(page, 'Canvas: App').click()
                page.get_by_role('menuitemradio', name='Website').click()
            button(page, 'Prototype').click()
            if not page.locator('.ul-right').is_visible():
                button(page, 'Prototype control').click()
            for device in ['Phone']:
                check_reset(page, platform, device)
            button(page, 'Close panel').click()




def check_live_html_transition(browser, folder):
    (folder / 'sheet.html').write_text('''<!doctype html><html><head><style>
        html[data-uiloom-theme='dark']{background:#18222a;color:white}#sheet{transform:translateY(110px);transition:transform 200ms;width:240px;padding:20px;background:#ddd}
        #sheet[data-open="true"]{transform:translateY(0)}
        </style></head><body><label>Local note <input id="note"></label>
        <button id="open" onclick="uiloomNavigate('open')">Open sheet</button>
        <section id="sheet" data-open="false"><button onclick="uiloomNavigate('close')">Close sheet</button></section>
        <script>
        const sheet=document.getElementById('sheet');
        window.transitionCount=0;
        sheet.addEventListener('transitionrun',()=>window.transitionCount++);
        function apply({fixture}){sheet.dataset.open=String(!!fixture.open);}
        apply(window.__UILOOM__);
        window.uiloomApplyVariant=apply;
        </script></body></html>''', encoding='utf8')
    manifest=dict(version=1,name='Live HTML',platform='mobile',devices=[dict(id='phone',name='Phone',width=393,height=852)],
                  screens=[dict(id='home',name='Home',renderer='html',source='sheet.html',devices=['phone'],liveVariants=True,themes=['light','dark'],
                                actions=[dict(id='open',name='Open'),dict(id='close',name='Close')],
                                variants=[dict(id='default',name='Default',kind='default',status='implemented',fixture=dict(open=False)),
                                          dict(id='open',name='Sheet open',kind='custom',status='implemented',fixture=dict(open=True))])],
                  nodes=[dict(id='home',screen='home',variant='default',device='phone',x=0,y=0),
                         dict(id='sheet',screen='home',variant='open',device='phone',x=550,y=0)],
                  edges=[dict(id='open-edge',**{'from':'home','to':'sheet'},action='open'),
                         dict(id='close-edge',**{'from':'sheet','to':'home'},action='close')],
                  flows=[dict(id='sheet-flow',name='Sheet',start='home',edges=['open-edge','close-edge'])])
    (folder / 'uiloom.json').write_text(json.dumps(manifest),encoding='utf8')
    with viewer(browser,folder) as page:
        button(page,'Prototype').click()
        frame=page.locator('.ul-prototype-device iframe').first
        active=page.frame_locator('.ul-prototype-device iframe').first
        note=active.get_by_role('textbox',name='Local note')
        note.fill('keep this local value')
        click_preview(page,frame,button(active,'Open sheet'))
        expect(active.locator('#sheet')).to_have_attribute('data-open','true')
        page.wait_for_timeout(350)
        assert active.locator('body').evaluate('()=>window.transitionCount')>0
        assert active.locator('body').evaluate('()=>window.__UILOOM__.variant')=='open'
        expect(note).to_have_value('keep this local value')
        button(page,'Switch to Dark theme').click()
        expect(active.locator('html')).to_have_attribute('data-uiloom-theme','dark')
        expect(active.locator('#sheet')).to_have_attribute('data-open','true')
        expect(note).to_have_value('keep this local value')
        click_preview(page,frame,button(active,'Close sheet'))
        expect(active.locator('#sheet')).to_have_attribute('data-open','false')
        expect(note).to_have_value('keep this local value')
        assert active.locator('body').evaluate('()=>window.__UILOOM__.variant')=='default'



def check_preview_themes(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes/themes',folder / 'theme')
    (folder / 'theme' / '.project.json').write_text(json.dumps(dict(id='f2102bdf-c323-4eb8-8bf5-2d90d893dfbd',name='Theme Preview')),encoding='utf8')
    with viewer(browser,folder / 'theme') as page:
        button(page,'Workspace settings').click()
        expect(page.get_by_text('f2102bdf-c323-4eb8-8bf5-2d90d893dfbd', exact=True)).to_be_visible()
        expect(button(page,'Copy')).to_be_visible()
        page.keyboard.press('Escape')
        expect(button(page,'Switch to Dark theme')).to_contain_text('Light')
        expect(page.locator('.ul-world iframe')).to_have_count(2)
        button(page,'Switch to Dark theme').click()
        expect(button(page,'Switch to Light theme')).to_contain_text('Dark')
        for item in page.locator('.ul-world iframe').all():
            assert 'theme=dark' in item.get_attribute('src')
        button(page,'Prototype').click()
        frame=page.locator('.ul-prototype-device iframe').first
        active=page.frame_locator('.ul-prototype-device iframe').first
        expect(active.locator('html')).to_have_attribute('data-uiloom-theme','dark')
        expect(active.locator('main')).to_have_attribute('data-theme','dark')
        note=active.get_by_role('textbox',name='Your next task')
        note.fill('preserved while switching themes')
        active.locator('main').evaluate('(el)=>window.__themeTest=17')
        button(page,'Switch to Light theme').click()
        expect(active.locator('main')).to_have_attribute('data-theme','light')
        expect(active.locator('html')).to_have_attribute('data-uiloom-theme','light')
        expect(note).to_have_value('preserved while switching themes')
        assert active.locator('main').evaluate('()=>window.__themeTest')==17
        click_preview(page,frame,button(active,'View details'))
        expect(active.get_by_role('heading',name='Make it manageable')).to_be_visible()
        button(page,'Switch to Dark theme').click()
        expect(active.locator('main')).to_have_attribute('data-theme','dark')
        expect(active.get_by_role('heading',name='Make it manageable')).to_be_visible()
        expect(note).to_have_value('preserved while switching themes')
        assert active.locator('main').evaluate('()=>window.__themeTest')==17
        page.reload();expect(button(page,'Switch to Light theme')).to_contain_text('Dark')
        expect(page.frame_locator('.ul-prototype-device iframe').first.locator('html')).to_have_attribute('data-uiloom-theme','dark')

def check_html_theme_only(browser, folder):
    (folder/'index.html').write_text('<!doctype html><html><head><style>html[data-uiloom-theme="dark"]{background:#172920;color:white}</style></head><body><label>Draft <input></label></body></html>',encoding='utf8')
    manifest=dict(version=1,name='HTML theme',platform='mobile',devices=[dict(id='phone',name='Phone',width=393,height=852)],
                  screens=[dict(id='home',name='Home',renderer='html',source='index.html',themes=['light','dark'],devices=['phone'],variants=[dict(id='default',name='Default',kind='default',status='implemented')],actions=[])],
                  nodes=[dict(id='home',screen='home',variant='default',device='phone',x=0,y=0)],edges=[],flows=[])
    (folder/'uiloom.json').write_text(json.dumps(manifest),encoding='utf8')
    with viewer(browser,folder) as page:
        button(page,'Prototype').click()
        active=page.frame_locator('.ul-prototype-device iframe').first
        note=active.get_by_role('textbox',name='Draft')
        note.fill('preserve HTML input')
        button(page,'Switch to Dark theme').click()
        expect(active.locator('html')).to_have_attribute('data-uiloom-theme','dark')
        expect(note).to_have_value('preserve HTML input')
        button(page,'Canvas').click()
        button(page,'Workspace settings').click()
        page.get_by_role('tab',name='About & updates').click()
        group=page.get_by_role('group',name='Update actions')
        expect(group.get_by_role('button')).to_have_count(3)
        positions=[b.bounding_box() for b in group.get_by_role('button').all()]
        assert max(p['y'] for p in positions)-min(p['y'] for p in positions)<2,positions

def check_single_theme(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes/themes',folder / 'theme')
    manifest_path=folder / 'theme' / 'uiloom.json'
    manifest=json.loads(manifest_path.read_text(encoding='utf8'))
    for screen in manifest['screens']:
        screen['themes']=['light']
    manifest_path.write_text(json.dumps(manifest),encoding='utf8')
    with viewer(browser,folder / 'theme') as page:
        for mode in ['Canvas','Flows','Prototype']:
            button(page,mode).click()
            expect(page.get_by_role('button',name='Switch to Dark theme')).to_have_count(0)
            expect(page.get_by_role('button',name='Switch to Light theme')).to_have_count(0)
            expect(page.get_by_role('dialog')).to_have_count(0)


def check_responsive_test_presets(browser, folder):
    (folder/'index.html').write_text('<!doctype html><style>body{padding-top:env(safe-area-inset-top)}</style><label>Draft <input></label>',encoding='utf8')
    manifest=dict(version=1,name='Responsive review',platform='mobile',devices=[dict(id='phone',name='Phone',width=393,height=852)],
                  screens=[dict(id='home',name='Home',renderer='html',source='index.html',devices=['phone'],variants=[dict(id='default',name='Default',kind='default',status='implemented')],actions=[])],
                  nodes=[dict(id='home',screen='home',variant='default',device='phone',x=0,y=0)],edges=[],flows=[])
    file=folder/'uiloom.json'
    file.write_text(json.dumps(manifest),encoding='utf8')
    before=file.read_bytes()
    with viewer(browser,folder) as page:
        picker=page.get_by_role('combobox',name='Device viewport')
        assert picker.locator('.ul-select-leading-icon').count()==1
        picker.click()
        expect(page.get_by_role('option',name='iPhone 16 Pro / 17 / 17 Pro',exact=True)).to_have_count(0)
        expect(page.get_by_role('listbox').get_by_role('group',name='Phone')).to_be_visible()
        picker.press('Escape')
        button(page,'Prototype').click()
        active=page.frame_locator('.ul-prototype-device iframe').first
        note=active.get_by_role('textbox',name='Draft')
        note.fill('keep this')
        choose(page,'Test device','iPhone 16 Pro / 17 / 17 Pro')
        expect(note).to_have_value('keep this')
        assert active.locator('html').evaluate('()=>[innerWidth,innerHeight]')==[402,874]
        expect(active.locator('body')).to_have_css('padding-top','62px')
        choose(page,'Test device','Phone')
        expect(note).to_have_value('keep this')
        assert active.locator('html').evaluate('()=>[innerWidth,innerHeight]')==[393,852]
        button(page,'Canvas').click()
        assert file.read_bytes()==before
        canvas_settings(page)
        expect(page.get_by_role('button',name='Save settings')).to_have_count(0)
        page.locator('summary').filter(has_text='Foldable').click()
        option=page.get_by_role('group',name='Foldable',exact=True).get_by_role('checkbox').first
        option.click()
        expect(page.get_by_role('dialog',name='Canvas settings').get_by_role('status')).to_have_text('Saved')
        assert len(read(file)['devices'])==2 and len(read(file)['nodes'])==1
        option.click()
        expect(page.get_by_role('dialog',name='Canvas settings').get_by_role('status')).to_have_text('Saved')
        assert len(read(file)['devices'])==1
        page.get_by_role('button',name='Close',exact=True).click()
        button(page,'Workspace settings').click()
        page.get_by_role('textbox',name='Project name').fill('Updated review')
        expect(page.get_by_role('tabpanel',name='Project').get_by_role('status')).to_have_text('Saved')
        assert read(file)['name']=='Updated review'


def check_multiplex_debug(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    project=folder/'fieldnotes/unified'
    file=project/'uiloom.json'
    before=file.read_bytes()
    with viewer(browser,project) as page:
        button(page,'Prototype').click()
        debug=page.get_by_role('complementary',name='Debug',exact=True)
        if not debug.is_visible():button(page,'Open Debug').click()
        if not page.locator('.ul-right').is_visible():button(page,'Prototype control').click()
        flow=page.get_by_role('combobox',name='Preview flow')
        state=page.get_by_role('combobox',name='State',exact=True)
        plan=debug.get_by_role('combobox',name='Subscription plan')
        active=page.frame_locator('.ul-prototype-device iframe').first
        for label in ['Free','Pro','Team']:
            choose(page,'Preview flow','App · '+label)
            expect(plan).to_contain_text(label)
            expect(state).to_contain_text('Default' if label=='Free' else label+' plan')
            button(debug,'Receive notification').click()
            expect(state).to_contain_text('Notification received')
            expect(active.get_by_text('New notification',exact=True)).to_be_visible()
            button(debug,'Mark notifications read').click()
            expect(state).to_contain_text('Default' if label=='Free' else label+' plan')
            expect(flow).to_contain_text(label)
            choose(page,'Screen','App · Settings')
            choose(page,'Screen','App · Home')
            expect(plan).to_contain_text(label)
            expect(state).to_contain_text('Default' if label=='Free' else label+' plan')
        choose(page,'Subscription plan','Pro')
        expect(flow).to_contain_text('Pro')
        expect(state).to_contain_text('Pro plan')
        button(debug,'Receive notification').click()
        expect(state).to_contain_text('Notification received')
        button(active,'Open Settings').click()
        button(active,'Back to Home').click()
        expect(state).to_contain_text('Notification received')
        expect(active.get_by_text('New notification',exact=True)).to_be_visible()
        button(active,'Mark read').click()
        expect(state).to_contain_text('Pro plan')
        button(active,'Refresh activity').click()
        expect(active.get_by_text('Activity synced')).to_be_visible()
        for panel, action in [(debug,'Reset tweaks'), (page,'Reset session')]:
            button(panel,action).click()
            expect(flow).to_contain_text('Pro')
            expect(plan).to_contain_text('Pro')
            expect(active.locator('[data-ui="subscription-plan"] b')).to_have_text('Pro')
            expect(active.locator('[data-ui="notification"]')).to_have_count(0)
        button(debug,'Close Debug').click()
        expect(page.locator('.ul-right')).to_be_visible()
        button(page,'Open Debug').click()
        expect(debug).to_be_visible()

        button(page,'Canvas').first.click()
        button(page,'Canvas: App').click()
        page.get_by_role('menuitemradio',name='Website').click()
        button(page,'Prototype').click()
        choose(page,'Subscription plan','Team')
        button(debug,'Receive notification').click()
        expect(state).to_contain_text('Notification received')
        button(active,'Settings').first.click()
        button(active,'Back to Home').click()
        expect(state).to_contain_text('Notification received')
        button(debug,'Reset tweaks').click()
        expect(active.locator('[data-ui="subscription-plan"] b')).to_have_text('Team')
        button(active,'Mark read').click()
        expect(state).to_contain_text('Team plan')
        assert file.read_bytes()==before


def check_canvas_device_scope(browser, folder):
    file=sample(folder)
    base=read(file)
    base['devices'].append(dict(id='tablet-p',name='iPad',width=820,height=1180,profile='ipad-10'))
    boardA=dict(id='a',name='Phone canvas',devices=['phone'],nodes=base['nodes'],edges=base['edges'],flows=base['flows'])
    boardB=dict(id='b',name='Tablet canvas',devices=['tablet-p'],nodes=[],edges=[],flows=[])
    base.update(nodes=[],edges=[],flows=[],boards=[boardA,boardB])
    file.write_text(json.dumps(base),encoding='utf8')
    with viewer(browser,folder) as page:
        picker=page.get_by_role('combobox',name='Device viewport')
        expect(picker).to_contain_text('Phone')
        picker.click()
        expect(page.get_by_role('option',name='iPad',exact=True)).to_have_count(0)
        picker.press('Escape')
        canvas_settings(page)
        page.locator('summary').filter(has_text='Tablet').click()
        page.get_by_role('checkbox',name=__import__('re').compile('^iPad')).first.click()
        expect(page.get_by_role('dialog',name='Canvas settings').get_by_role('status')).to_have_text('Saved')
        assert read(file)['boards'][0]['devices']==['phone','tablet-p']
        assert read(file)['boards'][1]['devices']==['tablet-p']
        button(page,'Close').click()
        button(page,'Canvas: Phone canvas').click()
        page.get_by_role('menuitemradio',name='Tablet canvas').click()
        expect(picker).to_contain_text('iPad')
        picker.click()
        expect(page.get_by_role('option',name='Phone',exact=True)).to_have_count(0)
        picker.press('Escape')
        button(page,'Canvas: Tablet canvas').click()
        page.get_by_role('menuitem',name='New canvas').click()
        expect(button(page,'Create canvas')).to_be_disabled()
        choose(page,'Initial device','Desktop')
        button(page,'Create canvas').click()
        expect(picker).to_contain_text('Desktop')
        assert read(file)['boards'][-1]['devices']==['desktop']
        assert read(file)['boards'][1]['devices']==['tablet-p']


def check_device_explorer_focus(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    project=folder/'fieldnotes/unified'
    file=project/'uiloom.json'; before=file.read_bytes()
    with viewer(browser,project) as page:
        choose(page,'Device viewport','iPhone 16')
        tree=page.locator('.ul-screen-tree')
        row=tree.locator('[data-state-id="error"] .ul-tree-variant').first
        expect(row).to_have_attribute('data-preview-id','phone-app-home-error')
        expect(row.locator('xpath=../..').locator('.ul-tree-devices')).to_have_count(0)
        camera=page.locator('.ul-world').get_attribute('style')
        row.click()
        expect(page.locator('[data-node-id="phone-app-home-error"]')).to_have_attribute('aria-current','true')
        page.wait_for_timeout(350)
        assert page.locator('.ul-world').get_attribute('style')!=camera
        choose(page,'Device viewport','All viewports')
        row=tree.locator('[data-state-id="error"] .ul-tree-variant').first
        if row.get_attribute('aria-expanded')=='false':row.click()
        device=tree.locator('[data-preview-id="tablet-p-app-home-error"]')
        expect(device).to_be_visible()
        device.click()
        expect(page.locator('[data-node-id="tablet-p-app-home-error"]')).to_have_attribute('aria-current','true')
        assert file.read_bytes()==before



def check_feedback_lock(page, project, editor, save_button, edit=None):
    draft = editor.input_value()
    lock = project / '.agent-edit.json'
    lock.write_text(json.dumps({'id':'12345678-abcd-abcd-abcd-123456789abc','startedAt':'2026-12-28T12:00:00Z'}),encoding='utf-8')
    try:
        expect(editor).to_have_value(draft)
        expect(editor).not_to_be_editable()
        expect(page.get_by_text('Agent editing', exact=True)).to_be_visible()
        expect(editor).to_have_value(draft)
        assert not save_button.count() or save_button.is_disabled()
        if edit:
            edit()
    finally:
        lock.unlink()
    expect(page.get_by_text('Agent editing', exact=True)).to_have_count(0)
    if edit:
        expect(page.get_by_text('The project changed.', exact=False)).to_be_visible()
        expect(editor).not_to_be_editable()
    else:
        expect(editor).to_be_editable()
    expect(editor).to_have_value(draft)


def check_suggestion_review(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    project=folder/'fieldnotes/unified'; file=project/'uiloom.json'
    def suggestion():
        return next(v for v in read(file)['proposals'] if v['screen']=='app-account' and v['state']=='session-expired')
    def state():
        return next(v for s in read(file)['screens'] if s['id']=='app-account' for v in s['states'] if v['id']=='session-expired')
    with viewer(browser,project) as page:
        row=page.locator('.ul-screen-tree [data-screen-id="app-account"] .ul-tree-screen')
        if row.get_attribute('aria-expanded')=='false':row.click()
        info=page.locator('.ul-screen-tree [data-screen-id="app-account"] [data-state-id="session-expired"] .ul-suggestion-info')
        expect(info).to_be_visible()
        info.click()
        dialog=page.get_by_role('dialog',name='Proposal review')
        expect(dialog).to_contain_text('Account sessions may expire')
        expect(dialog.get_by_role('heading',name='Proposal',exact=True)).to_be_visible()
        comment=dialog.get_by_role('textbox',name='Your comment')
        assert comment.evaluate('e=>getComputedStyle(e).resize')=='none'
        comment.fill('word '*101)
        expect(dialog.get_by_text('101 / 100 words')).to_be_visible()
        expect(dialog.get_by_role('button',name='Approve',exact=True)).to_be_disabled()
        comment.fill('Preserve the draft when signing in.')
        page.keyboard.press('Escape')
        info.click()
        expect(comment).to_have_value('Preserve the draft when signing in.')
        expect(dialog.get_by_text('6 / 100 words')).to_be_visible()
        check_feedback_lock(page, project, comment, button(dialog,'Approve'))
        dialog.get_by_role('button',name='Approve',exact=True).click()
        expect(dialog.get_by_role('status')).to_contain_text('Awaiting implementation')
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        dialog.get_by_role('button',name='Copy instruction').click()
        expect(dialog.get_by_role('button',name='Copied')).to_be_visible()
        prompt=page.evaluate('navigator.clipboard.readText()')
        assert 'Review only' in prompt and 'feedback proposal' in prompt and 'app-account session-expired' in prompt and 'site-account' not in prompt
        page.wait_for_timeout(500)
        assert suggestion()['decision']=='approved'
        assert suggestion()['note']=='Preserve the draft when signing in.'
        assert state()['status']=='unhandled'
        dialog.get_by_role('button',name='Change decision').click()
        dialog.get_by_role('button',name='Reject',exact=True).click()
        expect(dialog.get_by_role('status')).to_have_text('Rejected')
        page.wait_for_timeout(500)
        assert suggestion()['decision']=='rejected'
        assert state()['status']=='unhandled'
        page.reload()
        row=page.locator('.ul-screen-tree [data-screen-id="app-account"] .ul-tree-screen')
        if row.get_attribute('aria-expanded')=='false':row.click()
        info.click()
        expect(page.get_by_role('dialog',name='Proposal review').get_by_role('status')).to_have_text('Rejected')
        expect(comment).to_have_value('Preserve the draft when signing in.')
        comment.fill('Still typing when another editor changes the scope.')
        def replace_scope():
            changed = read(file)
            record = next(p for p in changed['proposals'] if p['screen']=='app-account')
            record['proposal'] = 'Ask for sign-in without clearing drafts.'
            file.write_text(json.dumps(changed), encoding='utf8')
        check_feedback_lock(page, project, comment, button(dialog, 'Save comment'), replace_scope)
        expect(button(dialog, 'Save comment')).to_be_disabled()
        page.keyboard.press('Escape')
        if row.get_attribute('aria-expanded')=='false':row.click()
        expect(row.locator('..')).not_to_contain_text('Rejected')
        info.click()
        expect(dialog).to_contain_text('Ask for sign-in without clearing drafts.')
        expect(button(dialog, 'Approve')).to_be_disabled()
        button(dialog, 'Keep saved comment').click()
        expect(button(dialog, 'Approve')).to_be_enabled()



def check_design_note_handoff(browser,folder):
    shutil.copytree(ROOT / 'examples/fieldnotes',folder/'fieldnotes')
    project=folder/'fieldnotes/unified'; file=project/'uiloom.json'
    with viewer(browser,project) as page:
        choose(page,'Device viewport','iPhone 16')
        tree=page.locator('.ul-screen-tree')
        target=tree.locator('[data-preview-id="phone-app-home-default"]').first
        target.click()
        page.wait_for_timeout(400)
        button(page,'Inspect element & add design note').click()
        node=page.locator('[data-node-id="phone-app-home-default"]')
        node.locator('.ul-note-target').click()
        dialog=page.get_by_role('dialog',name='Add design note')
        dialog.get_by_role('textbox',name='Design note').fill('Clarify the welcome heading.')
        check_feedback_lock(page, project, dialog.get_by_role('textbox',name='Design note'), button(dialog,'Save note'))
        dialog.get_by_role('button',name='Save note').click()
        dialog=page.get_by_role('dialog',name='Edit design note')
        expect(dialog.get_by_role('status')).to_have_text('Open')
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        dialog.get_by_role('button',name='Copy instruction').click()
        expect(dialog.get_by_role('button',name='Copied')).to_be_visible()
        prompt=page.evaluate('navigator.clipboard.readText()')
        current=read(file)['boards'][0]['annotations'][-1]
        assert 'Review only' in prompt and 'feedback show' in prompt and 'canvas-app '+current['id'] in prompt
        dialog.get_by_label('Agent action').select_option('apply')
        dialog.get_by_role('button',name='Copy instruction').click()
        expect(dialog.get_by_role('button',name='Copied')).to_be_visible()
        assert 'Apply only' in page.evaluate('navigator.clipboard.readText()')
        dialog.get_by_role('button',name='Mark resolved').click()
        expect(dialog.get_by_role('status')).to_have_text('Resolved')
        assert any(n['status']=='resolved' for n in read(file)['boards'][0]['annotations'])
        dialog.get_by_role('button',name='Reopen note').click()
        expect(dialog.get_by_role('status')).to_have_text('Open')
        assert any(n['status']=='open' for n in read(file)['boards'][0]['annotations'])



def check_element_feedback(browser,folder):
    project=folder/'.uiloom'
    def command(*args):
        return subprocess.check_output(['node',str(ROOT/'src/cli.mjs'),*args],cwd=folder,env={**os.environ,'UILOOM_HOME':str(folder/'registry')},encoding='utf8').strip()
    command('init','Note audit')
    file=project/'uiloom.json'
    def change(top):
        (project/'account.html').write_text(f"""<!DOCTYPE html><html><head><style>body{{margin:0}} button{{position:absolute;top:{top}px;left:40px;width:210px;height:74px}}.icon{{display:inline-block;vertical-align:middle}}</style></head><body><main data-component="SettingsPanel"><button id="save" data-ui="save-settings"><svg class="icon" height="40" width="40"><rect width="40" height="40" fill="cyan"/></svg> Save settings</button></main></body></html>""", encoding='utf8')
    change(220)
    sampledoc=dict(version=1,name='Note audit',platform='mobile',devices=[dict(id='phone',name='Phone',width=393,height=852)],screens=[dict(id='account',name='Account',source='account.html',renderer='html',devices=['phone'],states=[dict(id='default',name='Default',kind='default',status='implemented')])],nodes=[dict(id='account-phone',screen='account',state='default',device='phone',x=0,y=0)],edges=[],flows=[])
    file.write_text(json.dumps(sampledoc),encoding='utf8')
    with viewer(browser,project) as p:
        node=p.locator('article[data-node-id="account-phone"]')
        art=node.frame_locator('.ul-node-viewport iframe').last
        button(p,'Inspect element & add design note').click()
        art.locator('#save').wait_for()
        p.wait_for_timeout(400)
        def point(x,y):
            r=node.locator('.ul-note-target').bounding_box()
            p.mouse.click(r['x']+x*r['width']/393,r['y']+y*r['height']/852)
        icon=art.locator('svg').evaluate('e=>e.getBoundingClientRect().x+5')
        point(icon,257)
        dialog=p.locator('.ul-annotation-popover')
        expect(dialog.get_by_label('Note target')).to_have_value('#save')
        expect(dialog.get_by_label('Note target')).to_contain_text('rect')
        expect(dialog.get_by_label('Design note',exact=True)).to_be_focused()
        p.keyboard.type('Move this button')
        expect(dialog.get_by_label('Design note',exact=True)).to_have_value('Move this button')
        point(300,740)
        expect(dialog.get_by_label('Design note',exact=True)).to_have_value('')
        p.keyboard.press('Escape')
        button(p,'Flows').click()
        button(p,'Canvas').click()
        button(p,'Feedback').click()
        search=p.get_by_label('Search feedback')
        search.fill('no matches here')
        expect(p.get_by_text('Resume draft',exact=True)).to_have_count(0)
        search.fill('Move this')
        expect(p.get_by_text('No matching feedback',exact=True)).to_have_count(0)
        p.get_by_text('Resume draft',exact=True).click()
        expect(dialog.get_by_label('Design note',exact=True)).to_have_value('Move this button')
        dialog.get_by_label('Note scope').select_option('component')
        save(p,button(dialog,'Save note'))
        button(p,'Close design note').click()
        pin=node.locator('.ul-annotation-pin')
        before=read(file)['annotations'][0]
        assert before['scope']=='component' and before['element']['component']=='SettingsPanel'
        change(548)
        p.reload()
        art.locator('#save').wait_for()
        p.wait_for_function("""()=>parseFloat(document.querySelector('.ul-annotation-pin')?.style.top)>65""")
        assert read(file)['annotations'][0]==before
        pin.click()
        expect(dialog).not_to_contain_text('Check target')
        dialog.get_by_label('Reply',exact=True).fill('Keep the icon')
        p.keyboard.press('Escape')
        pin.click()
        expect(dialog.get_by_label('Reply',exact=True)).to_have_value('Keep the icon')
        save(p,button(dialog,'Post reply'))
        button(p,'Close design note').click()
        selected=json.loads(command('review','--notes'))[0]
        assert selected['thread'][0]['author']=='user'
        args=[selected[k] for k in ['workspace','canvas','id','revision']]
        pin.click()
        command('feedback','reply',*args,'verified','Checked the phone layout.')
        expect(dialog).to_contain_text('Checked the phone layout.')
        button(dialog,'Edit note').click()
        dialog.get_by_label('Design note',exact=True).fill('Update the button position')
        save(p,button(dialog,'Save note'))
        assert read(file)['annotations'][0]['thread'][-1]['text']=='Move this button'
        button(p,'Feedback').click()
        p.get_by_text('Note · Awaiting agent',exact=True).click()
        expect(dialog).to_contain_text('Checked the phone layout.')
        button(p,'Close design note').click()
        html=project/'account.html'
        html.write_text(html.read_text().replace('id="save"','id="new-save"'),encoding='utf8')
        p.reload()
        art.locator('#new-save').wait_for()
        pin.click()
        expect(dialog).to_contain_text('Check target')
        button(dialog,'Reattach').click()
        # A reloading frame can lose a reply. Silence must never turn an
        # element note into a free point, even when the retry also fails.
        p.evaluate("""()=>{
            window.dropHits=Infinity;
            window.addEventListener('message',e=>{
                if(e.data?.type==='uiloom:element-inspected'&&window.dropHits>0){
                    window.dropHits--;
                    e.stopImmediatePropagation();
                }
            },true);
        }""")
        original=read(file)['annotations'][0]
        point(160,585)
        expect(p.get_by_text('Couldn’t inspect the preview. Select the target again.')).to_be_visible()
        expect(dialog).to_have_count(0)
        assert read(file)['annotations'][0]==original
        # Drop just the click response this time, leaving hover independent.
        p.evaluate("""()=>window.addEventListener('click',()=>{window.dropHits=1},{capture:true,once:true})""")
        point(160,585)
        expect(dialog.get_by_label('Note target')).to_have_value('#new-save')
        save(p,button(dialog,'Save note'))
        after=read(file)['annotations'][0]
        assert after['element']['selector']=='#new-save' and after['previousTargets'][0]['element']==before['element']
        assert after['thread'][-1]['kind']=='reattach'
        button(dialog,'Close design note').click()
        p.get_by_role('button',name='Inspect Save settings',exact=True).click()
        button(p,'Add note to element').press('Enter')
        expect(p.get_by_role('dialog',name='Add design note')).to_be_visible()
        expect(dialog.get_by_label('Design note',exact=True)).to_be_focused()
        p.keyboard.type('mhr')
        expect(dialog.get_by_label('Design note',exact=True)).to_have_value('mhr')


def check_concurrent_feedback(browser,folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    project=folder/'fieldnotes/unified'
    file=project/'uiloom.json'
    with viewer(browser,project) as page:
        button(page,'Prototype').wait_for()
        def cli(*args):
            return subprocess.check_output(['node',str(ROOT/'src/cli.mjs'),*args,'--project','.'],cwd=project,env={**os.environ,'UILOOM_HOME':str(folder/'registry')},encoding='utf8')
        button(page,'Feedback').click()
        page.locator('.ul-feedback-row button').first.click()
        dialog=page.locator('.ul-annotation-popover')
        reply=dialog.get_by_label('Reply',exact=True)
        reply.fill('On this phone only.')
        current=json.loads(cli('review','--notes'))[0]
        session=json.loads(cli('edit','begin','--workspace',current['workspace']))['id']
        try:
            expect(reply).not_to_be_editable()
            args=[current[k] for k in ['workspace','canvas','id','revision']]
            check=json.loads(cli('feedback','show',*args))
            assert current['revision']==check['revision']
            cli('feedback','reply',*args,'question','Which phone size?', '--session',session)
        finally:
            cli('edit','end',session)
        expect(dialog).to_contain_text('The project changed.')
        expect(reply).to_have_value('On this phone only.')
        expect(reply).not_to_be_editable()
        button(page,'Close design note').click()
        page.wait_for_timeout(1200)
        button(page,'Feedback').click()
        page.get_by_text('Resume draft',exact=True).click()
        expect(dialog).to_contain_text('Which phone size?')
        expect(reply).to_have_value('On this phone only.')
        save(page,button(dialog,'Post reply'))
        assert [e['text'] for e in read(file)['boards'][0]['annotations'][0]['thread']][-2:]==['Which phone size?', 'On this phone only.']


def check_feedback_panel(browser,folder):
    shutil.copytree(ROOT / 'examples/fieldnotes',folder/'fieldnotes')
    project=folder/'fieldnotes/unified'
    with viewer(browser,project) as page:
        page.context.grant_permissions(['clipboard-read','clipboard-write'])
        button(page,'Canvas: App').click()
        page.get_by_role('menuitemradio',name='Website').click()
        button(page,'Feedback').click()
        panel=page.locator('.ul-feedback')
        # An undecided proposal immediately invalidates Apply without dropping items.
        checks=panel.locator('.ul-feedback-row input')
        checks.first.check()
        panel.get_by_label('Agent action').select_option('apply')
        checks.nth(2).check()
        expect(panel.get_by_label('Agent action')).to_have_value('review')
        expect(panel).to_contain_text('Decide on this proposal first')
        expect(button(panel,'Copy instruction')).to_be_enabled()
        checks.nth(2).uncheck()
        expect(panel.get_by_label('Agent action')).to_have_value('review')
        button(panel,'Notes').click()
        expect(panel.locator('.ul-feedback-row')).to_have_count(2)
        panel.get_by_label('Select all shown (2)').check()
        panel.get_by_label('Agent action').select_option('apply')
        button(panel,'Copy instruction').click()
        expect(button(panel,'Copied')).to_be_visible()
        prompt=page.evaluate('navigator.clipboard.readText()')
        assert prompt.count('uiloom feedback show')==2 and 'keep-name' in prompt and 'focus-unit' in prompt and 'confirm-reset' not in prompt
        panel.get_by_label('Search feedback').fill('expires')
        expect(panel.locator('.ul-feedback-row')).to_have_count(1)
        panel.locator('.ul-feedback-row button').click()
        expect(button(page,'Canvas: App')).to_be_visible()
        dialog=page.get_by_role('dialog',name='Edit design note')
        expect(dialog).to_contain_text('app-account.jsx')
        button(page,'Switch to Dark theme').click()
        expect(dialog).not_to_be_visible()
        expect(page.locator('.ul-annotation-pin')).to_have_count(0)
        button(page,'Feedback').click()
        panel.get_by_label('Search feedback').fill('expires')
        panel.locator('.ul-feedback-row button').click()
        expect(button(page,'Switch to Dark theme')).to_be_visible()
        expect(dialog).to_be_visible()
        button(dialog,'Proposal · App · Account / Session expired').click()
        expect(page.get_by_role('dialog',name='Proposal review')).to_contain_text('Account sessions may expire')
        page.keyboard.press('Escape')
        button(page,'Feedback').click()
        expect(panel.get_by_label('Search feedback')).to_have_value('expires')
        panel.get_by_label('Search feedback').fill('')
        panel.get_by_label('Feedback status').select_option('resolved')
        panel.locator('.ul-feedback-row button').click()
        expect(dialog).to_contain_text('Confirmed. This works for me.')
        button(dialog,'Close design note').click()
        button(page,'Canvas: App').click(button='right')
        page.get_by_role('menuitem',name='Duplicate canvas').click()
        duplicate=page.get_by_role('dialog',name='Duplicate canvas')
        expect(duplicate.get_by_label('Include design notes and threads')).not_to_be_checked()
        save(page,button(duplicate,'Duplicate canvas'))
        boards=read(project/'uiloom.json')['boards']
        assert len(boards)==3 and len(boards[0]['annotations'])==3 and not boards[-1].get('annotations')


def check_fieldnotes_layout(browser,folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    with viewer(browser, folder / 'fieldnotes/unified') as page:
        # The probes finish independently. The first card can be ready while
        # other cards still show the smaller heights from the manifest.
        page.evaluate("""() => {
            const heights = new WeakMap();
            window.addEventListener('message', e => {
                if (e.data?.type === 'uiloom:document-size' && e.source)
                    heights.set(e.source, e.data.height);
            });
            window.previewsMeasured = () => {
                const probes = [...document.querySelectorAll('.ul-measure-frame')];
                return probes.length > 0 && probes.every(frame =>
                    Math.abs(frame.parentElement.offsetHeight - heights.get(frame.contentWindow)) < 2);
            };
        }""")
        button(page,'Canvas: App').click()
        page.get_by_role('menuitemradio',name='Website').click()
        # A large board opens at its first placement. Fit explicitly for the overlap check.
        button(page, 'Fit to Canvas (F)').click()
        for mode in ['Canvas', 'Flows']:
            button(page, mode).first.click()
            cards = page.locator('article[data-node-id]')
            expect(cards).to_have_count(26)
            page.wait_for_function("() => window.previewsMeasured()")
            if mode == 'Flows':
                # Flows retains the same artboard dimensions as Canvas.
                assert cards.evaluate_all("""els => els.every(el => {
                    const viewport = el.querySelector('.ul-node-viewport');
                    return el.offsetHeight - viewport.offsetTop - viewport.offsetHeight === 0;
                })""")
            overlaps = cards.evaluate_all("""els => {
                const overlaps = [];
                for (const [i, a] of els.entries()) for (const b of els.slice(i+1)) {
                    const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
                    if (x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom)
                        overlaps.push([a.dataset.nodeId, b.dataset.nodeId]);
                }
                return overlaps;
            }""")
            assert not overlaps, overlaps


def check_agent_edit_lock(browser,folder):
    shutil.copytree(ROOT / 'examples/fieldnotes',folder/'fieldnotes')
    project=folder/'fieldnotes/unified'; file=project/'uiloom.json'; before=file.read_bytes()
    lock=project/'.agent-edit.json'
    with viewer(browser,project) as page:
        organize=button(page,'Organize screen previews')
        expect(organize).to_be_enabled()
        lock.write_text(json.dumps({'id':'12345678-abcd-abcd-abcd-123456789abc','startedAt':'2026-12-28T12:00:00Z'}),encoding='utf-8')
        expect(page.get_by_text('Agent editing',exact=True)).to_be_visible()
        expect(organize).to_have_count(0)
        expect(page.locator('.ul-docks')).to_be_hidden()
        expect(page.locator('.ul-docks')).to_have_attribute('inert','')
        expect(page.locator('.ul-agent-edit-banner')).to_be_visible()
        assert page.locator('.ul-agent-edit-banner').evaluate("el=>Math.abs(el.getBoundingClientRect().x+el.getBoundingClientRect().width/2-innerWidth/2)<2")
        expect(page.locator('.ul-top')).to_have_attribute('inert','')
        expect(page.locator('.ul-left')).to_be_visible()
        expect(page.locator('.ul-world')).to_have_attribute('inert','')
        for label in ['Switch to Dark theme','Workspace settings','Prototype']:
            control=button(page,label)
            assert control.evaluate("el=>el.disabled||!!el.closest('[inert]')")
            control.evaluate("el=>el.click()")
        expect(button(page,'Switch to Dark theme')).to_have_count(1)
        expect(page.locator('.ul-world article').first).to_be_visible()
        world=page.locator('.ul-world')
        transform=world.evaluate("el=>el.style.transform")
        page.mouse.move(700,450)
        page.mouse.down()
        page.mouse.move(760,500,steps=5)
        page.mouse.up()
        assert world.evaluate("el=>el.style.transform")!=transform
        transform=world.evaluate("el=>el.style.transform")
        page.mouse.wheel(0,100)
        page.wait_for_timeout(200)
        assert world.evaluate("el=>el.style.transform")!=transform
        candidates=page.locator('.ul-screen-tree button[data-preview-id]:not([aria-pressed=true])')
        preview_id=candidates.first.get_attribute('data-preview-id')
        candidate=page.locator('.ul-screen-tree button[data-preview-id='+json.dumps(preview_id)+']')
        candidate.click()
        expect(candidate).to_have_attribute('aria-pressed','true')
        page.wait_for_timeout(400)
        transform=world.evaluate("el=>el.style.transform")
        progress=project/'.agent-edit-progress-12345678-abcd-abcd-abcd-123456789abc.json'
        progress.write_text(json.dumps({'message':'Hidden agent activity','target':'phone-app-account-default','element':'welcome-message','updatedAt':'2026-12-28T12:01:00Z'}),encoding='utf-8')
        page.wait_for_timeout(900)
        expect(page.locator('.ul-agent-cursor')).to_have_count(0)
        expect(page.get_by_text('Agent editing',exact=True)).to_be_visible()
        expect(page.get_by_text('Hidden agent activity',exact=True)).to_have_count(0)
        assert world.evaluate("el=>el.style.transform")==transform
        # The normal watcher, not experimental progress reports, drives focus.
        source=project/'app-settings.jsx'
        source.write_text(source.read_text(encoding='utf-8')+'\ndocument.documentElement.dataset.testEdited="settings";\n',encoding='utf-8')
        expect(page.locator('.ul-screen-tree button[data-preview-id$="app-settings-default"][aria-pressed=true]')).to_have_count(1,timeout=15000)
        source=project/'site-home.jsx'
        source.write_text(source.read_text(encoding='utf-8')+'\ndocument.documentElement.dataset.testEdited="website";\n',encoding='utf-8')
        expect(page.locator('.ul-board-label')).to_have_text('Website',timeout=15000)
        page.wait_for_timeout(600)
        expect(page.locator('.ul-screen-tree button[data-preview-id$="site-home-default"][aria-pressed=true]')).to_have_count(1,timeout=10000)
        expect(page.locator('.ul-agent-cursor')).to_have_count(0)

        assert page.locator('.ul-agent-edit-banner').evaluate("el=>getComputedStyle(el).backgroundColor!=='rgba(0, 0, 0, 0)'")
        page.keyboard.press('F1')
        expect(page.get_by_role('dialog')).to_have_count(0)
        assert file.read_bytes()==before
        lock.unlink()
        expect(page.locator('.ul-agent-edit-banner')).to_have_count(0)
        expect(page.locator('.ul-agent-cursor')).to_have_count(0)
        button(page,'Canvas').click()
        expect(button(page,'Organize screen previews')).to_be_enabled()


def check_desktop_review(browser,folder):
    shutil.copytree(ROOT/'examples/fieldnotes',folder/'fieldnotes')
    with viewer(browser,folder/'fieldnotes/unified') as p:
        p.set_viewport_size({'width':1440,'height':900})
        button(p,'Fit to Canvas (F)').click()
        pin=p.locator('.ul-annotation-pin').first
        art=p.locator('[data-node-id="phone-app-home-default"] .ul-node-viewport')
        before=art.bounding_box()['width']
        pin.click()
        expect(button(p,'Close design note')).to_be_focused()
        p.wait_for_timeout(420)
        assert art.bounding_box()['width']>200
        p.keyboard.press('Escape')
        assert abs(art.bounding_box()['width']-before)<1
        button(p,'Feedback').click()
        panel=p.locator('.ul-feedback')
        panel.locator('.ul-feedback-row button').last.press('Tab')
        expect(panel).to_be_hidden()
        expect(button(p,'Feedback')).to_be_focused()
        button(p,'Feedback').click()
        button(panel,'Proposals').click()
        panel.locator('.ul-feedback-row button').first.click()
        p.keyboard.press('Escape')
        expect(button(p,'Feedback')).to_be_focused()
        button(p,'Canvas: App').press('Enter')
        expect(p.get_by_role('menuitemradio',name='App')).to_be_focused()
        p.keyboard.press('Escape')
        expect(button(p,'Canvas: App')).to_be_focused()
        button(p,'Assets').click()
        asset=button(p,'Preview fieldnotes-mark')
        asset.press('Shift+F10')
        expect(p.get_by_role('menuitem',name='Preview image')).to_be_focused()
        p.keyboard.press('ArrowDown')
        expect(p.get_by_role('menuitem',name='Copy asset path')).to_be_focused()
        p.keyboard.press('Escape')
        expect(asset).to_be_focused()
        button(p,'Screens').click()
        button(p,'Zoom to Selection (Z)').click()
        p.wait_for_timeout(400)
        p.set_viewport_size({'width':1024,'height':720})
        p.wait_for_timeout(310)
        rect=art.bounding_box()
        assert rect['x']+rect['width']<=p.locator('.ul-right').bounding_box()['x']
        assert rect['y']+rect['height']<=p.locator('.ul-docks').bounding_box()['y']
        button(p,'Flows').first.click()
        p.locator('.ul-connections .ul-tabs button').filter(has_text='To here').click()
        inputs=p.locator('.ul-right button[aria-label^="Remove action from"]').evaluate_all('els=>els.map(e=>e.ariaLabel)')
        assert inputs and len(set(inputs))==len(inputs)
        button(p,'Prototype').click()
        for w in (1199,1200,1208,1224,1240,1260):
            p.set_viewport_size({'width':w,'height':810})
            assert button(p,'Workspace settings').bounding_box()['width']>=32
        button(p,'Workspace settings').click()
        p.get_by_role('tab',name='Shortcuts').click()
        button(p,'Change Hand shortcut').click()
        p.keyboard.press('v')
        warning=p.get_by_role('alert').filter(has_text='already assigned to Pointer')
        expect(warning).to_be_in_viewport()
        p.keyboard.press('Escape')
        p.keyboard.press('Escape')
        button(p,'Canvas').click()
        button(p,'Canvas: App').click()
        p.get_by_role('menuitemradio',name='Website').click()
        button(p,'Prototype').click()
        choose(p,'State','Refresh failed')
        frame=p.locator('.ul-prototype-device iframe').first.content_frame
        jump=frame.get_by_role('button',name='Refresh failed · View journal')
        expect(jump).to_be_visible()
        jump.press('Enter')
        expect(frame.locator('.pf-web-journal')).to_be_focused()
        expect(frame.locator('.pf-activity')).to_be_in_viewport()


def check_desktop_recovery(browser,folder):
    file=folder/'uiloom.json'
    file.write_text('{',encoding='utf-8')
    with subprocess.Popen(['node','--input-type=module','-e',SERVER,str(folder)],cwd=ROOT,
                          stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,
                          creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)) as server:
        p=browser.new_page(viewport={'width':1280,'height':720})
        try:
            p.goto(server.stdout.readline().strip()+'/index.html')
            expect(button(p,'Retry')).to_be_visible()
            assert file.read_text()=='{'
            file.unlink()
            button(p,'Retry').click()
            p.get_by_role('textbox',name='Project name').fill('Review project')
            button(p,'Create workspace').click()
            for mode in ['Canvas','Flows','Prototype']:
                button(p,mode).first.click()
                expect(button(p,'Copy starter instruction')).to_be_visible()
            p.reload()
            expect(button(p,'Copy starter instruction')).to_be_visible()
        finally:
            p.close()
            server.stdin.close()


def check_canvas_device_parity(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    project=folder/'fieldnotes/unified'
    before=read(project/'uiloom.json')
    with viewer(browser, project) as p:
        node=p.locator('[data-node-id="phone-app-home-default"]')
        def snapshot(iframe):
            f=iframe.first.content_frame
            expect(f.locator('html')).to_have_css('--uiloom-safe-area-top','59px')
            values=f.locator('html').evaluate("el=>({w:innerWidth,h:innerHeight,safe:window.__UILOOM_DEVICE__?.safeArea})")
            assert values['w']==393 and values['h']==852 and values['safe']==dict(top=59,bottom=34,left=0,right=0),values
            return values
        expect(node.locator('.ul-canvas-device-chrome .ul-device-cutout')).to_be_visible()
        def chrome_geometry(root):
            status=root.locator('.ul-device-status').first
            dims=status.evaluate("""el=>{const b=el.getBoundingClientRect(), r=s=>{const q=el.querySelector(s).getBoundingClientRect();return {x:(q.x-b.x)*393/b.width,y:(q.y-b.y)*393/b.width,w:q.width*393/b.width,h:q.height*393/b.width}};return {time:r('.ul-device-time'),icons:r('.ul-device-indicators'),island:r('.ul-device-cutout')}}""")
            assert 30<dims['time']['w']<39 and 50<dims['time']['x']<62,dims
            assert abs(dims['icons']['w']-76)<1 and 278<dims['icons']['x']<285,dims
            assert abs(dims['island']['w']-125)<1 and abs(dims['island']['h']-37)<1,dims
            assert dims['time']['x']+dims['time']['w']<dims['island']['x'] and dims['island']['x']+dims['island']['w']<dims['icons']['x'],dims
            assert all(0<=r['y'] and r['y']+r['h']<=59.1 for r in dims.values()),dims
            return dims
        canvas=snapshot(node.locator('iframe'))
        chrome_geometry(node)
        button(p,'Flows').first.click()
        expect(node.locator('.ul-canvas-device-chrome .ul-home-indicator')).to_be_visible()
        assert snapshot(node.locator('iframe'))==canvas
        chrome_geometry(node)
        expect(node).to_have_attribute('aria-current','true')
        button(p,'Prototype').click()
        expect(p.locator('.ul-prototype-device .ul-device-cutout')).to_be_visible()
        assert snapshot(p.locator('.ul-prototype-device iframe'))==canvas
        chrome_geometry(p.locator('.ul-prototype-device'))
        button(p,'Canvas').click()
        button(p,'Canvas: App').click()
        p.get_by_role('menuitemradio',name='Website').click()
        p.wait_for_function("()=>document.querySelector('.ul-canvas-viewport-edge')!==null")
        expect(p.locator('.ul-canvas-device-chrome .ul-browser-chrome')).to_have_count(0)
        assert p.locator('.ul-canvas-device-chrome').count()>0
        assert read(project/'uiloom.json')==before


def check_canvas_context_and_chrome(browser,folder):
    shutil.copytree(ROOT / 'examples/fieldnotes',folder/'fieldnotes')
    project=folder/'fieldnotes/unified';before=read(project/'uiloom.json')
    with viewer(browser,project) as p:
        picker=button(p,'Canvas: App')
        picker.click()
        menu=p.get_by_role('menu',name='Canvas',exact=True)
        row=menu.get_by_role('menuitemradio',name='App',exact=True)
        row.click(button='right')
        context=p.get_by_role('menu',name='Canvas context actions')
        expect(menu).to_be_visible()
        expect(context).to_be_visible()
        for name in ['Rename canvas','Duplicate canvas','Delete canvas','Export canvas JSON','Canvas settings']:
            expect(context.get_by_role('menuitem',name=name)).to_be_visible()
        p.keyboard.press('Escape')
        expect(context).to_have_count(0)
        expect(menu).to_be_visible()
        menu.get_by_role('menuitem',name='Canvas actions: App').click()
        expect(context).to_be_visible()
        with p.expect_download() as download:
            context.get_by_role('menuitem',name='Export canvas JSON').click()
        exported=read(Path(download.value.path()))
        assert len(exported['boards'])==1 and exported['boards'][0]['id']=='canvas-app'
        assert read(project/'uiloom.json')==before
        node=p.locator('[data-node-id="phone-app-home-default"]')
        f=node.locator('iframe').first.content_frame
        expect(f.locator('html')).to_have_css('--uiloom-safe-area-top','59px')
        expect(node.locator('.ul-device-cutout')).to_be_visible()
        expect(node.locator('.ul-device-time')).to_have_css('color','rgb(17, 21, 27)')
        # Actual background can differ from the selected theme.
        f.locator('body').evaluate("el=>{const shade=document.createElement('div');shade.id='test-status-shade';shade.style.cssText='position:fixed;inset:0 0 auto;height:59px;background:#111;z-index:999999';el.append(shade)}")
        expect(node.locator('.ul-device-time')).to_have_css('color','rgb(255, 255, 255)')
        f.locator('#test-status-shade').evaluate("el=>el.style.background='#fff'")
        expect(node.locator('.ul-device-time')).to_have_css('color','rgb(17, 21, 27)')
        f.locator('#test-status-shade').evaluate("el=>el.remove()")
        button(p,'Switch to Dark theme').click()
        expect(node.locator('.ul-device-time')).to_have_css('color','rgb(255, 255, 255)')
        button(p,'Flows').click()
        expect(node.locator('.ul-device-time')).to_have_css('color','rgb(255, 255, 255)')
        button(p,'Canvas').click()
        button(p,'Switch to Light theme').click()
        expect(node.locator('.ul-device-time')).to_have_css('color','rgb(17, 21, 27)')
        button(p,'Hide device chrome').click()
        expect(node.locator('.ul-device-cutout')).to_be_hidden()
        expect(f.locator('html')).to_have_css('--uiloom-safe-area-top','59px')
        button(p,'Prototype').click()
        frame=p.locator('.ul-prototype-device iframe').content_frame
        expect(frame.locator('html')).to_have_css('--uiloom-safe-area-top','59px')
        expect(p.locator('.ul-prototype-device .ul-device-cutout')).to_be_visible()
        expect(button(p,'Show device chrome')).to_have_count(0)
        expect(button(p,'Hide device chrome')).to_have_count(0)
        expect(frame.locator('html')).to_have_css('--uiloom-safe-area-top','59px')
        assert frame.locator('html').evaluate("el=>!window.dispatchEvent(new WheelEvent('wheel',{ctrlKey:true,cancelable:true}))")
        assert frame.locator('html').evaluate("el=>window.dispatchEvent(new WheelEvent('wheel',{ctrlKey:false,cancelable:true}))")
        button(p,'Canvas').click()
        expect(node.locator('.ul-device-cutout')).to_be_hidden()
        button(p,'Show device chrome').click()
        expect(node.locator('.ul-device-cutout')).to_be_visible()
        assert read(project/'uiloom.json')==before



def check_centered_toolbar_and_canvas_organize(browser,folder):
    shutil.copytree(ROOT/'examples/fieldnotes',folder/'fieldnotes')
    project=folder/'fieldnotes/unified';file=project/'uiloom.json';before=read(file)
    with viewer(browser,project) as p:
        p.set_viewport_size({'width':1600,'height':1000})
        for mode in ['Canvas','Flows']:
            button(p,mode).click()
            if not p.locator('.ul-left').count():button(p,'Open Explorer').click()
            if not p.locator('.ul-right').count():button(p,'Properties').click()
            def snapshot():
                p.wait_for_timeout(300)
                r=p.evaluate("""()=>{const mid=s=>{const b=document.querySelector(s).getBoundingClientRect();return b.x+b.width/2};return {mode:mid('.ul-modes'),dock:mid('.ul-docks'),center:innerWidth/2,camera:document.querySelector('.ul-world').style.transform}}""")
                assert abs(r['mode']-r['center'])<2 and abs(r['dock']-r['center'])<2,r
                return r['camera']
            camera=snapshot()
            button(p,'Close properties').click();assert snapshot()==camera
            button(p,'Close Explorer').click();assert snapshot()==camera
            button(p,'Properties').click();assert snapshot()==camera
        button(p,'Canvas').click()
        button(p,'Organize screen previews').click()
        expect(p.get_by_role('menuitem',name='Organize by Screen')).to_be_visible()
        save(p,p.get_by_role('menuitem',name='Organize by Screen'))
        assert read(file)['screens']==before['screens']
        save(p,button(p,'Undo'))
        assert read(file)==before
        button(p,'Organize screen previews').click()
        save(p,p.get_by_role('menuitem',name='Organize by Workflow'))
        after=read(file)
        assert before['screens']==after['screens']
        for old,new in zip(before['boards'],after['boards']):
            assert {n['id'] for n in old['nodes']}=={n['id'] for n in new['nodes']}
            assert {(e['id'],e['from'],e['to'],e['action']) for e in old['edges']}=={(e['id'],e['from'],e['to'],e['action']) for e in new['edges']}
            assert old.get('flows')==new.get('flows')
        # Organizing the App canvas keeps every screen's state envelope clear.
        devices={d['id']:d for d in after['devices']}
        groups={}
        for n in after['boards'][0]['nodes']:
            d=devices[n['device']]
            groups.setdefault((n['device'],n['screen']),[]).append((n['x']-16,n['y']-68,n['x']+d['width']+16,n['y']+d['height']+16))
        boxes=[(min(b[0] for b in bs),min(b[1] for b in bs),max(b[2] for b in bs),max(b[3] for b in bs)) for bs in groups.values()]
        assert all(not (a[0]<b[2] and a[2]>b[0] and a[1]<b[3] and a[3]>b[1]) for i,a in enumerate(boxes) for b in boxes[i+1:])
        button(p,'Flows').first.click()
        expect(p.locator('.ul-state-envelope').first).to_be_visible()
        save(p,button(p,'Undo'))
        assert read(file)==before

def check_live_screen_group(browser,folder):
    (folder/'app.jsx').write_text("""import React,{useState} from 'react';
export default function App({screen,fixture,navigate}){const [draft,setDraft]=useState('');window.sessionToken??=Math.random();return <main><h1>{fixture.title}</h1><label>Draft<input value={draft} onChange={e=>setDraft(e.target.value)}/></label><button onClick={()=>navigate(screen==='home'?'open':screen==='orders'?'leave':'back')}>{screen==='home'?'Open orders':screen==='orders'?'Open independent':'Back to Home'}</button></main>}
""",encoding='utf8')
    screens=[dict(id=id,name=label,renderer='react',source='app.jsx',liveGroup='app' if id!='other' else 'separate',devices=['phone'],actions=[dict(id=action,name=action)],states=[dict(id='default',name='Default',kind='default',status='implemented',fixture=dict(title=label))]) for id,label,action in [('home','Home','open'),('orders','Orders','leave'),('other','Independent','back')]]
    nodes=[dict(id=id,screen=id,state='default',device='phone',x=i*500,y=0) for i,id in enumerate(['home','orders','other'])]
    edges=[dict(id=e,**{'from':a,'to':b},action=action) for e,a,b,action in [('open','home','orders','open'),('leave','orders','other','leave'),('back','other','home','back')]]
    (folder/'uiloom.json').write_text(json.dumps(dict(version=1,name='Live screens',platform='mobile',devices=[dict(id='phone',name='Phone',width=393,height=852)],screens=screens,nodes=nodes,edges=edges,flows=[dict(id='test',name='Test',start='home',edges=['open','leave','back'])])),encoding='utf8')
    with viewer(browser,folder) as p:
        button(p,'Prototype').click();f=p.locator('.ul-prototype-device iframe').first;q=f.content_frame
        expect(q.get_by_role('heading',name='Home')).to_be_visible();q.get_by_label('Draft').fill('retained')
        original=q.locator('main').evaluate('e=>window.sessionToken');url=f.get_attribute('src')
        click_preview(p,f,q.get_by_role('button',name='Open orders'));expect(q.get_by_role('heading',name='Orders')).to_be_visible()
        assert f.get_attribute('src')==url and q.locator('main').evaluate('e=>window.sessionToken')==original
        expect(q.get_by_label('Draft')).to_have_value('retained')
        click_preview(p,f,q.get_by_role('button',name='Open independent'));expect(q.get_by_role('heading',name='Independent')).to_be_visible()
        assert f.get_attribute('src')!=url and q.locator('main').evaluate('e=>window.sessionToken')!=original
        expect(q.get_by_label('Draft')).to_have_value('')
    with viewer(browser,folder) as p:
        button(p,'Flows').first.click();button(p,'Play').click();f=p.locator('.ul-live iframe').last;q=f.content_frame
        expect(q.get_by_role('heading',name='Home')).to_be_visible();q.get_by_label('Draft').fill('flow draft');url=f.get_attribute('src');token=q.locator('main').evaluate('e=>window.sessionToken')
        click_preview(p,f,q.get_by_role('button',name='Open orders'));expect(q.get_by_role('heading',name='Orders')).to_be_visible()
        assert f.get_attribute('src')==url and q.locator('main').evaluate('e=>window.sessionToken')==token
        expect(q.get_by_label('Draft')).to_have_value('flow draft')
        button(p,'Previous visit').click();expect(q.get_by_role('heading',name='Home')).to_be_visible();expect(q.get_by_label('Draft')).to_have_value('flow draft');assert f.get_attribute('src')==url
        button(p,'Next visit').click();expect(q.get_by_role('heading',name='Orders')).to_be_visible();assert f.get_attribute('src')==url

if __name__ == '__main__':
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(headless=True, executable_path=os.environ.get('UILOOM_CHROMIUM'))
        try:
            for check in [check_review, check_flows, check_arrow_details, check_flow_playback, check_flow_guards, check_shared_path, check_shared_connection, check_fieldnotes, check_fieldnotes_reset, check_live_html_transition, check_live_screen_group, check_preview_themes, check_html_theme_only, check_single_theme, check_responsive_test_presets, check_multiplex_debug, check_canvas_device_scope, check_device_explorer_focus, check_suggestion_review, check_design_note_handoff, check_element_feedback, check_concurrent_feedback, check_feedback_panel, check_agent_edit_lock, check_fieldnotes_layout, check_desktop_review, check_desktop_recovery, check_canvas_device_parity, check_canvas_context_and_chrome, check_centered_toolbar_and_canvas_organize]:
                with tempfile.TemporaryDirectory(prefix='uiloom-browser-') as directory:
                    check(chromium, Path(directory))
                print(check.__name__, 'passed')
        finally:
            chromium.close()
