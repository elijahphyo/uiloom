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


def choose(page, name, value):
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
    assert result.value.status == 200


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
            button(page, 'Preview settings').click()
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
        for query in ['custom', 'nav-open']:
            search.fill(query)
            expect(tree).to_contain_text('Navigation open')
        search.fill('empty')
        expect(tree).to_contain_text('No saved items')
        search.fill('')
        save(page, button(page, 'Organize screen previews'))
        assert len(read(file)['screens'][0]['variants']) == 3
        button(page, 'Nodes').first.click()
        expect(button(page, 'Show wires')).to_have_attribute('aria-pressed', 'true')
        expect(page.locator('[data-edge-id="cross"]')).to_have_count(1)
        button(page, 'Workspace settings').click()
        graph['name'] = 'External edit'
        file.write_text(json.dumps(graph), encoding='utf8')
        button(page, 'Save settings').click()
        expect(page.get_by_role('alert')).to_contain_text('Project changed on disk')
        assert read(file)['name'] == 'External edit'
        with page.expect_download() as draft:
            button(page, 'Download edits').click()
        assert read(draft.value.path())['name'] == 'Review'


def check_flows(browser, folder):
    file = sample(folder)
    before = read(file)
    with viewer(browser, folder) as page:
        button(page, 'Nodes').first.click()
        expect(page.locator('.ul-right')).to_be_visible()
        button(page, 'Edit Continue output').nth(1).click()
        button(page, 'Save connection').click()
        expect(button(page, 'Undo')).to_be_disabled()
        assert read(file)['edges'] == before['edges']
        button(page, 'Remove preview node').click()
        dialog = page.get_by_role('dialog')
        expect(button(dialog, 'Remove preview node')).to_be_disabled()
        choose(page, 'New start for Declined', 'Payment')
        choose(page, 'New start for Zero items', 'Remove this flow')
        save(page, button(dialog, 'Remove preview and 1 flow'))
        assert read(file)['flows'] == [dict(id='failure', name='Declined', start='declined', edges=[])]
        save(page, button(page, 'Undo'))
        assert read(file)['flows'] == before['flows']


def check_shared_connection(browser, folder):
    file = sample(folder)
    graph = read(file)
    graph['flows'][1]['edges'] = ['a']
    graph['edges'].pop(1)
    file.write_text(json.dumps(graph), encoding='utf8')
    with viewer(browser, folder) as page:
        button(page, 'Nodes').first.click()
        expect(page.locator('.ul-right')).to_be_visible()
        button(page, 'Remove Continue output').click()
        choose(page, 'Apply changes to', 'Zero items')
        save(page, button(page, 'Disconnect flow'))
        changed = read(file)
        assert changed['edges'] == graph['edges']
        assert [flow['edges'] for flow in changed['flows']] == [['a', 'retry'], []]


def check_fieldnotes(browser, folder):
    shutil.copytree(ROOT / 'examples/fieldnotes', folder / 'fieldnotes')
    with viewer(browser, folder / 'fieldnotes/unified') as page:
        button(page, 'Nodes').first.click()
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
            button(page, 'Preview settings').click()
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
    button(page, device).click()
    flow = page.get_by_role('combobox', name='Preview flow', exact=True)
    expect(flow).to_have_text(f'{platform} \u00b7 {device}')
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
                button(page, 'Nodes').first.click()
                button(page, 'Canvas: App').click()
                page.get_by_role('menuitemradio', name='Website').click()
            button(page, 'Prototype').click()
            if not page.locator('.ul-right').is_visible():
                button(page, 'Preview settings').click()
            for device in ['Phone', 'Desktop']:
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
        for mode in ['Canvas','Nodes','Prototype']:
            button(page,mode).click()
            expect(page.get_by_role('button',name='Switch to Dark theme')).to_have_count(0)
            expect(page.get_by_role('button',name='Switch to Light theme')).to_have_count(0)
            expect(page.get_by_role('dialog')).to_have_count(0)


if __name__ == '__main__':
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(headless=True, executable_path=os.environ.get('UILOOM_CHROMIUM'))
        try:
            for check in [check_review, check_flows, check_shared_connection, check_fieldnotes, check_fieldnotes_reset, check_live_html_transition, check_preview_themes, check_html_theme_only, check_single_theme]:
                with tempfile.TemporaryDirectory(prefix='uiloom-browser-') as directory:
                    check(chromium, Path(directory))
                print(check.__name__, 'passed')
        finally:
            chromium.close()
